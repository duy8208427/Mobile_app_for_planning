"""Drawn sample images ("ẢNH MẪU") used until real flight photos exist."""
from __future__ import annotations

import base64
from functools import lru_cache
from pathlib import Path

ASSETS = Path(__file__).parent / "assets"


@lru_cache
def _data_url(name: str) -> str:
    return "data:image/jpeg;base64," + base64.b64encode((ASSETS / name).read_bytes()).decode()


def aerial() -> str:
    return _data_url("sample-aerial.jpg")


def ground() -> str:
    return _data_url("sample-ground.jpg")
