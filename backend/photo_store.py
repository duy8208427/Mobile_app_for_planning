"""Photos and files of a case live in `case_photos`, one document each.

Cases only keep "ref:<id>". Two limits make this necessary: a MongoDB document is at
most 16 MB, and a Vercel function can return at most 4.5 MB. Clients get a signed,
expiring URL instead of the bytes, usable directly in <img>/<Image>.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import re
import time
import uuid

REF = "ref:"
HALF_DAY = 12 * 3600
IMAGE_MIMES = ("image/jpeg", "image/png", "image/webp")
FILE_MIMES = IMAGE_MIMES + ("application/pdf",)
_DATA_URL = re.compile(r"^data:([a-z]+/[a-z0-9.+-]+);base64,(.+)$", re.S)
# Keys that may hold photos anywhere inside a case or report
PHOTO_KEYS = {"photos", "record_photos", "check_photos", "receipt_photo", "image_base64", "images"}


class PhotoError(ValueError):
    """Bad upload. Message is user-facing Vietnamese."""


def check_data_url(value, mimes=IMAGE_MIMES) -> tuple[str, str]:
    m = _DATA_URL.match(value) if isinstance(value, str) else None
    if not m or m.group(1) not in mimes:
        kinds = "JPG, PNG, WEBP" + (", PDF" if "application/pdf" in mimes else "")
        raise PhotoError(f"Tệp không hợp lệ. Chỉ nhận {kinds}.")
    try:
        base64.b64decode(m.group(2), validate=True)
    except (binascii.Error, ValueError) as exc:
        raise PhotoError("Tệp bị lỗi, vui lòng chọn lại.") from exc
    return m.group(1), m.group(2)


def check_payload(payload: dict) -> None:
    """Every photo sent by a client must be a real image data URL."""
    for key in PHOTO_KEYS & set(payload):
        value = payload[key]
        for item in value if isinstance(value, list) else [value]:
            if item:
                check_data_url(item)


class PhotoStore:
    def __init__(self, db, secret: str):
        self.db = db
        self.secret = secret.encode()

    async def put(self, case_id: str, data_url: str, now, mimes=IMAGE_MIMES) -> str:
        mime, body = check_data_url(data_url, mimes)
        pid = uuid.uuid4().hex
        await self.db.case_photos.insert_one(
            {"id": pid, "case_id": case_id, "mime": mime, "body": base64.b64decode(body), "created_at": now})
        return REF + pid

    async def externalize(self, case_id: str, value, now, key: str = ""):
        """Copy of value with every photo data URL stored and replaced by its ref."""
        if isinstance(value, dict):
            return {k: await self.externalize(case_id, v, now, k.rsplit(".", 1)[-1]) for k, v in value.items()}
        if isinstance(value, list):
            return [await self.externalize(case_id, v, now, key) for v in value]
        if key in PHOTO_KEYS and isinstance(value, str) and value.startswith("data:"):
            return await self.put(case_id, value, now)
        return value

    def _sig(self, pid: str, exp: int) -> str:
        return hmac.new(self.secret, f"{pid}.{exp}".encode(), hashlib.sha256).hexdigest()[:32]

    def url(self, ref: str, base: str) -> str:
        pid = ref[len(REF):]
        exp = (int(time.time()) // HALF_DAY + 2) * HALF_DAY  # stable for 12h so browsers can cache
        return f"{base}/api/case-photos/{pid}?exp={exp}&sig={self._sig(pid, exp)}"

    def hydrate(self, value, base: str):
        if isinstance(value, dict):
            return {k: self.hydrate(v, base) for k, v in value.items()}
        if isinstance(value, list):
            return [self.hydrate(v, base) for v in value]
        if isinstance(value, str) and value.startswith(REF):
            return self.url(value, base)
        return value

    async def read(self, pid: str, exp: int, sig: str):
        """(mime, bytes), or None when the link is wrong or expired."""
        if exp < time.time() or not hmac.compare_digest(self._sig(pid, exp).encode(), sig.encode()):
            return None
        doc = await self.db.case_photos.find_one({"id": pid}, {"_id": 0, "mime": 1, "body": 1})
        if not doc:
            return None
        body = doc["body"]  # the first photos were saved as base64 text
        return doc["mime"], base64.b64decode(body) if isinstance(body, str) else bytes(body)
