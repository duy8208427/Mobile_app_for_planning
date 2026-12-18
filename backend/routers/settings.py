"""Admin settings: deadlines, communes (xã/phường), daily reminder job."""
from __future__ import annotations

import hmac
import os
import uuid
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Header, HTTPException
from pydantic import BaseModel
from pymongo.errors import OperationFailure

import admin_units
import case_flow as flow
import deadlines
import reminder_job
from notifier import EMAIL_SETTINGS_ID


# Atlas M0. Đổi bằng biến STORAGE_LIMIT_MB khi nâng gói.
STORAGE_LIMIT = int(os.environ.get("STORAGE_LIMIT_MB") or 512) * 1024 * 1024


DEFAULT_PROVINCE = "82"  # Đồng Tháp


class EmailSwitch(BaseModel):
    enabled: bool


async def sync_wards(db) -> None:
    """`wards` holds the communes that have parcels, under their current code and name."""
    for code in {admin_units.current(c) for c in await db.parcels.distinct("MaPhuongXa") if c}:
        ward = admin_units.WARDS.get(code) or {"code": code, "name": admin_units.name(code)}
        await db.wards.update_one({"code": code}, {"$set": dict(ward)}, upsert=True)


async def migrate_wards(db) -> None:
    """Once: move officers and cases from pre-merger commune codes to the current ones."""
    if await db.settings.find_one({"id": "ward_units", "version": 1}):
        return
    for user in await db.users.find({"wards.0": {"$exists": True}}, {"_id": 0, "id": 1, "wards": 1}).to_list(5000):
        new = list(dict.fromkeys(admin_units.current(c) for c in user["wards"]))
        if new != user["wards"]:
            await db.users.update_one({"id": user["id"]}, {"$set": {"wards": new}})
    for code in await db.cases.distinct("ward_code"):
        if code and admin_units.current(code) != code:
            await db.cases.update_many({"ward_code": code}, {"$set": {"ward_code": admin_units.current(code)}})
    for ward in await db.wards.find({}, {"_id": 0, "code": 1}).to_list(5000):
        if admin_units.current(ward["code"]) != ward["code"]:
            await db.wards.delete_one({"code": ward["code"]})
    await sync_wards(db)
    await db.settings.update_one({"id": "ward_units"}, {"$set": {"version": 1}}, upsert=True)


def create_settings_router(db, get_current_user, require_staff, require_admin, now_utc, notifier):
    router = APIRouter(tags=["settings"])

    # ---------------- Cấu hình thời hạn ----------------
    async def settings_view() -> dict:
        doc = await db.settings.find_one({"id": deadlines.SETTINGS_ID}, {"_id": 0}) or {}
        values = await deadlines.load(db)
        return {
            "fields": [{"key": k, "value": values[k], **f} for k, f in deadlines.FIELDS.items()],
            "updated_at": doc.get("updated_at"),
            "updated_by": doc.get("updated_by"),
        }

    @router.get("/admin/settings/deadlines")
    async def get_deadlines(_admin=Depends(require_admin)):
        return await settings_view()

    @router.put("/admin/settings/deadlines")
    async def put_deadlines(values: dict[str, Any] = Body(...), admin=Depends(require_admin)):
        try:
            await deadlines.save(db, values, admin, now_utc())
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        return await settings_view()

    @router.get("/admin/settings/deadlines/history")
    async def deadlines_history(_admin=Depends(require_admin)):
        return await db.settings_history.find({}, {"_id": 0}).sort("at", -1).to_list(200)

    # ---------------- Xã/phường ----------------
    @router.get("/wards")
    async def list_wards(_staff=Depends(require_staff)):
        return await db.wards.find({}, {"_id": 0}).sort([("province", 1), ("name", 1)]).to_list(5000)

    @router.post("/admin/wards/sync")
    async def refresh_wards(_admin=Depends(require_admin)):
        await sync_wards(db)
        return await db.wards.find({}, {"_id": 0}).sort([("province", 1), ("name", 1)]).to_list(5000)

    @router.get("/admin-units")
    async def provinces(_staff=Depends(require_staff)):
        return {"provinces": admin_units.PROVINCES, "default_province": DEFAULT_PROVINCE}

    @router.get("/admin-units/{province_code}/wards")
    async def province_wards(province_code: str, _staff=Depends(require_staff)):
        have = {w["code"] for w in await db.wards.find({}, {"_id": 0, "code": 1}).to_list(5000)}
        return [{**w, "has_parcels": w["code"] in have} for w in admin_units.wards_of(province_code)]

    # ---------------- Gửi email ----------------
    async def email_view() -> dict:
        doc = await db.settings.find_one({"id": EMAIL_SETTINGS_ID}, {"_id": 0}) or {}
        return {"enabled": doc.get("enabled", True), "configured": notifier.channels["email"].configured,
                "updated_at": doc.get("updated_at"), "updated_by": doc.get("updated_by")}

    @router.get("/admin/settings/email")
    async def get_email(_admin=Depends(require_admin)):
        return await email_view()

    @router.put("/admin/settings/email")
    async def put_email(payload: EmailSwitch, admin=Depends(require_admin)):
        old = (await email_view())["enabled"]
        if old != payload.enabled:
            now = now_utc()
            await db.settings.update_one({"id": EMAIL_SETTINGS_ID}, {"$set": {
                "enabled": payload.enabled, "updated_at": now, "updated_by": admin["full_name"]}}, upsert=True)
            word = {True: "Bật", False: "Tắt"}
            await db.settings_history.insert_one({
                "id": str(uuid.uuid4()), "by_id": admin["id"], "by_name": admin["full_name"], "at": now,
                "changes": [{"key": "email", "label": "Gửi thông báo qua email",
                             "old": word[old], "new": word[payload.enabled]}]})
        return await email_view()

    # ---------------- Dung lượng dữ liệu ----------------
    @router.get("/admin/storage")
    async def storage(_admin=Depends(require_admin)):
        """Space used per collection. MongoDB Atlas free tier blocks every write at 512 MB."""
        rows = []
        for name in await db.list_collection_names():
            if name.startswith("system."):
                continue
            s = await db.command("collStats", name)
            rows.append({"name": name, "count": s.get("count", 0), "data": s.get("size", 0),
                         "indexes": s.get("totalIndexSize", 0), "index_sizes": s.get("indexSizes") or {}})
        rows.sort(key=lambda r: -(r["data"] + r["indexes"]))
        # The quota covers the whole cluster, so other databases on it count too (size only, no names)
        other = None
        try:
            names = await db.client.list_database_names()
            other = 0
            for name in names:
                if name not in (db.name, "admin", "local", "config"):
                    s = await db.client[name].command("dbStats")
                    other += int(s.get("dataSize", 0) + s.get("indexSize", 0))
        except OperationFailure:
            other = None  # this login may only see its own database
        own = sum(r["data"] + r["indexes"] for r in rows)
        return {"used": own + (other or 0), "own": own, "other": other, "limit": STORAGE_LIMIT, "collections": rows}

    # ---------------- Nhắc hạn hằng ngày ----------------
    @router.get("/cron/reminders")
    async def cron_reminders(authorization: Optional[str] = Header(None)):
        """Called once a day by Vercel Cron, which sends CRON_SECRET when it is set.

        Without CRON_SECRET the call is still harmless: it can only start today's
        run, which happens once a day, and it returns nothing about the cases.
        """
        secret = os.environ.get("CRON_SECRET", "").strip()
        if secret and not hmac.compare_digest((authorization or "").encode(), f"Bearer {secret}".encode()):
            raise HTTPException(status_code=401, detail="Không có quyền")
        now = now_utc()
        stamp = flow.vn_today(now).isoformat()
        last = await db.settings.find_one({"id": "reminder_job"}, {"_id": 0})
        if (last or {}).get("last_run_on") != stamp:
            await reminder_job.run(db, notifier, now)
            await db.settings.update_one({"id": "reminder_job"}, {"$set": {"last_run_on": stamp}}, upsert=True)
        return {"ok": True}

    @router.post("/admin/reminders/run")
    async def run_reminders(_admin=Depends(require_admin)):
        return await reminder_job.run(db, notifier, now_utc())

    return router
