"""Cấu hình thời hạn: values live in the `settings` collection, not in case_flow.py.

New values only apply to deadlines computed after saving: every deadline is stored
on the case when it starts (see case_flow.apply_action), so running cases keep theirs.
"""
from __future__ import annotations

import uuid
from typing import Any

SETTINGS_ID = "deadlines"
_DECREE = "Điều 85 Nghị định 339/2026/NĐ-CP"

FIELDS: dict[str, dict[str, Any]] = {
    "precheck_days": {"label": "Hạn tiền kiểm", "default": 2, "max": 60, "unit": "ngày"},
    "inspection_days": {"label": "Hạn kiểm tra thực địa", "default": 3, "max": 60, "unit": "ngày"},
    "commitment_days": {"label": "Hạn cam kết tự tháo dỡ", "default": 7, "max": 60, "unit": "ngày"},
    "commitment_max": {"label": "Số lần cam kết tối đa", "default": 3, "max": 10, "unit": "lần",
                       "legal": "Điều 58 Luật Xử lý vi phạm hành chính (lập biên bản kịp thời)"},
    "decision_days": {"label": "Hạn ra quyết định", "default": 7, "max": 90, "unit": "ngày"},
    "demolish_days": {"label": "Hạn phá dỡ, khắc phục", "default": 15, "max": 365, "unit": "ngày", "legal": _DECREE},
    "reinspection_days": {"label": "Hạn hậu kiểm", "default": 3, "max": 60, "unit": "ngày"},
    "permit_check_days": {"label": "Hạn kiểm tra sau cấp phép", "default": 5, "max": 60, "unit": "ngày",
                          "legal": _DECREE},
    "permit_days_house": {"label": "Hạn cấp phép: nhà ở riêng lẻ", "default": 35, "max": 730, "unit": "ngày",
                          "legal": _DECREE},
    "permit_days_project": {"label": "Hạn cấp phép: công trình khác", "default": 120, "max": 730, "unit": "ngày",
                            "legal": _DECREE},
    "remind_before_days": {"label": "Nhắc trước hạn", "default": 1, "max": 30, "unit": "ngày"},
    "remind_max": {"label": "Số lần nhắc chủ nhà trước khi đề xuất cưỡng chế", "default": 3, "max": 20, "unit": "lần"},
}

DEFAULTS: dict[str, int] = {k: f["default"] for k, f in FIELDS.items()}


def validate(values: dict) -> dict[str, int]:
    """Return clean values. Raises ValueError (Vietnamese, user-facing) on bad input."""
    clean: dict[str, int] = {}
    for key, value in values.items():
        field = FIELDS.get(key)
        if not field:
            raise ValueError(f"Tham số không hợp lệ: {key}")
        if isinstance(value, bool) or not isinstance(value, int) or value < 1:
            raise ValueError(f"{field['label']} phải là số nguyên dương.")
        if value > field["max"]:
            raise ValueError(f"{field['label']} tối đa {field['max']} {field['unit']}.")
        clean[key] = value
    return clean


async def seed(db, now) -> None:
    """First run: store the values the code used so far."""
    await db.settings.update_one(
        {"id": SETTINGS_ID},
        {"$setOnInsert": {"id": SETTINGS_ID, "values": dict(DEFAULTS), "updated_at": now, "updated_by": "Hệ thống"}},
        upsert=True,
    )


async def load(db) -> dict[str, int]:
    doc = await db.settings.find_one({"id": SETTINGS_ID}, {"_id": 0}) or {}
    return {**DEFAULTS, **(doc.get("values") or {})}


async def save(db, values: dict, user: dict, now) -> None:
    clean = validate(values)
    current = await load(db)
    changes = [{"key": k, "label": FIELDS[k]["label"], "old": current[k], "new": v}
               for k, v in clean.items() if current[k] != v]
    if not changes:
        return
    await db.settings.update_one(
        {"id": SETTINGS_ID},
        {"$set": {**{f"values.{c['key']}": c["new"] for c in changes},
                  "updated_at": now, "updated_by": user.get("full_name")}},
        upsert=True,
    )
    await db.settings_history.insert_one({
        "id": str(uuid.uuid4()), "changes": changes, "by_id": user.get("id"),
        "by_name": user.get("full_name"), "at": now,
    })
