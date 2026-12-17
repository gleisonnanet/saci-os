"""Single active kiosk session, bound to the account selected by the greeter."""
import base64
import hmac
import json
from pathlib import Path
import secrets
import threading
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, SecretStr
from partition_admin import verify_password

router = APIRouter(prefix="/api/session")
active = Path("/var/run/tribo-session-active")
grant = Path("/var/run/tribo-session-grant")
account_file = Path("/etc/saci-session-user")
gate = Path("/var/run/tribo-session-generation")
token_file = Path("/var/run/tribo-session-token")
cookie = "tribo_auth"
mutex = threading.Lock()
secret = secrets.token_bytes(32)
current = None
retry_at = 0

try:
    if active.exists() and gate.exists() and token_file.is_file():
        saved = token_file.read_text().strip()
        if saved and saved.isascii():
            current = saved
except OSError:
    current = None


def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def authorized(request):
    supplied = request.cookies.get(cookie, "")
    return bool(current and supplied.isascii() and hmac.compare_digest(current, supplied)
                and active.exists() and gate.exists())


def issue(response):
    global current
    sid = secrets.token_hex(24)
    claims = {"sub": account_file.read_text().strip(), "iat": int(time.time()), "jti": sid}
    payload = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." + b64(json.dumps(claims).encode())
    current = payload + "." + b64(hmac.digest(secret, payload.encode(), "sha256"))
    gate.write_text(sid)
    gate.chmod(0o644)
    token_file.write_text(current)
    token_file.chmod(0o600)
    response.set_cookie(cookie,current,httponly=True,samesite="strict",path="/api")
    response.headers["Cache-Control"]="no-store"
    return {"authenticated": True}


def local(request):
    if (request.client.host != "127.0.0.1" or request.headers.get("origin") != "http://127.0.0.1:8000"
            or not active.exists()):
        raise HTTPException(403)


class Credential(BaseModel):
    credential: SecretStr


@router.post("/start")
def start(value: Credential, request: Request, response: Response):
    local(request)
    with mutex:
        if not grant.exists() or not hmac.compare_digest(grant.read_bytes().strip(),value.credential.get_secret_value().encode()):
            raise HTTPException(403)
        grant.unlink()
        return issue(response)


@router.post("/lock")
def lock(request: Request, response: Response):
    global current
    local(request)
    with mutex:
        if not authorized(request):
            raise HTTPException(401)
        gate.unlink(missing_ok=True)
        token_file.unlink(missing_ok=True)
        current = None
        response.delete_cookie(cookie,path="/api")
        return {"locked":True}


@router.post("/unlock")
def unlock(value: Credential, request: Request, response: Response):
    global retry_at
    local(request)
    with mutex:
        if time.monotonic() < retry_at:
            raise HTTPException(429)
        retry_at = time.monotonic()+2
        if not verify_password(account_file.read_text().strip(), value.credential.get_secret_value()):
            raise HTTPException(403)
        grant.unlink(missing_ok=True)
        return issue(response)
