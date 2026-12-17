"""Local notification of the first rendered kiosk frame; presentation only."""
import os
from pathlib import Path
from fastapi import APIRouter, HTTPException, Request
router = APIRouter()

@router.post("/api/boot/ready", include_in_schema=False)
def ready(request: Request):
    directory = os.environ.get("TRIBO_BOOT_DIR")
    if not directory:
        return {"active": False}
    if (request.client is None or request.client.host not in {"127.0.0.1", "::1"}
            or request.headers.get("origin") != "http://127.0.0.1:8000"
            or request.headers.get("sec-fetch-site") != "same-origin"
            or request.headers.get("x-tribo-boot") != "ready"):
        raise HTTPException(403, "Local boot notification required")
    Path(directory, "ready").touch(mode=0o600)
    return {"active": True}
