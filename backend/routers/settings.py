"""Admin settings: deadlines, communes (xã/phường), daily reminder job."""
from __future__ import annotations

import hmac
import os
import uuid
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, Header, HTTPException
from pydantic import BaseModel
from pymongo.errors import OperationFailure

import case_flow as flow
import deadlines
import reminder_job


# Atlas M0. Đổi bằng biến STORAGE_LIMIT_MB khi nâng gói.
STORAGE_LIMIT = int(os.environ.get("STORAGE_LIMIT_MB") or 512) * 1024 * 1024


class WardUpdate(BaseModel):
    name: str


async def sync_wards(db) -> None:
    """Commune codes come from the cadastral parcels; admins give them a name."""
    for code in await db.parcels.distinct("MaPhuongXa"):
        if code:
            await db.wards.update_one(
                {"code": str(code)}, {"$setOnInsert": {"code": str(code), "name": ""}}, upsert=True)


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
        return await db.wards.find({}, {"_id": 0}).sort("code", 1).to_list(2000)

    @router.post("/admin/wards/sync")
    async def refresh_wards(_admin=Depends(require_admin)):
        await sync_wards(db)
        return await db.wards.find({}, {"_id": 0}).sort("code", 1).to_list(2000)

    @router.put("/admin/wards/{code}")
    async def rename_ward(code: str, payload: WardUpdate, admin=Depends(require_admin)):
        name = " ".join(payload.name.split())
        if len(name) > 100:
            raise HTTPException(status_code=400, detail="Tên xã/phường quá dài.")
        old = await db.wards.find_one({"code": code}, {"_id": 0})
        if not old:
            raise HTTPException(status_code=404, detail="Không tìm thấy mã xã/phường")
        await db.wards.update_one({"code": code}, {"$set": {"name": name}})
        if old.get("name") != name:
            await db.user_audit.insert_one({
                "id": str(uuid.uuid4()), "action": "rename_ward", "target_id": code, "target_name": f"Mã {code}",
                "changes": [{"field": "Tên xã/phường", "old": old.get("name") or "", "new": name}],
                "by_id": admin["id"], "by_name": admin["full_name"], "at": now_utc(),
            })
        return {"code": code, "name": name}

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
