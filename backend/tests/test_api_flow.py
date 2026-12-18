"""Whole workflow through the HTTP API, with the three roles. Needs a throwaway MongoDB:

    TEST_MONGO_URL=mongodb://localhost:27018 python -m pytest tests

Skipped when TEST_MONGO_URL is not set. Uses its own database and drops it first.
"""
import asyncio
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

URL = os.environ.get("TEST_MONGO_URL")
if not URL:
    pytest.skip("TEST_MONGO_URL is not set", allow_module_level=True)

os.environ.update(MONGO_URL=URL, DB_NAME="quyhoach_pytest", JWT_SECRET="test-secret-for-local-pytest-only-32b")
for name in ("CRON_SECRET", "SMTP_HOST"):
    os.environ[name] = ""
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402
from pymongo import GEOSPHERE, MongoClient  # noqa: E402

PX = ("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk"
      "YPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")
PDF = "data:application/pdf;base64,JVBERi0xLjQK"
WARD_A, WARD_B = "90001", "90002"
A, B = (105.6301, 10.4551), (105.6401, 10.4551)


@pytest.fixture(scope="module")
def db():
    mongo = MongoClient(URL, tz_aware=True)
    mongo.drop_database("quyhoach_pytest")
    data = mongo["quyhoach_pytest"]
    rows = []
    for (x, y), ward in ((A, WARD_A), (B, WARD_B)):
        for i in range(3):
            w, s = x - 0.0001 + i * 0.0002, y - 0.0001
            rows.append({"id": f"{ward}-{i}", "MaPhuongXa": ward, "so_to": "1", "so_thua": str(i + 1),
                         "loai_dat": "LUC", "cx": w + 0.0001, "cy": s + 0.0001,
                         "geometry": {"type": "Polygon", "coordinates": [[[w, s], [w + 0.0002, s],
                                      [w + 0.0002, s + 0.0002], [w, s + 0.0002], [w, s]]]}})
    data.parcels.insert_many(rows)
    data.parcels.create_index([("geometry", GEOSPHERE)])
    return data


@pytest.fixture(scope="module")
def api(db):
    import server
    with TestClient(server.app) as client:
        yield client


def login(api, email, password):
    r = api.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def who(api):
    return {"admin": login(api, "admin@quyhoach.vn", "Admin@123"),
            "officer": login(api, "manager@quyhoach.vn", "Manager@123"),
            "citizen": login(api, "citizen@quyhoach.vn", "Citizen@123")}


def ok(r, code=200):
    assert r.status_code in (code, 201), r.text
    return r.json()


def send_report(api, who, at=A, **extra):
    r = api.post("/api/reports", headers=who["citizen"], json={
        "title": "Nhà xây trên đất lúa", "description": "x", "address": "y",
        "longitude": at[0], "latitude": at[1], "gps_accuracy": 6, "images": [PX], **extra})
    return ok(r)["case_id"]


def test_report_lists_leave_photos_out(api, who):
    cid = send_report(api, who)
    mine = ok(api.get("/api/reports/mine", headers=who["citizen"]))
    row = next(r for r in mine if r["case_id"] == cid)
    assert not row["images"] and not row["image_base64"]
    assert ok(api.get(f"/api/reports/{row['id']}", headers=who["citizen"]))["images"]


def act(api, who, role, case_id, action, payload=None, code=200):
    r = api.post(f"/api/cases/{case_id}/actions/{action}", headers=who[role], json=payload or {})
    assert r.status_code == code, f"{action}: {r.status_code} {r.text}"
    return r.json()


def officer_id(api, who):
    return ok(api.get("/api/cases/officers", headers=who["admin"]))[0]["id"]


RECORD = {"record_no": "01/BB", "description": "Nhà 1 tầng", "violation_code": "SAI_QUY_HOACH", "work_type": "a",
          "construction_state": "da_hoan_thanh", "violator_name": "Nguyễn Văn An", "violator_phone": "0903 333 444",
          "subject_type": "ca_nhan", "stop_order": True, "photos": [PX], "record_photos": [PX]}


def at_site(api, who, **extra):
    cid = send_report(api, who, **extra)
    act(api, who, "admin", cid, "precheck", {"result": "violation", "violation_code": "SAI_QUY_HOACH"})
    act(api, who, "admin", cid, "assign", {"officer_id": officer_id(api, who)})
    act(api, who, "officer", cid, "accept")
    return cid


def test_report_needs_gps_and_at_most_five_photos(api, who):
    body = {"title": "a", "description": "b", "address": "c"}
    assert api.post("/api/reports", headers=who["citizen"], json=body).status_code == 422
    body.update(latitude=A[1], longitude=A[0], images=[PX] * 6)
    assert api.post("/api/reports", headers=who["citizen"], json=body).status_code == 400
    body["images"] = ["data:image/svg+xml;base64,PHN2Zz4="]
    assert api.post("/api/reports", headers=who["citizen"], json=body).status_code == 400


def test_two_reports_are_two_dots_and_stay_private(api, who):
    one, two = send_report(api, who), send_report(api, who, at=B, reporter_type="hamlet")
    dots = {d["id"]: d for d in ok(api.get("/api/cases/map", headers=who["admin"]))}
    assert dots[one]["longitude"] == A[0] and dots[two]["latitude"] == B[1]
    assert dots[two]["source"] == "hamlet_report"
    url = dots[one]["photos"][0]
    assert url.startswith("http://testserver/api/case-photos/")
    path = url.replace("http://testserver", "")
    assert api.get(path).headers["content-type"] == "image/png"
    assert api.get(path[:-1] + ("0" if path[-1] != "0" else "1")).status_code == 404
    assert {d["id"] for d in ok(api.get("/api/cases/map", headers=who["citizen"]))} >= {one, two}
    assert ok(api.get("/api/cases/map", headers=who["officer"])) == []  # nothing assigned yet
    assert api.get(f"/api/cases/{one}", headers=who["officer"]).status_code == 403
    assert ok(api.get("/api/cases", headers=who["admin"]))[0]["id"] == two  # ấp first
    ok(api.post("/api/auth/register", json={"email": "khac@example.com", "password": "Test@1234", "full_name": "Khác"}))
    other = login(api, "khac@example.com", "Test@1234")
    assert ok(api.get("/api/cases/map", headers=other)) == []


def test_full_workflow_to_closed(api, who, db):
    cid = at_site(api, who)
    act(api, who, "officer", cid, "commit", {"violator_name": "Nguyễn Văn An", "content": "Tháo dỡ", "photos": [PX]})
    c = act(api, who, "officer", cid, "submit_record", {**RECORD, "note": "Vẫn xây tiếp"})
    assert c["status"] == "cho_quyet_dinh" and c["inspection"]["record_photos"][0].startswith("http")
    c = act(api, who, "admin", cid, "decide", {"decision_no": "01/QĐ", "fine_amount": 45_000_000, "photos": [PX]})
    assert c["status"] == "cho_khac_phuc"
    act(api, who, "officer", cid, "report_continuing", {"note": "Vẫn xây", "photos": [PX]})
    act(api, who, "admin", cid, "redecide", {"decision_no": "02/QĐ", "fine_amount": 45_000_000})
    mine = ok(api.get(f"/api/cases/{cid}", headers=who["citizen"]))
    assert mine["decision"]["decision_no"] == "02/QĐ" and "reporter_name" not in mine and "photos" not in mine
    act(api, who, "officer", cid, "confirm_fine", {"decision_no": "01/QĐ"}, 400)  # no receipt
    act(api, who, "officer", cid, "confirm_fine", {"decision_no": "01/QĐ", "receipt_photo": PX})
    act(api, who, "citizen", cid, "report_remediation", {"fine_paid": True, "photos": [PX]}, 400)
    act(api, who, "citizen", cid, "report_remediation", {"fine_paid": True, "receipt_photo": PX, "photos": [PX]})
    act(api, who, "admin", cid, "request_reinspection")
    c = act(api, who, "officer", cid, "reinspect", {"result": "fail", "photos": [PX], "note": "Còn mái"})
    assert c["status"] == "de_xuat_cuong_che"
    c = ok(api.post(f"/api/cases/{cid}/files", headers=who["admin"],
                    json={"name": "QĐ cưỡng chế.pdf", "kind": "cuong_che", "data": PDF}))
    assert c["files"][0]["url"].startswith("http")
    act(api, who, "admin", cid, "record_enforcement", {"note": "Đã tháo dỡ", "photos": [PX]})
    act(api, who, "admin", cid, "close", code=400)  # 02/QĐ is not paid yet
    act(api, who, "officer", cid, "confirm_fine")  # receipt already sent by the citizen
    c = act(api, who, "admin", cid, "close")
    assert c["status"] == "da_dong" and c["closed"]["reason_code"] == "da_thi_hanh"
    raw = db.cases.find_one({"id": cid})
    assert "base64" not in str(raw)
    titles = {n["title"] for n in ok(api.get("/api/notifications", headers=who["admin"]))}
    assert "Đề xuất cưỡng chế" in titles


def test_same_step_cannot_run_twice(api, who):
    cid = send_report(api, who)
    act(api, who, "admin", cid, "precheck", {"result": "violation"})
    assert api.post(f"/api/cases/{cid}/actions/precheck", headers=who["admin"],
                    json={"result": "violation"}).status_code >= 400


def test_settings_apply_to_new_cases_only(api, who):
    before = ok(api.get(f"/api/cases/{send_report(api, who)}", headers=who["admin"]))
    assert api.put("/api/admin/settings/deadlines", headers=who["officer"], json={"precheck_days": 9}).status_code == 403
    assert api.put("/api/admin/settings/deadlines", headers=who["admin"], json={"precheck_days": 0}).status_code == 400
    ok(api.put("/api/admin/settings/deadlines", headers=who["admin"], json={"precheck_days": 9}))
    after = ok(api.get(f"/api/cases/{send_report(api, who)}", headers=who["admin"]))
    again = ok(api.get(f"/api/cases/{before['id']}", headers=who["admin"]))
    assert again["deadline"] == before["deadline"] and after["deadline"] > before["deadline"]
    change = ok(api.get("/api/admin/settings/deadlines/history", headers=who["admin"]))[0]
    assert change["changes"][0]["old"] == 2 and change["changes"][0]["new"] == 9 and change["by_name"]
    ok(api.put("/api/admin/settings/deadlines", headers=who["admin"], json={"precheck_days": 2}))


def test_wards_accounts_and_audit(api, who):
    user = ok(api.post("/api/admin/users", headers=who["admin"], json={
        "email": "cb@example.com", "password": "Test@1234", "full_name": "Cán bộ A", "role": "manager",
        "wards": [WARD_A]}))
    cid = send_report(api, who, at=B)
    act(api, who, "admin", cid, "precheck", {"result": "violation"})
    act(api, who, "admin", cid, "assign", {"officer_id": user["id"]}, 400)  # other commune
    assert user["id"] not in {o["id"] for o in ok(api.get(f"/api/cases/officers?case_id={cid}", headers=who["admin"]))}
    cid = send_report(api, who)
    act(api, who, "admin", cid, "precheck", {"result": "violation"})
    act(api, who, "admin", cid, "assign", {"officer_id": user["id"]})
    token = login(api, "cb@example.com", "Test@1234")
    assert [c["id"] for c in ok(api.get("/api/cases", headers=token))] == [cid]
    assert ok(api.get("/api/cases", headers=token))[0]["ward_name"].startswith(f"Mã {WARD_A}")
    r = api.put(f"/api/admin/users/{user['id']}", headers=who["admin"], json={"wards": [WARD_B]})
    assert r.status_code == 409  # still has an open case there
    assert api.post("/api/admin/users", headers=token, json={}).status_code in (403, 422)
    ok(api.put(f"/api/admin/users/{user['id']}", headers=who["admin"], json={"locked": True}))
    assert api.get("/api/cases", headers=token).status_code == 401
    assert api.post("/api/auth/login", json={"email": "cb@example.com", "password": "Test@1234"}).status_code == 403
    log = ok(api.get("/api/admin/users/audit", headers=who["admin"]))
    assert [x["action"] for x in log[:2]] == ["lock", "create"]


def test_daily_job_reminds_once_a_day_and_proposes_enforcement(api, who, db):
    import server
    import reminder_job
    cid = at_site(api, who)
    act(api, who, "officer", cid, "submit_record", RECORD)
    act(api, who, "admin", cid, "decide", {"decision_no": "77/QĐ", "fine_amount": 45_000_000})
    for _ in range(3):
        c = act(api, who, "officer", cid, "remind_owner", {"method": "goi_dien", "note": "Đã báo"})
    assert c["reminder_count"] == 3 and c["status"] == "cho_khac_phuc"

    def run(days):
        now = datetime.now(timezone.utc) + timedelta(days=days)
        return api.portal.call(reminder_job.run, server.db, server._notifier, now)

    assert run(5)["reminded"] > 0
    assert run(5) == {**run(5), "reminded": 0}
    assert db.cases.find_one({"id": cid})["status"] == "cho_khac_phuc"
    assert run(14)["reminded"] >= 1  # one day before
    assert run(16)["enforced"] == 1
    assert db.cases.find_one({"id": cid})["status"] == "de_xuat_cuong_che"
    assert ok(api.get("/api/cron/reminders")) == {"ok": True}
    os.environ["CRON_SECRET"] = "s"
    assert api.get("/api/cron/reminders").status_code == 401
    assert api.get("/api/cron/reminders", headers={"Authorization": "Bearer s"}).status_code == 200
    os.environ["CRON_SECRET"] = ""


def test_simulation_and_aerial_photos(api, who, db):
    made = ok(api.post("/api/admin/simulation", headers=who["admin"]))["created"]
    dots = {d["id"]: d for d in ok(api.get("/api/cases/map", headers=who["admin"]))}
    first, second = (dots[m["id"]] for m in made)
    assert first["photos"] and second["aerial_photos"][0]["sample"]
    assert api.post(f"/api/cases/{first['id']}/aerial-photos", headers=who["officer"], json={}).status_code == 403
    c = ok(api.post(f"/api/cases/{first['id']}/aerial-photos", headers=who["admin"], json={"use_sample": True}))
    ok(api.delete(f"/api/cases/{first['id']}/aerial-photos/{c['aerial_photos'][0]['id']}", headers=who["admin"]))
    real = db.cases.insert_one({"id": "real", "status": "da_dong", "simulated": False}).inserted_id
    ok(api.delete("/api/admin/simulation", headers=who["admin"]))
    assert db.cases.count_documents({"simulated": True}) == 0 and db.cases.find_one({"_id": real})


def test_storage_report_is_for_admin(api, who):
    body = ok(api.get("/api/admin/storage", headers=who["admin"]))
    assert body["used"] > 0 and {"parcels", "case_photos"} <= {c["name"] for c in body["collections"]}
    assert api.get("/api/admin/storage", headers=who["officer"]).status_code == 403


def test_admin_units(api, who):
    import admin_units as au
    assert len(au.PROVINCES) == 34 and len(au.WARDS) == 3321
    assert au.name(au.current("29872")) == "Phường Cao Lãnh"  # Phường 4 cũ
    assert au.name(au.current("29863")) == "Phường Mỹ Ngãi"  # Phường 11 cũ
    assert all(au.current(new) == new for new in au._LEGACY.values())  # converting twice changes nothing
    assert {"29866", "29869", "29872"} <= set(au.parcel_codes(["29869"])) and "29863" not in au.parcel_codes(["29869"])
    body = ok(api.get("/api/admin-units", headers=who["officer"]))
    assert len(body["provinces"]) == 34 and body["default_province"] == "82"
    assert len(ok(api.get("/api/admin-units/82/wards", headers=who["admin"]))) == 102


def test_old_ward_codes_are_moved_once(api, who, db):
    import server
    from routers.settings import migrate_wards
    db.users.insert_one({"id": "old-ward", "email": "old-ward@example.com", "password_hash": "x", "full_name": "Cũ",
                         "role": "manager", "wards": ["29872", "29875", "29881"], "created_at": datetime.now(timezone.utc)})
    db.wards.insert_one({"code": "29872", "name": ""})
    db.cases.insert_one({"id": "old-ward-case", "code": "HS-CU", "status": "da_dong", "ward_code": "29872"})
    db.settings.delete_one({"id": "ward_units"})
    api.portal.call(migrate_wards, server.db)
    assert db.users.find_one({"id": "old-ward"})["wards"] == ["29869", "29884"]
    assert db.cases.find_one({"id": "old-ward-case"})["ward_code"] == "29869"
    assert not db.wards.find_one({"code": "29872"})
    db.users.delete_one({"id": "old-ward"})
    db.cases.delete_one({"id": "old-ward-case"})


def test_account_email_set_password_and_switch(api, who, monkeypatch):
    import server
    email, sent = server._notifier.channels["email"], []
    new = {"email": "moi@example.com", "full_name": "Cán bộ Mới", "role": "manager", "wards": ["29869", WARD_A]}
    assert api.post("/api/admin/users", headers=who["admin"], json=new).status_code == 400  # no mailbox yet
    monkeypatch.setattr(email, "host", "smtp.test")
    monkeypatch.setattr(email, "sender", "noreply@example.com")
    monkeypatch.setattr(email, "_deliver", lambda to, title, body: sent.append((to, title, body)))

    user = ok(api.post("/api/admin/users", headers=who["admin"], json=new))
    assert user["account_email"] == "sent" and user["ward_names"]["29869"] == "Phường Cao Lãnh"
    to, _, body = sent.pop()
    assert to == ["moi@example.com"] and "Phường Cao Lãnh" in body
    token = body.split("/set-password#")[1].split()[0]
    assert api.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401  # not a login
    ok(api.post("/api/auth/set-password", json={"token": token, "password": "Moi@12345"}))
    assert api.post("/api/auth/set-password", json={"token": token, "password": "Khac@12345"}).status_code == 400
    headers = login(api, "moi@example.com", "Moi@12345")

    def assign():
        cid = send_report(api, who)
        act(api, who, "admin", cid, "precheck", {"result": "violation"})
        act(api, who, "admin", cid, "assign", {"officer_id": user["id"]})
    assign()
    assert [s[0] for s in sent] == [["moi@example.com"]]
    sent.clear()
    assert ok(api.put("/api/admin/settings/email", headers=who["admin"], json={"enabled": False}))["enabled"] is False
    assert api.put("/api/admin/settings/email", headers=who["officer"], json={"enabled": True}).status_code == 403
    before = len(ok(api.get("/api/notifications", headers=headers)))
    assign()
    assert not sent and len(ok(api.get("/api/notifications", headers=headers))) == before + 1  # in-app still arrives
    assert ok(api.post(f"/api/admin/users/{user['id']}/account-email", headers=who["admin"]))["account_email"] == "off"
    ok(api.put("/api/admin/settings/email", headers=who["admin"], json={"enabled": True}))


def test_one_account_per_email(api, who, db):
    import asyncio as aio
    import server
    assert db.users.index_information()["email_1"]["unique"]
    db.users.delete_one({"email": "citizen@quyhoach.vn"})

    async def three_instances():
        await aio.gather(*(server.seed_data() for _ in range(3)))
    api.portal.call(three_instances)
    assert db.users.count_documents({"email": "citizen@quyhoach.vn"}) == 1
    # Two requests that both passed the "already used" check
    same = {"email": "trung@example.com", "password": "Test@1234", "full_name": "Trùng"}

    async def twice():
        return await aio.gather(*(server.register(server.RegisterRequest(**same)) for _ in range(2)),
                                return_exceptions=True)
    results = api.portal.call(twice)
    assert sum(isinstance(r, Exception) for r in results) == 1
    assert db.users.count_documents({"email": "trung@example.com"}) == 1
    assert api.post("/api/auth/register", json=same).status_code == 400
