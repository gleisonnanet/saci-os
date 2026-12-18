"""Gerenciador de serviços sob demanda para aplicativos do Tribo OS (/api/paje/app-services).

Permite que aplicativos como Tribo DB (DbGate), Tribo Mail (SnappyMail) e Tribo Podman
instalem suas dependências sob demanda (sem inflar a ISO), criem serviços rc.d com
autostart no boot do FreeBSD e iniciem imediatamente com feedback em tempo real.
"""
from __future__ import annotations

import json
import os
import shlex
import shutil
import socket
import subprocess
import threading
import time
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/api/paje/app-services", tags=["AppServices"])

APPS_DIR = Path("/usr/tribo/apps")
SERVICES_DIR = Path("/usr/tribo/services")
RC_DIR = Path("/usr/local/etc/rc.d")

CATALOG: dict[str, dict[str, Any]] = {
    "dbgate": {
        "id": "dbgate",
        "name": "Tribo DB (DbGate)",
        "description": "Servidor web local DbGate para PostgreSQL, MySQL, MariaDB, SQLite, MongoDB e Redis.",
        "port": 17966,
        "url": "http://127.0.0.1:17966",
        "packages": ["node22", "npm"],
        "rc_name": "tribo_dbgate",
        "check_path": "/usr/tribo/services/dbgate/node_modules/.bin/dbgate-serve",
        "setup_cmd": (
            "mkdir -p /usr/tribo/services/dbgate && "
            "cd /usr/tribo/services/dbgate && "
            "npm install --no-audit --no-fund dbgate-serve"
        ),
        "start_exec": "/usr/tribo/services/dbgate/node_modules/.bin/dbgate-serve --port 17966",
    },
    "snappymail": {
        "id": "snappymail",
        "name": "Tribo Mail (SnappyMail)",
        "description": "Servidor web PHP local para o cliente de e-mail IMAP/SMTP SnappyMail.",
        "port": 8086,
        "url": "http://127.0.0.1:8086",
        "packages": ["php83", "php83-curl", "php83-dom", "php83-mbstring", "php83-zlib", "php83-iconv", "php83-xml"],
        "rc_name": "tribo_snappymail",
        "check_path": "/usr/tribo/services/snappymail/index.php",
        "setup_cmd": (
            "mkdir -p /usr/tribo/services/snappymail && "
            "cd /usr/tribo/services/snappymail && "
            "if [ ! -f index.php ]; then "
            "fetch -o /tmp/snappymail.tar.gz https://snappymail.eu/repository/latest.tar.gz && "
            "tar -xzf /tmp/snappymail.tar.gz -C /usr/tribo/services/snappymail && "
            "rm -f /tmp/snappymail.tar.gz; fi"
        ),
        "start_exec": "/usr/local/bin/php -S 127.0.0.1:8086 -t /usr/tribo/services/snappymail",
    },
    "podman": {
        "id": "podman",
        "name": "Tribo Podman",
        "description": "Runtime de containers sem daemon (Podman + compatibilidade Linux no FreeBSD).",
        "port": 0,
        "url": "",
        "packages": ["podman-suite"],
        "rc_name": "linux",
        "check_bin": "podman",
        "setup_cmd": (
            "sysrc linux_enable=YES >/dev/null 2>&1 || true; "
            "service linux start >/dev/null 2>&1 || true; "
            "kldload fdescfs linprocfs linsysfs >/dev/null 2>&1 || true; "
            "mkdir -p /compat/linux/proc /compat/linux/sys /compat/linux/dev/shm; "
            "mount -t linprocfs linprocfs /compat/linux/proc 2>/dev/null || true; "
            "mount -t linsysfs linsysfs /compat/linux/sys 2>/dev/null || true; "
            "mount -t fdescfs fdescfs /dev/fd 2>/dev/null || true"
        ),
        "start_exec": "",
    },
}

_jobs: dict[str, dict[str, Any]] = {}
_lock = threading.Lock()


def _port_open(port: int) -> bool:
    if not port:
        return False
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=0.4):
            return True
    except OSError:
        return False


SEARCH_PATH = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"


def _discover_specs() -> dict[str, dict[str, Any]]:
    """Descobre dinamicamente serviços declarados pelos próprios apps em /usr/tribo/apps/*/servico.json."""
    specs: dict[str, dict[str, Any]] = dict(CATALOG)
    if APPS_DIR.is_dir():
        for entry in sorted(APPS_DIR.iterdir()):
            if not entry.is_dir() or entry.name.startswith("."):
                continue
            spec_data = None
            svc_file = entry / "servico.json"
            if svc_file.is_file():
                try:
                    spec_data = json.loads(svc_file.read_text(encoding="utf-8"))
                except Exception:
                    spec_data = None
            elif (entry / "tribo.json").is_file():
                try:
                    tj = json.loads((entry / "tribo.json").read_text(encoding="utf-8"))
                    if isinstance(tj.get("servico"), dict):
                        spec_data = tj["servico"]
                except Exception:
                    spec_data = None
            if isinstance(spec_data, dict):
                spec = {
                    "id": str(spec_data.get("id") or entry.name),
                    "app_id": entry.name,
                    "name": str(spec_data.get("name") or entry.name),
                    "description": str(spec_data.get("description") or ""),
                    "port": int(spec_data.get("port") or 0),
                    "url": str(spec_data.get("url") or ""),
                    "packages": [str(p) for p in (spec_data.get("packages") or []) if isinstance(p, str)],
                    "rc_name": str(spec_data.get("rc_name") or ""),
                    "check_bin": str(spec_data.get("check_bin") or ""),
                    "check_path": str(spec_data.get("check_path") or ""),
                    "setup_cmd": str(spec_data.get("setup_cmd") or ""),
                    "start_exec": str(spec_data.get("start_exec") or ""),
                }
                specs[entry.name] = spec
                if spec["id"]:
                    specs[spec["id"]] = spec
    return specs


def _get_spec(service_id: str) -> dict[str, Any] | None:
    return _discover_specs().get(service_id)


def _is_installed(spec: dict[str, Any]) -> bool:
    if spec.get("check_bin"):
        return bool(shutil.which(spec["check_bin"], path=SEARCH_PATH))
    if spec.get("check_path"):
        return Path(spec["check_path"]).exists()
    return False


def _is_running(spec: dict[str, Any]) -> bool:
    if not int(spec.get("port") or 0) and spec.get("check_bin"):
        return bool(shutil.which(spec["check_bin"], path=SEARCH_PATH))
    return _port_open(int(spec.get("port") or 0))


def _is_autostart(spec: dict[str, Any]) -> bool:
    rc_name = spec.get("rc_name")
    if not rc_name:
        return False
    try:
        out = subprocess.check_output(["sysrc", "-n", f"{rc_name}_enable"], text=True, stderr=subprocess.DEVNULL).strip()
        return out.upper() == "YES"
    except Exception:
        return False


def _write_rc_script(spec: dict[str, Any]) -> None:
    rc_name = spec.get("rc_name")
    start_exec = spec.get("start_exec")
    if not rc_name or not start_exec:
        return
    RC_DIR.mkdir(parents=True, exist_ok=True)
    rc_file = RC_DIR / rc_name
    pid_file = f"/var/run/{rc_name}.pid"
    log_file = f"/var/log/{rc_name}.log"
    script = f"""#!/bin/sh
# PROVIDE: {rc_name}
# REQUIRE: NETWORKING
# KEYWORD: shutdown

. /etc/rc.subr

name="{rc_name}"
rcvar="{rc_name}_enable"
pidfile="{pid_file}"
command="/usr/sbin/daemon"
command_args="-f -P ${{pidfile}} -o {log_file} {start_exec}"

load_rc_config $name
: ${{{rc_name}_enable:="NO"}}

run_rc_command "$1"
"""
    rc_file.write_text(script, encoding="utf-8")
    os.chmod(rc_file, 0o755)
    subprocess.run(["sysrc", f"{rc_name}_enable=YES"], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def _append_log(service_id: str, line: str) -> None:
    with _lock:
        job = _jobs.setdefault(service_id, {"state": "idle", "log": [], "error": ""})
        job["log"].append(line)
        if len(job["log"]) > 300:
            job["log"] = job["log"][-300:]


def _run_step(service_id: str, cmd: str, timeout: int = 300) -> int:
    _append_log(service_id, f"$ {cmd}")
    proc = subprocess.Popen(
        ["/bin/sh", "-c", cmd],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    assert proc.stdout is not None
    deadline = time.time() + timeout
    for line in proc.stdout:
        _append_log(service_id, line.rstrip())
        if time.time() > deadline:
            proc.kill()
            _append_log(service_id, "[timeout excedido]")
            return 124
    return proc.wait()


def _install_worker(service_id: str) -> None:
    spec = _get_spec(service_id)
    if not spec:
        return
    try:
        pkgs = spec.get("packages") or []
        missing = []
        for p in pkgs:
            r = subprocess.run(["pkg", "info", "-e", p], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if r.returncode != 0:
                missing.append(p)

        if missing:
            _append_log(service_id, f"Instalando dependências sob demanda: {', '.join(missing)}...")
            rc = _run_step(service_id, f"ASSUME_ALWAYS_YES=yes pkg install -y {' '.join(shlex.quote(p) for p in missing)}", timeout=420)
            if rc != 0:
                raise RuntimeError(f"Falha ao instalar pacotes ({', '.join(missing)}), código {rc}")
        else:
            _append_log(service_id, "Pacotes de sistema já instalados.")

        if spec.get("setup_cmd"):
            _append_log(service_id, f"Configurando {spec['name']}...")
            rc = _run_step(service_id, spec["setup_cmd"], timeout=360)
            if rc != 0:
                raise RuntimeError(f"Falha na configuração de {spec['name']} (código {rc})")

        if spec.get("start_exec"):
            _append_log(service_id, f"Registrando serviço autostart ({spec['rc_name']})...")
            _write_rc_script(spec)
            rc = _run_step(service_id, f"service {spec['rc_name']} restart || service {spec['rc_name']} start", timeout=45)
            if rc != 0:
                raise RuntimeError(f"Falha ao iniciar serviço {spec['rc_name']}")
            # Aguarda porta abrir
            port = int(spec.get("port") or 0)
            for _ in range(20):
                if _port_open(port):
                    break
                time.sleep(0.5)

        _append_log(service_id, f"Concluído! {spec['name']} está pronto e configurado para iniciar com o sistema.")
        with _lock:
            _jobs[service_id]["state"] = "done"
            _jobs[service_id]["error"] = ""
    except Exception as exc:
        _append_log(service_id, f"ERRO: {exc}")
        with _lock:
            _jobs[service_id]["state"] = "error"
            _jobs[service_id]["error"] = str(exc)


def _snapshot(service_id: str) -> dict[str, Any]:
    spec = _get_spec(service_id)
    if not spec:
        raise HTTPException(404, "Serviço não encontrado.")
    with _lock:
        job = _jobs.get(service_id, {"state": "idle", "log": [], "error": ""})
        state = job["state"]
        log = list(job["log"])
        error = job["error"]
    return {
        "id": spec["id"],
        "name": spec["name"],
        "description": spec["description"],
        "port": spec["port"],
        "url": spec["url"],
        "packages": spec["packages"],
        "installed": _is_installed(spec),
        "running": _is_running(spec),
        "autostart": _is_autostart(spec),
        "state": state,
        "busy": state == "running",
        "error": error,
        "log": log[-80:],
    }


class InstallReq(BaseModel):
    password: str = ""


@router.get("")
def list_services() -> dict[str, Any]:
    seen = set()
    out = []
    for sid, spec in _discover_specs().items():
        canon = spec.get("app_id") or spec["id"]
        if canon in seen:
            continue
        seen.add(canon)
        out.append(_snapshot(sid))
    return {"services": out}


@router.get("/{service_id}")
def get_service(service_id: str) -> dict[str, Any]:
    if not _get_spec(service_id):
        raise HTTPException(404, "Serviço não encontrado.")
    return _snapshot(service_id)


@router.post("/{service_id}/install")
def install_service(service_id: str, body: InstallReq | None = None) -> dict[str, Any]:
    spec = _get_spec(service_id)
    if not spec:
        raise HTTPException(404, "Serviço não encontrado.")
    pw = (body.password if body else "").strip()
    if not pw:
        raise HTTPException(403, "Informe a senha de administrador (sudo) para instalar pacotes do sistema.")
    account_file = Path("/etc/saci-session-user")
    if account_file.is_file():
        account = account_file.read_text(encoding="utf-8").strip()
        try:
            from partition_admin import verify_password
            if not verify_password(account, pw):
                raise HTTPException(403, "Senha de administrador incorreta.")
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(500, f"Erro ao verificar credenciais: {exc}")
    with _lock:
        cur = _jobs.get(service_id)
        if cur and cur.get("state") == "running":
            return _snapshot(service_id)
        _jobs[service_id] = {"state": "running", "log": [f"Iniciando instalação sob demanda de {spec['name']}..."], "error": ""}
    threading.Thread(target=_install_worker, args=(service_id,), daemon=True).start()
    return _snapshot(service_id)


@router.post("/{service_id}/start")
def start_service(service_id: str) -> dict[str, Any]:
    spec = _get_spec(service_id)
    if not spec:
        raise HTTPException(404, "Serviço não encontrado.")
    if not _is_installed(spec):
        raise HTTPException(409, "Serviço ainda não instalado. Clique em Instalar dependências primeiro.")
    if spec.get("start_exec"):
        _write_rc_script(spec)
        subprocess.run(["service", spec["rc_name"], "start"], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(16):
            if _port_open(int(spec.get("port") or 0)):
                break
            time.sleep(0.4)
    return _snapshot(service_id)


@router.post("/{service_id}/stop")
def stop_service(service_id: str) -> dict[str, Any]:
    spec = _get_spec(service_id)
    if not spec:
        raise HTTPException(404, "Serviço não encontrado.")
    if spec.get("start_exec") and (RC_DIR / spec["rc_name"]).is_file():
        subprocess.run(["service", spec["rc_name"], "stop"], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return _snapshot(service_id)
