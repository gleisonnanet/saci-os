"""Rota nativa Podman (/api/system/podman) para o Tribo Podman (alternativa daemonless ao Docker Desktop)."""
import json
import shutil
import subprocess
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/api/system/podman", tags=["Podman"])


SEARCH_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"


def _find_podman() -> str | None:
    return shutil.which("podman", path=SEARCH_PATH)


def _podman(*args: str, timeout: int = 30) -> str:
    exe = _find_podman()
    if not exe:
        raise HTTPException(503, "Podman não instalado no sistema (instale com: sudo pkg install -y podman-suite).")
    proc = subprocess.run([exe, *args], capture_output=True, text=True, timeout=timeout)
    if proc.returncode != 0:
        raise HTTPException(500, (proc.stderr or proc.stdout or "Erro ao executar podman").strip()[:500])
    return proc.stdout


@router.get("/status")
def podman_status():
    exe = _find_podman()
    if not exe:
        return {"installed": False, "version": None}
    try:
        ver = subprocess.check_output([exe, "--version"], text=True, timeout=5).strip()
        return {"installed": True, "version": ver}
    except Exception as exc:
        return {"installed": False, "error": str(exc)}


@router.get("/containers")
def list_containers():
    raw = _podman("ps", "-a", "--format", "json")
    return json.loads(raw) if raw.strip() else []


@router.get("/images")
def list_images():
    raw = _podman("images", "--format", "json")
    return json.loads(raw) if raw.strip() else []


@router.get("/pods")
def list_pods():
    raw = _podman("pod", "ps", "--format", "json")
    return json.loads(raw) if raw.strip() else []


@router.get("/volumes")
def list_volumes():
    raw = _podman("volume", "ls", "--format", "json")
    return json.loads(raw) if raw.strip() else []


@router.get("/containers/{cid}/logs")
def container_logs(cid: str, tail: int = 200):
    if not cid.replace("-", "").replace("_", "").isalnum():
        raise HTTPException(400, "ID inválido.")
    return {"logs": _podman("logs", "--tail", str(min(max(tail, 10), 2000)), cid)}


class ActionReq(BaseModel):
    action: str
    target: str


@router.post("/action")
def podman_action(req: ActionReq):
    allowed = {"start", "stop", "restart", "rm", "pull", "rmi"}
    if req.action not in allowed:
        raise HTTPException(400, "Ação não permitida.")
    if not req.target or any(c in req.target for c in ";|&$`\n\r"):
        raise HTTPException(400, "Alvo inválido.")
    args = [req.action, "-f", req.target] if req.action == "rm" else [req.action, req.target]
    out = _podman(*args, timeout=180 if req.action == "pull" else 30)
    return {"ok": True, "output": out.strip()}
