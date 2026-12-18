"""Hồ sơ vụ việc: one case per violation, through the 16-step flow (see case_flow.py)."""
from __future__ import annotations

import re
import uuid
from datetime import timedelta
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel

import case_flow as flow
import deadlines
import samples
import admin_units
from notifier import DEMO_EMAILS
from photo_store import FILE_MIMES, REF, PhotoError, check_payload

STAFF_ROLES = ("admin", "manager")
# Statuses a violator sees (from the decision on)
VIOLATOR_STATUSES = ("cho_cap_phep", "cho_khac_phuc", "da_bao_cao_khac_phuc", "cho_hau_kiem",
                     "de_xuat_cuong_che", "hau_kiem_dat", "da_dong")
FINAL_STATUSES = [k for k, v in flow.STATUSES.items() if v.final]
SOURCES = {"citizen": "citizen_report", "hamlet": "hamlet_report"}
MAX_AERIAL = 5
MAX_FILES = 20
FILE_KINDS = {"quyet_dinh": "Quyết định", "bien_ban": "Biên bản", "bien_lai": "Biên lai",
              "cuong_che": "Hồ sơ cưỡng chế", "khac": "Khác"}
# Kept away from the violator: anything that could point to the reporter or is internal
HIDDEN_FROM_VIOLATOR = ("reporter_user_id", "reporter_name", "report_id", "precheck", "assignment", "photos",
                        "aerial_photos", "description", "files", "reminders", "auto_reminders", "auto_reminded_on",
                        "report_category", "source")
LIST_PROJECTION = {
    "_id": 0,
    "inspection.photos": 0,
    "remediation.photos": 0,
    "remediation.receipt_photo": 0,
    "reinspection.photos": 0,
    "repeat.photos": 0,
    "permit_track.photos": 0,
    "photos": 0,
    "aerial_photos": 0,
    "files": 0,
    "geometry": 0,
    "auto_reminders": 0,
}


class AerialPhoto(BaseModel):
    image: Optional[str] = None  # data URL; leave out with use_sample
    use_sample: bool = False
    taken_on: Optional[str] = None
    note: Optional[str] = None


class CaseFile(BaseModel):
    name: str
    kind: str = "khac"
    data: str  # data URL: image or PDF


def _vn_date(iso: Optional[str]) -> str:
    """'2026-11-17' -> '17/11/2026' for notification text."""
    if not iso:
        return "—"
    y, m, d = str(iso)[:10].split("-")
    return f"{d}/{m}/{y}"


def _digits(phone: Optional[str]) -> str:
    return re.sub(r"\D", "", phone or "")


def _case_view(case: dict, user: dict, today, cfg: Optional[dict] = None) -> dict:
    """Shape a case for this viewer. Reporters and violators never see each other."""
    role = user.get("role")
    out = dict(case)
    out["status_label"] = flow.STATUSES[case["status"]].label
    out["citizen_status_label"] = flow.STATUSES[case["status"]].citizen_label
    out["phase_label"] = flow.PHASES.get(case.get("phase"), "")
    out["deadline"] = flow.deadline_of(case)
    out["overdue"] = flow.is_overdue(case, today)
    out["available_actions"] = flow.available_actions(user, case, cfg)
    out["commitment_count"] = flow.commitment_count(case)
    out["reminder_count"] = len(case.get("reminders") or [])
    out["unpaid_decisions"] = [{"decision_no": d["decision_no"], "fine_amount": d.get("fine_amount")}
                               for d in flow.unpaid_decisions(case)]
    if case.get("violation_code"):
        out["violation_name"] = flow.VIOLATION_CATALOG[case["violation_code"]]["name"]
    if role == "admin":
        return out
    if role == "manager":
        return out  # access already limited to the assigned officer
    if case.get("violator_user_id") == user.get("id"):
        for key in HIDDEN_FROM_VIOLATOR:
            out.pop(key, None)
        out["timeline"] = [
            {k: t.get(k) for k in ("step", "label", "status", "at")}
            for t in case.get("timeline", []) if t.get("step", 0) >= 10
        ]
        return out
    # Reporter: progress only
    keep = ("id", "code", "title", "address", "source", "status", "step", "phase", "created_at", "updated_at",
            "latitude", "longitude", "photos", "simulated", "status_label", "citizen_status_label", "phase_label")
    slim = {k: out.get(k) for k in keep}
    slim["timeline"] = [
        {"step": t.get("step"), "label": flow.STATUSES[t["status"]].citizen_label, "at": t.get("at")}
        for t in case.get("timeline", []) if t.get("status") in flow.STATUSES
    ]
    slim["available_actions"] = []
    return slim


def create_case_router(db, get_current_user, require_staff, require_admin, now_utc, notifier, store):
    router = APIRouter(tags=["cases"])

    notify = notifier.send

    def api_base(request: Request) -> str:
        proto = request.headers.get("x-forwarded-proto", request.url.scheme).split(",")[0]
        host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
        return f"{proto}://{host}"

    def today():
        return flow.vn_today(now_utc())

    async def view(case: dict, user: dict, request: Request) -> dict:
        shaped = _case_view(case, user, today(), await deadlines.load(db))
        if user.get("role") in STAFF_ROLES:
            await add_ward_names([shaped])
        return store.hydrate(shaped, api_base(request))

    async def add_ward_names(rows: list[dict]) -> None:
        for row in rows:
            code = row.get("ward_code")
            row["ward_name"] = admin_units.name(code) if code else None

    async def admin_ids() -> list[str]:
        rows = await db.users.find({"role": "admin"}, {"_id": 0, "id": 1}).to_list(200)
        return [r["id"] for r in rows]

    async def next_code() -> str:
        year = now_utc().year
        counter = await db.counters.find_one_and_update(
            {"id": f"case-{year}"}, {"$inc": {"seq": 1}}, upsert=True, return_document=True,
        )
        seq = (counter or {}).get("seq", 1)
        return f"HS-{year}-{seq:04d}"

    async def parcel_at(lon: Optional[float], lat: Optional[float]) -> Optional[dict]:
        if lon is None or lat is None:
            return None
        point = {"type": "Point", "coordinates": [lon, lat]}
        return await db.parcels.find_one(
            {"geometry": {"$geoIntersects": {"$geometry": point}}},
            {"_id": 0, "MaPhuongXa": 1, "id": 1, "SoTo": 1, "SoThua": 1, "so_to": 1, "so_thua": 1, "KyHieuLoaiDat": 1,
             "loai_dat": 1, "DienTich": 1, "DiaChi": 1, "allow_build": 1, "geometry": 1},
        )

    async def ward_at(lon: Optional[float], lat: Optional[float]) -> Optional[str]:
        """Commune of a point that is not on a parcel (road, canal): the closest parcel within 500 m."""
        if lon is None or lat is None:
            return None
        near = await db.parcels.find_one(
            {"geometry": {"$nearSphere": {"$geometry": {"type": "Point", "coordinates": [lon, lat]},
                                          "$maxDistance": 500}}},
            {"_id": 0, "MaPhuongXa": 1},
        )
        return admin_units.current((near or {}).get("MaPhuongXa"))

    async def backfill_wards() -> None:
        """Cases opened before communes existed."""
        rows = await db.cases.find({"ward_code": {"$exists": False}},
                                   {"_id": 0, "id": 1, "longitude": 1, "latitude": 1}).to_list(200)
        for row in rows:
            code = await ward_at(row.get("longitude"), row.get("latitude"))
            await db.cases.update_one({"id": row["id"]}, {"$set": {"ward_code": code}})

    router.backfill_wards = backfill_wards

    async def open_cases_on_parcel(so_to, so_thua, exclude_id=None) -> list[dict]:
        if not (so_to and so_thua):
            return []
        q = {"so_to": so_to, "so_thua": so_thua, "status": {"$nin": ["da_dong", "khong_vi_pham"]}}
        if exclude_id:
            q["id"] = {"$ne": exclude_id}
        return await db.cases.find(q, {"_id": 0, "id": 1, "code": 1, "status": 1, "source": 1}).to_list(20)

    async def insert_case(doc: dict, actor: dict, step: int, label: str) -> dict:
        now = now_utc()
        cfg = await deadlines.load(db)
        doc.setdefault("id", str(uuid.uuid4()))
        doc.update({
            "precheck_due": (flow.vn_today(now) + timedelta(days=cfg["precheck_days"])).isoformat(),
            "code": await next_code(),
            "status": "tiep_nhan",
            "step": step,
            "phase": 1,
            "created_at": now,
            "updated_at": now,
            "timeline": [{
                "step": step, "action": "open", "label": label, "status": "tiep_nhan", "note": None,
                "by_id": actor.get("id"), "by_name": actor.get("full_name"), "by_role": actor.get("role"), "at": now,
            }],
        })
        parcel = await parcel_at(doc.get("longitude"), doc.get("latitude"))
        if parcel:
            doc.setdefault("so_to", parcel.get("so_to") or parcel.get("SoTo"))
            doc.setdefault("so_thua", parcel.get("so_thua") or parcel.get("SoThua"))
            doc.setdefault("loai_dat", parcel.get("loai_dat") or parcel.get("KyHieuLoaiDat"))
            doc.setdefault("parcel_id", parcel.get("id"))
        if not doc.get("ward_code"):
            doc["ward_code"] = (admin_units.current(parcel["MaPhuongXa"]) if parcel and parcel.get("MaPhuongXa")
                                else await ward_at(doc.get("longitude"), doc.get("latitude")))
        await db.cases.insert_one(doc)
        doc.pop("_id", None)
        return doc

    async def create_case_from_report(report: dict, reporter: dict) -> dict:
        photos = [p for p in ([report.get("image_base64")] + list(report.get("images") or [])) if p]
        hamlet = report.get("reporter_type") == "hamlet"
        case = await insert_case({
            "id": report["case_id"],
            "source": SOURCES["hamlet" if hamlet else "citizen"],
            "simulated": reporter.get("email") in DEMO_EMAILS,
            "gps_accuracy": report.get("gps_accuracy"),
            "report_id": report["id"],
            "reporter_user_id": reporter["id"],
            "reporter_name": reporter.get("full_name"),
            "title": report["title"],
            "description": report["description"],
            "address": report.get("address"),
            "latitude": report.get("latitude"),
            "longitude": report.get("longitude"),
            "report_category": report.get("violation_type"),
            "photos": photos,
        }, reporter, 1, flow.STEPS[1])
        await notify(await admin_ids(),
                     "Ấp báo tin, ưu tiên tiền kiểm" if hamlet else "Phản ánh mới cần tiền kiểm",
                     f"{case['code']}: {case['title']}", case)
        return case

    router.create_case_from_report = create_case_from_report  # used by server.create_report

    async def load_case(case_id: str, user: dict) -> dict:
        case = await db.cases.find_one({"id": case_id}, {"_id": 0})
        if not case:
            raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ")
        role = user.get("role")
        if role == "admin":
            return case
        if role == "manager":
            if (case.get("assignment") or {}).get("officer_id") != user["id"]:
                raise HTTPException(status_code=403, detail="Hồ sơ không được giao cho bạn")
            return case
        if case.get("violator_user_id") == user["id"] and case["status"] in VIOLATOR_STATUSES:
            return case
        if case.get("reporter_user_id") == user["id"]:
            return case
        raise HTTPException(status_code=403, detail="Không có quyền xem hồ sơ này")

    # ---------------- Catalog & reference ----------------
    @router.get("/violation-catalog")
    async def violation_catalog(user=Depends(get_current_user)):
        cfg = await deadlines.load(db)
        return {
            "violations": flow.catalog_public(),
            "work_types": flow.WORK_TYPES,
            "subject_types": flow.SUBJECT_TYPES,
            "construction_states": flow.CONSTRUCTION_STATES,
            "statuses": {k: {"label": v.label, "step": v.step, "phase": v.phase, "final": v.final}
                         for k, v in flow.STATUSES.items()},
            "phases": flow.PHASES,
            "steps": flow.STEPS,
            "actions": {k: {"label": v["label"], "step": v["step"]} for k, v in flow.ACTIONS.items()},
            "ai_rule_suggestion": flow.AI_RULE_SUGGESTION,
            "authority_limit": {"to_chuc": flow.authority_limit("to_chuc"), "ca_nhan": flow.authority_limit("ca_nhan")},
            "permit_days": {"house": cfg["permit_days_house"], "project": cfg["permit_days_project"],
                            "check": cfg["permit_check_days"], "demolish": cfg["demolish_days"]},
            "deadlines": cfg,
            "remind_methods": flow.REMIND_METHODS,
            "close_reasons": flow.CLOSE_REASONS,
            "file_kinds": FILE_KINDS,
            "legal_note": flow.LEGAL_NOTE,
        }

    @router.get("/permits")
    async def list_permits(
        so_to: Optional[str] = None, so_thua: Optional[str] = None, q: Optional[str] = None,
        user=Depends(get_current_user),
    ):
        filt: dict = {}
        if so_to:
            filt["so_to"] = so_to
        if so_thua:
            filt["so_thua"] = so_thua
        if q:
            rx = {"$regex": re.escape(q), "$options": "i"}
            filt["$or"] = [{"permit_no": rx}, {"owner_name": rx}, {"address": rx}]
        rows = await db.permits.find(filt, {"_id": 0}).limit(100).to_list(100)
        total = await db.permits.estimated_document_count()
        return {"items": rows, "total_in_db": total}

    @router.get("/cases/officers")
    async def list_officers(case_id: Optional[str] = None, staff=Depends(require_admin)):
        """Officers who can work. With case_id: only those in charge of the commune of that case."""
        q: dict = {"role": "manager", "locked": {"$ne": True}}
        if case_id:
            case = await db.cases.find_one({"id": case_id}, {"_id": 0, "ward_code": 1})
            if (case or {}).get("ward_code"):
                q["wards"] = case["ward_code"]
        return await db.users.find(q, {"_id": 0, "id": 1, "full_name": 1, "phone": 1, "wards": 1}).to_list(500)

    async def check_officer(officer_id: str, case: dict) -> dict:
        officer = await db.users.find_one({"id": officer_id, "role": "manager", "locked": {"$ne": True}}, {"_id": 0})
        if not officer:
            raise HTTPException(status_code=400, detail="Cán bộ khu vực không hợp lệ hoặc đã bị khóa")
        if case.get("ward_code") and case["ward_code"] not in (officer.get("wards") or []):
            raise HTTPException(status_code=400, detail="Cán bộ này không phụ trách xã/phường của hồ sơ")
        return officer

    # ---------------- Cases ----------------
    @router.get("/cases")
    async def list_cases(
        status: Optional[str] = None,
        phase: Optional[int] = None,
        violation_code: Optional[str] = None,
        source: Optional[str] = None,
        ward: Optional[str] = None,
        overdue: bool = False,
        role_view: Optional[str] = Query(None, description="citizen: my reports | violator: decisions about me"),
        user=Depends(get_current_user),
    ):
        role = user.get("role")
        q: dict = {}
        if role == "admin":
            pass
        elif role == "manager":
            q["assignment.officer_id"] = user["id"]
        elif role_view == "violator":
            q["violator_user_id"] = user["id"]
            q["status"] = {"$in": list(VIOLATOR_STATUSES)}
        else:
            q["reporter_user_id"] = user["id"]
        if status:
            q["status"] = status
        if phase:
            q["phase"] = phase
        if violation_code:
            q["violation_code"] = violation_code
        if source:
            q["source"] = source
        if ward:
            q["ward_code"] = ward
        rows = await db.cases.find(q, LIST_PROJECTION).sort("updated_at", -1).to_list(1000)
        day, cfg = today(), await deadlines.load(db)
        out = [_case_view(r, user, day, cfg) for r in rows]
        if overdue:
            out = [r for r in out if r.get("overdue")]
        if role in STAFF_ROLES:
            for r in out:
                r.pop("timeline", None)
            await add_ward_names(out)
            # Tin từ ấp được lọc trước
            out.sort(key=lambda r: not (r["status"] == "tiep_nhan" and r.get("source") == "hamlet_report"))
        return out

    @router.get("/cases/map")
    async def cases_map(request: Request, user=Depends(get_current_user)):
        """Red dots: open cases. Admin sees all, officers their own, citizens only what they reported."""
        q: dict = {"status": {"$nin": FINAL_STATUSES}, "latitude": {"$ne": None}, "longitude": {"$ne": None}}
        role = user.get("role")
        if role == "manager":
            q["assignment.officer_id"] = user["id"]
        elif role != "admin":
            q["reporter_user_id"] = user["id"]
        rows = await db.cases.find(q, {
            "_id": 0, "timeline": 0, "geometry": 0, "inspection": 0, "remediation": 0, "files": 0,
        }).sort("created_at", -1).to_list(2000)
        staff, day = role in STAFF_ROLES, today()
        if staff:
            await add_ward_names(rows)
        out = []
        for c in rows:
            info = flow.STATUSES[c["status"]]
            # Old cases keep whole images inline: too heavy for a map answer
            small = [p for p in c.get("photos") or [] if not p.startswith("data:")]
            item = {
                "id": c["id"], "code": c["code"], "title": c["title"], "address": c.get("address"),
                "source": c.get("source"), "latitude": c["latitude"], "longitude": c["longitude"],
                "status": c["status"], "status_label": info.label if staff else info.citizen_label,
                "created_at": c["created_at"], "photos": small, "simulated": bool(c.get("simulated")),
            }
            if staff:
                item.update({"aerial_photos": c.get("aerial_photos") or [], "ward_name": c.get("ward_name"),
                             "overdue": flow.is_overdue(c, day)})
            out.append(item)
        return store.hydrate(out, api_base(request))

    @router.get("/cases/stats")
    async def case_stats(staff=Depends(require_staff)):
        q = {} if staff["role"] == "admin" else {"assignment.officer_id": staff["id"]}
        rows = await db.cases.find(q, {"_id": 0, "status": 1, "phase": 1, "violation_code": 1, "assignment": 1,
                                      "decision": 1, "permit_track": 1, "reinspection": 1, "precheck_due": 1,
                                      "decision_due": 1, "commitments.due_date": 1}).to_list(5000)
        day = today()
        by_status: dict[str, int] = {}
        by_phase: dict[str, int] = {}
        by_code: dict[str, int] = {}
        overdue = 0
        for r in rows:
            by_status[r["status"]] = by_status.get(r["status"], 0) + 1
            by_phase[str(r.get("phase"))] = by_phase.get(str(r.get("phase")), 0) + 1
            if r.get("violation_code"):
                by_code[r["violation_code"]] = by_code.get(r["violation_code"], 0) + 1
            if flow.is_overdue(r, day):
                overdue += 1
        open_count = sum(n for s, n in by_status.items() if not flow.STATUSES[s].final)
        return {"total": len(rows), "open": open_count, "overdue": overdue,
                "by_status": by_status, "by_phase": by_phase, "by_code": by_code}

    @router.get("/cases/{case_id}")
    async def get_case(case_id: str, request: Request, user=Depends(get_current_user)):
        case = await load_case(case_id, user)
        return await view(case, user, request)

    @router.get("/cases/{case_id}/precheck-context")
    async def precheck_context(case_id: str, staff=Depends(require_staff)):
        case = await load_case(case_id, staff)
        parcel = await parcel_at(case.get("longitude"), case.get("latitude"))
        zone = None
        if case.get("longitude") is not None and case.get("latitude") is not None:
            zone = await db.planning_zones.find_one(
                {"geometry": {"$geoIntersects": {"$geometry": {
                    "type": "Point", "coordinates": [case["longitude"], case["latitude"]]}}}},
                {"_id": 0, "geometry": 0},
            )
        so_to = case.get("so_to") or (parcel or {}).get("so_to") or (parcel or {}).get("SoTo")
        so_thua = case.get("so_thua") or (parcel or {}).get("so_thua") or (parcel or {}).get("SoThua")
        permits = []
        if so_to and so_thua:
            permits = await db.permits.find({"so_to": str(so_to), "so_thua": str(so_thua)}, {"_id": 0}).to_list(20)
        permits_total = await db.permits.estimated_document_count()
        current_use = ((parcel or {}).get("loai_dat") or (parcel or {}).get("KyHieuLoaiDat") or "").upper() or None
        planned_use = (zone or {}).get("zone_code")
        plan_check = None
        if zone:
            plan_check = {
                "current_use": current_use,
                "planned_use": planned_use,
                "planned_name": zone.get("zone_name"),
                "plan_year": zone.get("plan_year"),
                "housing_allowed": bool(zone.get("allow_build")),
                "same_use": bool(current_use and planned_use and current_use == planned_use),
            }
        suggestion = case.get("violation_code")
        reason = None
        if not suggestion and case.get("ai_rule"):
            suggestion = flow.suggest_code(case["ai_rule"], has_permit=bool(permits))
            reason = "Theo luật phát hiện của AI"
        if not suggestion and plan_check:
            if not plan_check["housing_allowed"]:
                suggestion = "SAI_QUY_HOACH"
                reason = f"Vị trí thuộc quy hoạch {planned_use} ({zone.get('zone_name')}), không phải đất ở"
            elif permits:
                suggestion = "SAI_PHEP"
                reason = "Thửa đã có giấy phép: kiểm tra xây dựng sai nội dung giấy phép"
            else:
                suggestion = "KHONG_PHEP"
                reason = "Quy hoạch cho phép đất ở nhưng chưa tìm thấy giấy phép xây dựng cho thửa"
        return {
            "parcel": parcel,
            "zone": zone,
            "plan_check": plan_check,
            "suggestion_reason": reason,
            "permits": permits,
            "permits_loaded": permits_total > 0,
            "suggested_code": suggestion,
            "duplicates": await open_cases_on_parcel(so_to, so_thua, case["id"]),
        }

    @router.post("/cases/from-violation/{violation_id}")
    async def open_case_from_violation(violation_id: str, request: Request, staff=Depends(require_admin)):
        v = await db.violations.find_one({"id": violation_id}, {"_id": 0})
        if not v:
            raise HTTPException(status_code=404, detail="Không tìm thấy nghi vấn")
        if v.get("case_id"):
            existing = await db.cases.find_one({"id": v["case_id"]}, {"_id": 0})
            if existing:
                return await view(existing, staff, request)
        has_permit = False
        so_to = v.get("so_to") or v.get("SoTo")
        so_thua = v.get("so_thua") or v.get("SoThua")
        if so_to and so_thua:
            has_permit = await db.permits.count_documents({"so_to": str(so_to), "so_thua": str(so_thua)}) > 0
        case = await insert_case({
            "source": "ai_violation",
            "violation_id": violation_id,
            "mission_id": v.get("mission_id"),
            "ai_rule": v.get("rule_id"),
            "suggested_code": flow.suggest_code(v.get("rule_id"), has_permit),
            "title": v.get("reason") or "Nghi vấn từ ảnh flycam",
            "description": v.get("reason"),
            "address": v.get("DiaChi"),
            "latitude": v.get("latitude"),
            "longitude": v.get("longitude"),
            "so_to": str(so_to) if so_to else None,
            "so_thua": str(so_thua) if so_thua else None,
            "loai_dat": v.get("loai_dat") or v.get("KyHieuLoaiDat"),
            "area_m2": v.get("area_m2"),
            "geometry": v.get("geometry"),
            "ward_code": admin_units.current(v.get("MaPhuongXa")),
            "photos": [],
            "aerial_photos": [{"id": uuid.uuid4().hex, "image": v["thumbnail_url"], "note": "Ảnh từ đợt bay",
                               "sample": False, "by_name": "AI", "at": now_utc()}] if v.get("thumbnail_url") else [],
        }, staff, 2, flow.STEPS[2])
        await db.violations.update_one({"id": violation_id}, {"$set": {"case_id": case["id"], "updated_at": now_utc()}})
        return await view(case, staff, request)

    @router.post("/cases/{case_id}/actions/{action}")
    async def run_action(case_id: str, action: str, request: Request, payload: dict[str, Any] = Body(default={}),
                         user=Depends(get_current_user)):
        case = await load_case(case_id, user)
        if user.get("role") == "admin" and payload.get("officer_id") and action in (
                "assign", "reassign", "request_reinspection"):
            payload["officer_name"] = (await check_officer(payload["officer_id"], case))["full_name"]
        else:
            payload.pop("officer_id", None)
        now = now_utc()
        try:
            check_payload(payload)
            sets, entry = flow.apply_action(case, action, payload, user, now, await deadlines.load(db))
        except PhotoError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except flow.FlowError as exc:
            raise HTTPException(status_code=exc.status_code, detail=str(exc))
        sets = await store.externalize(case_id, sets, now)

        if action == "submit_record":
            phone = _digits((sets.get("violator") or {}).get("phone"))
            if phone:
                users = await db.users.find({"role": "citizen", "phone": {"$ne": None}, "locked": {"$ne": True}},
                                            {"_id": 0, "id": 1, "phone": 1}).to_list(5000)
                match = next((u for u in users if _digits(u.get("phone")) == phone), None)
                sets["violator_user_id"] = match["id"] if match else None

        # Two people (or a double tap) must not run the same step twice
        done = await db.cases.update_one(
            {"id": case_id, "status": case["status"], "updated_at": case["updated_at"]},
            {"$set": sets, "$push": {"timeline": entry}})
        if not done.matched_count:
            raise HTTPException(status_code=409, detail="Hồ sơ vừa được người khác cập nhật. Vui lòng tải lại.")
        updated = await db.cases.find_one({"id": case_id}, {"_id": 0})

        if updated.get("report_id"):
            await db.reports.update_one({"id": updated["report_id"]}, {"$set": {
                "status": flow.REPORT_STATUS_FOR[updated["status"]],
                "handled_by": user.get("full_name"),
                "updated_at": now_utc(),
            }})
        if updated.get("violation_id") and action == "precheck":
            await db.violations.update_one({"id": updated["violation_id"]}, {"$set": {
                "status": "rejected" if updated["status"] == "khong_vi_pham" else "confirmed",
                "reviewed_by": user.get("full_name"), "updated_at": now_utc(),
            }})

        officer_id = (updated.get("assignment") or {}).get("officer_id")
        violator_id = updated.get("violator_user_id")
        reporter_id = updated.get("reporter_user_id")
        code = updated["code"]
        admins = await admin_ids()
        proposed = updated["status"] == "de_xuat_cuong_che"
        closed_early = updated["status"] in ("khong_vi_pham", "da_dong")
        messages = {
            "precheck": ([reporter_id] if updated["status"] == "khong_vi_pham" else [],
                         "Kết quả tiền kiểm", f"{code}: không phát hiện vi phạm, hồ sơ đã đóng."),
            "assign": ([officer_id], "Bạn được giao kiểm tra thực địa",
                       f"{code}: hạn {_vn_date((updated.get('assignment') or {}).get('due_date'))}."),
            "accept": ([reporter_id], "Đang kiểm tra thực địa", f"{code}: cán bộ đã đến hiện trường."),
            "reassign": ([officer_id, (case.get("assignment") or {}).get("officer_id")], "Đổi cán bộ phụ trách",
                         f"{code}: {entry.get('note') or ''}"),
            "no_violation": (admins + [reporter_id], "Kết quả kiểm tra thực địa",
                             f"{code}: không phát hiện vi phạm, hồ sơ đã đóng."),
            "commit": (admins, "Hộ dân cam kết tự tháo dỡ", f"{code}: {entry.get('note') or ''}."),
            "recheck": (admins + ([reporter_id] if closed_early else []), "Kết quả kiểm tra lại cam kết",
                        f"{code}: đã tháo dỡ, hồ sơ đã đóng." if closed_early else f"{code}: {entry.get('note') or ''}."),
            "submit_record": (admins, "Biên bản vi phạm chờ ra quyết định", f"{code}: đã lập biên bản."),
            "return_record": ([officer_id], "Biên bản cần bổ sung", f"{code}: {entry.get('note') or ''}"),
            "decide": ([violator_id], "Quyết định xử phạt vi phạm hành chính",
                       f"{code}: số {(updated.get('decision') or {}).get('decision_no')}. Vui lòng xem chi tiết và thực hiện."),
            "redecide": ([violator_id, officer_id], "Quyết định xử phạt mới",
                         f"{code}: số {(updated.get('decision') or {}).get('decision_no')} do tiếp tục thi công."),
            "confirm_fine": ([violator_id], "Đã xác nhận nộp phạt", f"{code}: {entry.get('note') or ''}."),
            "record_enforcement": ([officer_id, violator_id], "Đã thi hành cưỡng chế", f"{code}: {entry.get('note') or ''}"),
            "report_continuing": (admins, "Phát hiện tiếp tục thi công sau biên bản",
                                  f"{code}: có thể lập quyết định mới." if updated.get("decision")
                                  else f"{code}: cần xử lý theo khoản 11 Điều 25."),
            "submit_permit": ([officer_id] + admins, "Kiểm tra hiện trạng sau khi có giấy phép",
                              f"{code}: hạn {_vn_date((updated.get('reinspection') or {}).get('due_date'))}."),
            "permit_expired": ([violator_id], "Buộc phá dỡ công trình vi phạm",
                               f"{code}: tự phá dỡ trước {_vn_date((updated.get('decision') or {}).get('remedy_deadline'))}."),
            "report_remediation": (admins, "Có báo cáo khắc phục mới", f"{code}: chờ yêu cầu hậu kiểm."),
            "request_reinspection": ([officer_id], "Yêu cầu hậu kiểm thực địa",
                                     f"{code}: hạn {_vn_date((updated.get('reinspection') or {}).get('due_date'))}."),
            "reinspect": (admins + [violator_id],
                          "Kết quả hậu kiểm",
                          f"{code}: {'đạt' if updated['status'] == 'hau_kiem_dat' else 'không đạt, cần tiếp tục khắc phục'}."),
            "close": ([reporter_id, violator_id], "Hồ sơ đã đóng", f"{code}: vụ việc đã xử lý xong."),
        }
        if action in messages:
            targets, title, body = messages[action]
            channels = ("in_app", "email") if action in ("assign", "reassign", "request_reinspection") else ("in_app",)
            await notify([t for t in targets if t and t != user.get("id")], title, body, updated, channels=channels)
        if proposed and not (case["status"] == "de_xuat_cuong_che"):
            await notify(admins, "Đề xuất cưỡng chế", f"{code}: {updated['enforcement']['reason']}.", updated,
                         channels=("in_app", "email"))
        if action == "decide" and reporter_id:
            await notify([reporter_id], "Phản ánh đang được xử lý", f"{code}: đã ban hành quyết định xử lý.", updated)

        return await view(updated, user, request)

    # ---------------- Ảnh bay chụp, tệp hồ sơ ----------------
    @router.get("/case-photos/{photo_id}")
    async def case_photo(photo_id: str, exp: int, sig: str):
        """No token here so <img> can load it: the signed, expiring link is the permission."""
        found = await store.read(photo_id, exp, sig)
        if not found:
            raise HTTPException(status_code=404, detail="Ảnh không tồn tại hoặc liên kết đã hết hạn")
        mime, body = found
        return Response(body, media_type=mime, headers={
            "Cache-Control": "private, max-age=43200", "X-Content-Type-Options": "nosniff"})

    async def put_file(case_id: str, data: str, mimes) -> str:
        try:
            return await store.put(case_id, data, now_utc(), mimes)
        except PhotoError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    @router.post("/cases/{case_id}/aerial-photos")
    async def add_aerial_photo(case_id: str, payload: AerialPhoto, request: Request, admin=Depends(require_admin)):
        case = await load_case(case_id, admin)
        if len(case.get("aerial_photos") or []) >= MAX_AERIAL:
            raise HTTPException(status_code=400, detail=f"Tối đa {MAX_AERIAL} ảnh bay chụp.")
        data = samples.aerial() if payload.use_sample else payload.image
        if not data:
            raise HTTPException(status_code=400, detail="Chưa chọn ảnh bay chụp.")
        ref = await put_file(case_id, data, ("image/jpeg", "image/png", "image/webp"))
        note = "Ảnh mẫu" if payload.use_sample else (payload.note or "").strip() or None
        await db.cases.update_one({"id": case_id}, {"$push": {"aerial_photos": {
            "id": uuid.uuid4().hex, "image": ref, "note": note, "sample": payload.use_sample,
            "taken_on": payload.taken_on, "by_name": admin["full_name"], "at": now_utc()}}})
        return await view(await load_case(case_id, admin), admin, request)

    @router.delete("/cases/{case_id}/aerial-photos/{photo_id}")
    async def remove_aerial_photo(case_id: str, photo_id: str, request: Request, admin=Depends(require_admin)):
        case = await load_case(case_id, admin)
        item = next((p for p in case.get("aerial_photos") or [] if p["id"] == photo_id), None)
        if not item:
            raise HTTPException(status_code=404, detail="Không tìm thấy ảnh")
        await db.cases.update_one({"id": case_id}, {"$pull": {"aerial_photos": {"id": photo_id}}})
        if str(item["image"]).startswith(REF):
            await db.case_photos.delete_one({"id": item["image"][len(REF):]})
        return await view(await load_case(case_id, admin), admin, request)

    @router.post("/cases/{case_id}/files")
    async def add_file(case_id: str, payload: CaseFile, request: Request, staff=Depends(require_staff)):
        case = await load_case(case_id, staff)
        if payload.kind not in FILE_KINDS:
            raise HTTPException(status_code=400, detail="Loại tệp không hợp lệ.")
        if len(case.get("files") or []) >= MAX_FILES:
            raise HTTPException(status_code=400, detail=f"Tối đa {MAX_FILES} tệp mỗi hồ sơ.")
        ref = await put_file(case_id, payload.data, FILE_MIMES)
        await db.cases.update_one({"id": case_id}, {"$push": {"files": {
            "id": uuid.uuid4().hex, "url": ref, "name": payload.name.strip()[:150] or "Tệp", "kind": payload.kind,
            "by_name": staff["full_name"], "at": now_utc()}}})
        return await view(await load_case(case_id, staff), staff, request)

    # ---------------- Dữ liệu giả lập ----------------
    @router.post("/admin/simulation")
    async def create_simulation(admin=Depends(require_admin)):
        """Two sample violations on the map: one reported by a citizen, one found by a flight."""
        # $sample first: a $match before it would scan all 330k parcels
        usable = {"cx": {"$ne": None}, "MaPhuongXa": {"$nin": [None, ""]}}
        parcels = await db.parcels.aggregate([{"$sample": {"size": 30}}, {"$match": usable}]).to_list(1) \
            or await db.parcels.find(usable).limit(1).to_list(1)
        if not parcels:
            raise HTTPException(status_code=400, detail="Chưa có dữ liệu thửa đất để đặt điểm giả lập.")
        first = parcels[0]
        near = await db.parcels.find_one({"MaPhuongXa": first["MaPhuongXa"], "id": {"$ne": first["id"]},
                                          "cx": {"$ne": None}}, {"_id": 0}) or first
        citizen = await db.users.find_one({"email": "citizen@quyhoach.vn", "role": "citizen"}, {"_id": 0}) or admin
        now, cid, aid = now_utc(), str(uuid.uuid4()), str(uuid.uuid4())
        report = {
            "id": str(uuid.uuid4()), "case_id": cid, "user_id": citizen["id"], "user_name": citizen["full_name"],
            "title": "[Giả lập] Nhà tiền chế dựng trên đất nông nghiệp",
            "description": "Dữ liệu giả lập: người dân chụp và gửi từ điện thoại.",
            "address": "Điểm giả lập từ điện thoại người dân", "latitude": first["cy"], "longitude": first["cx"],
            "gps_accuracy": 8.0, "reporter_type": "citizen", "violation_type": "construction", "status": "received",
            "image_base64": None, "images": [await store.put(cid, samples.ground(), now)],
            "admin_response": None, "implementer_notes": None, "handled_by": None,
            "simulated": True, "created_at": now, "updated_at": now,
        }
        await db.reports.insert_one(dict(report))
        one = await create_case_from_report(report, {**citizen, "email": "citizen@quyhoach.vn"})
        two = await insert_case({
            "id": aid, "source": "aerial", "simulated": True,
            "title": "[Giả lập] Công trình mới phát hiện từ ảnh bay chụp",
            "description": "Dữ liệu giả lập: ảnh bay chụp là ảnh mẫu.", "address": "Điểm giả lập từ ảnh bay chụp",
            "latitude": near["cy"], "longitude": near["cx"], "photos": [],
            "aerial_photos": [{"id": uuid.uuid4().hex, "image": await store.put(aid, samples.aerial(), now),
                               "note": "Ảnh mẫu", "sample": True, "by_name": admin["full_name"], "at": now}],
        }, admin, 2, flow.STEPS[2])
        return {"created": [{"id": c["id"], "code": c["code"]} for c in (one, two)]}

    @router.delete("/admin/simulation")
    async def delete_simulation(_admin=Depends(require_admin)):
        """Remove simulated cases only (created above, or sent by a demo account)."""
        rows = await db.cases.find({"simulated": True}, {"_id": 0, "id": 1, "report_id": 1}).to_list(2000)
        ids = [r["id"] for r in rows]
        reports = [r["report_id"] for r in rows if r.get("report_id")]
        await db.notifications.delete_many({"$or": [{"related_case_id": {"$in": ids}},
                                                    {"related_report_id": {"$in": reports}}]})
        await db.case_photos.delete_many({"case_id": {"$in": ids}})
        await db.reports.delete_many({"id": {"$in": reports}})
        await db.cases.delete_many({"id": {"$in": ids}, "simulated": True})
        return {"deleted": len(ids)}

    return router
