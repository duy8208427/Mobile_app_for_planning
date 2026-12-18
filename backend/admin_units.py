"""Provinces and communes (xã/phường) as of 1/7/2025, and how older codes map to them.

The cadastral parcels still carry pre-merger commune codes. Cases, officers and
settings only use the new codes: always pass a parcel's code through `current()`.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Iterable, Optional

_DATA = json.loads((Path(__file__).parent / "assets" / "admin_units.json").read_text(encoding="utf-8"))

PROVINCES = [{"code": p["code"], "name": p["name"]} for p in _DATA["provinces"]]
WARDS = {code: {"code": code, "name": name, "province_code": p["code"], "province": p["name"]}
         for p in _DATA["provinces"] for code, name in p["wards"]}
_LEGACY: dict[str, str] = _DATA["legacy"]


def current(code) -> Optional[str]:
    """New commune code for a parcel's code. Unknown codes are kept, so nothing is lost."""
    if code in (None, ""):
        return None
    return _LEGACY.get(str(code), str(code))


def parcel_codes(codes: Iterable[str]) -> list[str]:
    """Every code parcels may carry for these communes (the reverse of `current`)."""
    wanted = set(codes)
    return sorted({old for old, new in _LEGACY.items() if new in wanted}
                  | {c for c in wanted if current(c) == c})


def name(code: str) -> str:
    ward = WARDS.get(code)
    return ward["name"] if ward else f"Mã {code} (chưa rõ xã/phường mới)"


def wards_of(province_code: str) -> list[dict]:
    return [w for w in WARDS.values() if w["province_code"] == province_code]
