"""Daily reminder job: remind before a deadline and while it is overdue.

Safe to run several times: each case is handled at most once per Vietnamese day.
Automatic reminders are only logged (`auto_reminders`). What counts towards
"đề xuất cưỡng chế" is staff pressing "Đã nhắc chủ nhà" (case["reminders"]).
"""
from __future__ import annotations

from datetime import date, datetime

import case_flow as flow
import deadlines

OWNER_STATUSES = ("cho_cap_phep", "cho_khac_phuc")
FINAL = [k for k, v in flow.STATUSES.items() if v.final]
SYSTEM = {"by_id": None, "by_name": "Hệ thống", "by_role": "system"}
MAX_CASES = 5000


def due_text(days_left: int, deadline: str) -> str:
    y, m, d = deadline[:10].split("-")
    when = f"{d}/{m}/{y}"
    if days_left < 0:
        return f"quá hạn {-days_left} ngày (hạn {when})"
    if days_left == 0:
        return f"đến hạn hôm nay ({when})"
    return f"còn {days_left} ngày (hạn {when})"


async def run(db, notifier, now: datetime) -> dict:
    today = flow.vn_today(now)
    stamp = today.isoformat()
    cfg = await deadlines.load(db)
    admins = [u["id"] for u in await db.users.find({"role": "admin"}, {"_id": 0, "id": 1}).to_list(500)]
    rows = await db.cases.find(
        {"status": {"$nin": FINAL}, "auto_reminded_on": {"$ne": stamp}},
        {"_id": 0, "timeline": 0, "photos": 0, "geometry": 0},
    ).to_list(MAX_CASES)

    digest: dict[str, list[str]] = {}
    reminded = enforced = 0
    for case in rows:
        deadline = flow.deadline_of(case)
        if not deadline:
            continue
        days_left = (date.fromisoformat(str(deadline)[:10]) - today).days
        if days_left > cfg["remind_before_days"]:
            continue
        # Claim the case first, so two runs at the same time cannot both remind
        claimed = await db.cases.update_one(
            {"id": case["id"], "status": case["status"], "auto_reminded_on": {"$ne": stamp}},
            {"$set": {"auto_reminded_on": stamp},
             "$push": {"auto_reminders": {"at": now, "deadline": deadline, "days_left": days_left,
                                          "stage": case["status"]}}},
        )
        if not claimed.modified_count:
            continue

        officer = (case.get("assignment") or {}).get("officer_id")
        staff = [u for u in [officer, *admins] if u]
        label = flow.STATUSES[case["status"]].label
        line = f"{case['code']} ({label}): {due_text(days_left, deadline)}"

        if flow.should_enforce(case, today):
            reason = f"Quá hạn khắc phục, đã nhắc chủ nhà {flow.owner_reminders(case)} lần"
            sets, entry = flow.enforcement_update(case, reason, {**SYSTEM, "at": now}, now)
            done = await db.cases.update_one(
                {"id": case["id"], "status": case["status"]}, {"$set": sets, "$push": {"timeline": entry}})
            if done.modified_count:
                enforced += 1
                line = f"{case['code']}: đề xuất cưỡng chế. {reason}."
                await notifier.send(staff, "Đề xuất cưỡng chế", line, case)
                for uid in staff:
                    digest.setdefault(uid, []).append(line)
                continue

        reminded += 1
        title = "Hồ sơ quá hạn" if days_left < 0 else "Hồ sơ sắp đến hạn"
        await notifier.send(staff, title, line, case)
        if case["status"] in OWNER_STATUSES and case.get("violator_user_id"):
            await notifier.send([case["violator_user_id"]], "Nhắc thực hiện quyết định xử phạt",
                                f"{case['code']}: {due_text(days_left, deadline)}.", case)
        for uid in staff:
            digest.setdefault(uid, []).append(line)

    # One email per person instead of one per case
    for uid, lines in digest.items():
        await notifier.send([uid], f"Nhắc hạn hồ sơ ngày {today.strftime('%d/%m/%Y')}: {len(lines)} hồ sơ",
                            "\n".join(f"- {x}" for x in lines), {"id": None}, channels=("email",))
    return {"date": stamp, "reminded": reminded, "enforced": enforced}
