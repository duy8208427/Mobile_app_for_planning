"""Sending notifications, separate from the case workflow.

A channel is an object with `async send(users, title, body, case)`. To add push, SMS
or Zalo later: write one more channel and add it to `Notifier.channels`.
Email needs SMTP_HOST; without it the email channel does nothing.
"""
from __future__ import annotations

import asyncio
import logging
import os
import smtplib
import ssl
import uuid
from email.message import EmailMessage

log = logging.getLogger(__name__)

# Seeded demo accounts do not own these mailboxes: never email them
DEMO_EMAILS = {"admin@quyhoach.vn", "manager@quyhoach.vn", "citizen@quyhoach.vn"}


EMAIL_SETTINGS_ID = "email"


class InAppChannel:
    name = "in_app"

    def __init__(self, db, now_utc):
        self.db, self.now_utc = db, now_utc

    async def send(self, users: list[dict], title: str, body: str, case: dict) -> None:
        now = self.now_utc()
        await self.db.notifications.insert_many([{
            "id": str(uuid.uuid4()), "user_id": u["id"], "title": title, "body": body, "type": "case_status",
            "related_case_id": case["id"], "related_report_id": case.get("report_id"),
            "read": False, "created_at": now,
        } for u in users])


class EmailChannel:
    name = "email"

    def __init__(self, db):
        self.db = db
        self.host = os.environ.get("SMTP_HOST", "").strip()
        self.port = int(os.environ.get("SMTP_PORT", "").strip() or 587)
        self.user = os.environ.get("SMTP_USER", "").strip()
        self.password = os.environ.get("SMTP_PASSWORD", "")
        self.sender = os.environ.get("SMTP_FROM", "").strip() or self.user

    @property
    def configured(self) -> bool:
        return bool(self.host and self.sender)

    async def switched_on(self) -> bool:
        """Admin switch in Cấu hình. Off: people only get the in-app notification."""
        doc = await self.db.settings.find_one({"id": EMAIL_SETTINGS_ID}, {"_id": 0, "enabled": 1})
        return (doc or {}).get("enabled", True)

    def _deliver(self, recipients: list[str], title: str, body: str) -> None:
        ctx = ssl.create_default_context()
        if self.port == 465:
            server = smtplib.SMTP_SSL(self.host, self.port, timeout=10, context=ctx)
        else:
            server = smtplib.SMTP(self.host, self.port, timeout=10)
        with server:
            if self.port != 465:
                server.starttls(context=ctx)
            if self.user:
                server.login(self.user, self.password)
            for to in recipients:
                msg = EmailMessage()
                msg["Subject"], msg["From"], msg["To"] = " ".join(title.split()), self.sender, to
                msg.set_content(body)
                server.send_message(msg)

    async def send(self, users: list[dict], title: str, body: str, case: dict) -> None:
        recipients = [u["email"] for u in users if u.get("email") and u["email"] not in DEMO_EMAILS]
        if recipients and self.configured and await self.switched_on():
            await asyncio.to_thread(self._deliver, recipients, title, body)


class Notifier:
    def __init__(self, db, now_utc):
        self.db = db
        self.channels = {c.name: c for c in (InAppChannel(db, now_utc), EmailChannel(db))}

    async def send(self, user_ids, title: str, body: str, case: dict, channels=("in_app",)) -> None:
        """A failing channel is logged and never blocks the workflow or the other channels."""
        ids = [u for u in dict.fromkeys(user_ids) if u]
        if not ids:
            return
        users = await self.db.users.find(
            {"id": {"$in": ids}, "locked": {"$ne": True}}, {"_id": 0, "id": 1, "email": 1}).to_list(1000)
        if not users:
            return
        for name in channels:
            try:
                await self.channels[name].send(users, title, body, case)
            except Exception:
                log.exception("Notification channel %s failed", name)
