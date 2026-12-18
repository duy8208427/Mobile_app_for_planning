"""Account email: who you are in the system, where to log in, and a link to set your own password.

The password itself is never emailed. The link is signed with a key of its own, so it
cannot be used as a login token, and carries a fingerprint of the current password
hash and email, so it stops working as soon as either one changes.
"""
from __future__ import annotations

import hashlib
import hmac
import logging
import os
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt

import admin_units
from notifier import DEMO_EMAILS

log = logging.getLogger(__name__)
LINK_HOURS = 72
WEB_URL = (os.environ.get("WEB_URL") or "https://quyhoach-web.vercel.app").rstrip("/")
APP_URL = (os.environ.get("APP_URL") or "https://quyhoach-citizen.vercel.app").rstrip("/")


def _key(secret: str) -> str:
    return hmac.new(secret.encode(), b"set-password", hashlib.sha256).hexdigest()


def _fingerprint(user: dict, secret: str) -> str:
    return hmac.new(_key(secret).encode(), f"{user['email']}|{user['password_hash']}".encode(), hashlib.sha256).hexdigest()[:24]


def make_token(user: dict, secret: str) -> str:
    return jwt.encode({"uid": user["id"], "fp": _fingerprint(user, secret),
                       "exp": datetime.now(timezone.utc) + timedelta(hours=LINK_HOURS)}, _key(secret), algorithm="HS256")


async def user_for(db, token: str, secret: str) -> Optional[dict]:
    try:
        data = jwt.decode(token, _key(secret), algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    user = await db.users.find_one({"id": data.get("uid"), "locked": {"$ne": True}}, {"_id": 0})
    if not user or not hmac.compare_digest(str(data.get("fp", "")), _fingerprint(user, secret)):
        return None
    return user


async def available(notifier) -> bool:
    email = notifier.channels["email"]
    return email.configured and await email.switched_on()


async def send(notifier, user: dict, role: str, secret: str) -> str:
    """sent | off | not_configured | demo | failed. Never raises: the account exists either way."""
    email = notifier.channels["email"]
    if user["email"] in DEMO_EMAILS:
        return "demo"
    if not email.configured:
        return "not_configured"
    if not await email.switched_on():
        return "off"
    lines = [f"Chào {user['full_name']},", "", "Admin đã tạo tài khoản cho bạn trên hệ thống QuyHoạch AI.", "",
             f"Tên đăng nhập: {user['email']}", f"Vai trò: {role}"]
    if user.get("wards"):
        lines.append("Khu vực phụ trách: " + ", ".join(admin_units.name(c) for c in user["wards"]))
    lines += ["", f"Đặt mật khẩu của bạn (link dùng một lần, hiệu lực {LINK_HOURS} giờ):",
              # After "#", so the token never reaches server logs
              f"{WEB_URL}/set-password#{make_token(user, secret)}", "",
              f"Đăng nhập: {WEB_URL if user['role'] == 'admin' else APP_URL}", "",
              "Nếu bạn không liên quan tới hệ thống này, hãy bỏ qua email."]
    try:
        await email.send([user], "Tài khoản QuyHoạch AI của bạn", "\n".join(lines), {"id": None})
        return "sent"
    except Exception:
        log.exception("Account email failed")
        return "failed"
