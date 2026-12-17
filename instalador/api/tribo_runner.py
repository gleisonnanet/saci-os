"""Instalador e gerenciador de aplicativos Git / Node / Web em /usr/tribo/apps.

Permite clonar qualquer repositório Git (Node.js, Vite, Express, Python, estático)
diretamente em /usr/tribo/apps/<slug>/repo (mantendo /home 100% limpa), instalar
dependências (npm/yarn/pnpm), escolher o script inicializador e a porta local
(127.0.0.1:<porta>), gerar start.sh e abrir a interface em uma janela do Tribo.
"""
import json
import os
import re
import shutil
import signal
import socket
import subprocess
import time
from pathlib import Path
from threading import Lock

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from store import check_local
from tribo_config import APPS_DIR, LOGS_DIR

router = APIRouter(prefix="/api/git-apps", tags=["Apps Git/Node"])

SLUG_RE = re.compile(r"^[a-z][a-z0-9-]{1,47}$")
GIT_URL_RE = re.compile(r"^https?://[A-Za-z0-9._:/@-]+$")
BRANCH_RE = re.compile(r"^[A-Za-z0-9._/-]{1,80}$")
PORT_MIN, PORT_MAX = 18200, 18999

_lock = Lock()
_procs: dict[str, subprocess.Popen] = {}


class CloneRequest(BaseModel):
    url: str = Field(..., min_length=10, max_length=300)
    slug: str = Field(..., min_length=2, max_length=48)
    branch: str = ""
    nome: str = ""


class InstallRequest(BaseModel):
    manager: str = "npm"  # npm | yarn | pnpm | none
    build_script: str = ""


class ConfigureRequest(BaseModel):
    nome: str = ""
    descricao: str = ""
    script: str = "start"
    custom_command: str = ""
    port: int = Field(18200, ge=1024, le=65535)
    start_sh: str = ""


def _validate_slug(slug: str) -> str:
    if not SLUG_RE.fullmatch(slug):
        raise HTTPException(422, "Nome de pasta inválido. Use apenas letras minúsculas, números e hífen.")
    return slug


def _port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.25)
        return s.connect_ex(("127.0.0.1", port)) == 0


def _pick_free_port(preferred: int | None = None) -> int:
    used = set()
    if APPS_DIR.is_dir():
        for app_json in APPS_DIR.glob("*/app.json"):
            try:
                p = json.loads(app_json.read_text()).get("port")
                if isinstance(p, int):
                    used.add(p)
            except (OSError, ValueError):
                pass
    if preferred and PORT_MIN <= preferred <= PORT_MAX and preferred not in used and not _port_open(preferred):
        return preferred
    for port in range(PORT_MIN, PORT_MAX + 1):
        if port not in used and not _port_open(port):
            return port
    raise HTTPException(503, "Nenhuma porta local livre na faixa 18200-18999.")


def _read_package_json(repo_dir: Path) -> dict:
    pkg = repo_dir / "package.json"
    if not pkg.is_file():
        return {}
    try:
        return json.loads(pkg.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _detect_manager(repo_dir: Path) -> str:
    if (repo_dir / "pnpm-lock.yaml").is_file():
        return "pnpm"
    if (repo_dir / "yarn.lock").is_file():
        return "yarn"
    if (repo_dir / "package.json").is_file():
        return "npm"
    return "none"


def _is_running(slug: str, port: int | None) -> bool:
    proc = _procs.get(slug)
    if proc is not None and proc.poll() is None:
        return True
    return bool(port and _port_open(port))


def _write_window_wrapper(app_dir: Path, nome: str, slug: str, port: int):
    """Gera frontend/index.html que inicia o serviço local e abre na janela do Tribo."""
    front = app_dir / "frontend"
    front.mkdir(parents=True, exist_ok=True)
    html = f"""<!doctype html>
<html lang="pt-BR" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{nome}</title>
<style>
  html,body,iframe{{margin:0;width:100%;height:100%;border:0;background:#11141b;color:#e6eaf2;font:14px system-ui}}
  .boot{{display:grid;place-items:center;height:100%;text-align:center;gap:10px;padding:24px}}
  button{{background:#2d6cdf;color:#fff;border:0;border-radius:8px;padding:8px 14px;cursor:pointer;font:inherit}}
</style>
</head>
<body>
<div class="boot" id="boot">
  <div><strong>{nome}</strong><p id="status">Iniciando servidor local na porta {port}…</p><button id="retry" hidden>Tentar novamente</button></div>
</div>
<iframe id="view" hidden></iframe>
<script>
const slug = {json.dumps(slug)};
const target = 'http://127.0.0.1:{port}/';
const statusEl = document.getElementById('status');
const retryBtn = document.getElementById('retry');
const bootEl = document.getElementById('boot');
const frame = document.getElementById('view');

async function openApp() {{
  retryBtn.hidden = true;
  statusEl.textContent = 'Iniciando serviço local…';
  try {{
    const api = location.protocol === 'https:' ? 'https://' + location.hostname + ':8445' : 'http://127.0.0.1:8000';
    const res = await fetch(api + '/api/git-apps/' + encodeURIComponent(slug) + '/start', {{ method: 'POST', credentials: 'include' }});
    if (!res.ok) throw Error((await res.json()).detail || 'Falha ao iniciar o serviço.');
    frame.src = target;
    frame.hidden = false;
    bootEl.hidden = true;
  }} catch (err) {{
    statusEl.textContent = err.message;
    retryBtn.hidden = false;
  }}
}}
retryBtn.onclick = openApp;
openApp();
</script>
</body>
</html>
"""
    (front / "index.html").write_text(html, encoding="utf-8")
    # Mantém index.html na raiz como atalho para compatibilidade com a camada legada.
    root_index = app_dir / "index.html"
    if not root_index.exists():
        root_index.symlink_to("frontend/index.html")


@router.get("")
def list_git_apps(request: Request):
    check_local(request)
    apps = []
    if APPS_DIR.is_dir():
        for entry in sorted(APPS_DIR.iterdir(), key=lambda p: p.name):
            app_json = entry / "app.json"
            if not app_json.is_file():
                continue
            try:
                meta = json.loads(app_json.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                continue
            if meta.get("runtime") not in ("node", "git-web", "custom"):
                continue
            repo_dir = entry / "repo"
            pkg = _read_package_json(repo_dir)
            port = meta.get("port")
            apps.append({
                "slug": entry.name,
                "nome": meta.get("nome", entry.name),
                "descricao": meta.get("descricao", ""),
                "repo_url": meta.get("repo_url", ""),
                "runtime": meta.get("runtime"),
                "manager": meta.get("manager", _detect_manager(repo_dir)),
                "script": meta.get("script", "start"),
                "port": port,
                "url": f"http://127.0.0.1:{port}/" if port else None,
                "rodando": _is_running(entry.name, port),
                "scripts": pkg.get("scripts", {}),
                "start_sh": (entry / "start.sh").read_text(encoding="utf-8") if (entry / "start.sh").is_file() else "",
            })
    return {"apps_dir": str(APPS_DIR), "apps": apps}


@router.post("/clone")
def clone_repo(body: CloneRequest, request: Request):
    check_local(request)
    slug = _validate_slug(body.slug)
    if not GIT_URL_RE.fullmatch(body.url) or ".." in body.url:
        raise HTTPException(422, "URL Git inválida. Use https://...")
    if body.branch and not BRANCH_RE.fullmatch(body.branch):
        raise HTTPException(422, "Nome de branch inválido.")
    git_bin = shutil.which("git")
    if not git_bin:
        raise HTTPException(503, "O comando git não está instalado no sistema.")

    app_dir = APPS_DIR / slug
    repo_dir = app_dir / "repo"
    if app_dir.exists():
        raise HTTPException(409, f"Já existe um aplicativo em {app_dir}.")

    APPS_DIR.mkdir(parents=True, exist_ok=True)
    app_dir.mkdir(mode=0o755)
    cmd = [git_bin, "clone", "--depth=1"]
    if body.branch:
        cmd.extend(["--branch", body.branch])
    cmd.extend([body.url, str(repo_dir)])

    res = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    if res.returncode != 0:
        shutil.rmtree(app_dir, ignore_errors=True)
        raise HTTPException(502, f"Falha ao clonar repositório: {(res.stderr or res.stdout)[-400:]}")

    pkg = _read_package_json(repo_dir)
    manager = _detect_manager(repo_dir)
    port = _pick_free_port()
    nome = body.nome.strip() or pkg.get("name") or slug
    meta = {
        "schema": 2,
        "slug": slug,
        "nome": nome,
        "descricao": pkg.get("description", "Aplicativo web instalado via Git."),
        "runtime": "node" if pkg else "git-web",
        "repo_url": body.url,
        "branch": body.branch,
        "manager": manager,
        "script": "start" if "start" in pkg.get("scripts", {}) else next(iter(pkg.get("scripts", {})), ""),
        "port": port,
    }
    (app_dir / "app.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {
        "ok": True,
        "slug": slug,
        "path": str(repo_dir),
        "manager": manager,
        "port": port,
        "scripts": pkg.get("scripts", {}),
        "dependencies": list((pkg.get("dependencies") or {}).keys()),
        "devDependencies": list((pkg.get("devDependencies") or {}).keys()),
        "meta": meta,
    }


@router.post("/{slug}/install")
def install_deps(slug: str, body: InstallRequest, request: Request):
    check_local(request)
    slug = _validate_slug(slug)
    app_dir = APPS_DIR / slug
    repo_dir = app_dir / "repo"
    if not repo_dir.is_dir():
        raise HTTPException(404, "Repositório do aplicativo não encontrado.")

    env = {**os.environ, "PATH": "/usr/local/bin:/usr/bin:/bin", "CI": "true"}
    logs = []
    if body.manager in ("npm", "yarn", "pnpm"):
        mgr = shutil.which(body.manager, path=env["PATH"])
        if not mgr:
            raise HTTPException(503, f"Gerenciador {body.manager} indisponível no sistema.")
        res = subprocess.run([mgr, "install"], cwd=repo_dir, env=env, capture_output=True, text=True, timeout=600)
        logs.append(res.stdout + "\n" + res.stderr)
        if res.returncode != 0:
            raise HTTPException(500, f"Erro em {body.manager} install:\n{logs[-1][-1200:]}")
        if body.build_script:
            if not re.fullmatch(r"[A-Za-z0-9:_-]{1,64}", body.build_script):
                raise HTTPException(422, "Script de build inválido.")
            bres = subprocess.run([mgr, "run", body.build_script], cwd=repo_dir, env=env, capture_output=True, text=True, timeout=600)
            logs.append(bres.stdout + "\n" + bres.stderr)
            if bres.returncode != 0:
                raise HTTPException(500, f"Erro em {body.manager} run {body.build_script}:\n{logs[-1][-1200:]}")

    meta = json.loads((app_dir / "app.json").read_text(encoding="utf-8"))
    meta["manager"] = body.manager
    (app_dir / "app.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"ok": True, "log": "\n".join(logs)[-4000:]}


@router.post("/{slug}/configure")
def configure_app(slug: str, body: ConfigureRequest, request: Request):
    check_local(request)
    slug = _validate_slug(slug)
    app_dir = APPS_DIR / slug
    repo_dir = app_dir / "repo"
    if not repo_dir.is_dir():
        raise HTTPException(404, "Aplicativo não encontrado.")

    meta = json.loads((app_dir / "app.json").read_text(encoding="utf-8"))
    nome = body.nome.strip() or meta.get("nome") or slug
    manager = meta.get("manager", "npm")
    if body.start_sh.strip():
        script_body = body.start_sh.strip() + "\n"
    else:
        if body.custom_command.strip():
            run_cmd = body.custom_command.strip()
        else:
            if not re.fullmatch(r"[A-Za-z0-9:_-]{1,64}", body.script):
                raise HTTPException(422, "Nome de script inválido.")
            run_cmd = f"{manager} run {body.script}"
        script_body = (
            "#!/bin/sh\n"
            "set -eu\n"
            f'cd "{repo_dir}"\n'
            f"export PORT={body.port}\n"
            "export HOST=127.0.0.1\n"
            "export PATH=/usr/local/bin:/usr/bin:/bin\n"
            f"exec {run_cmd}\n"
        )

    start_file = app_dir / "start.sh"
    start_file.write_text(script_body, encoding="utf-8")
    start_file.chmod(0o755)

    meta.update({
        "nome": nome,
        "descricao": body.descricao.strip() or meta.get("descricao", ""),
        "script": body.script,
        "port": body.port,
    })
    (app_dir / "app.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    _write_window_wrapper(app_dir, nome, slug, body.port)
    return {"ok": True, "meta": meta, "start_sh": script_body, "frontend_url": f"/apps/{slug}/"}


@router.post("/{slug}/start")
def start_app(slug: str, request: Request):
    check_local(request)
    slug = _validate_slug(slug)
    app_dir = APPS_DIR / slug
    start_file = app_dir / "start.sh"
    if not start_file.is_file():
        raise HTTPException(404, "Script start.sh não configurado para este aplicativo.")
    meta = json.loads((app_dir / "app.json").read_text(encoding="utf-8"))
    port = int(meta.get("port") or 0)

    with _lock:
        if _is_running(slug, port):
            return {"ok": True, "url": f"http://127.0.0.1:{port}/", "already_running": True}
        LOGS_DIR.mkdir(parents=True, exist_ok=True)
        log_file = LOGS_DIR / f"{slug}.log"
        out = log_file.open("ab")
        proc = subprocess.Popen(
            ["/bin/sh", str(start_file)],
            cwd=app_dir / "repo",
            stdout=out,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        out.close()
        _procs[slug] = proc

    deadline = time.monotonic() + 15.0
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            tail = log_file.read_text(errors="replace")[-600:] if log_file.is_file() else ""
            raise HTTPException(500, f"O aplicativo encerrou ao iniciar (código {proc.returncode}).\n{tail}")
        if port and _port_open(port):
            return {"ok": True, "url": f"http://127.0.0.1:{port}/", "pid": proc.pid}
        time.sleep(0.3)

    return {"ok": True, "url": f"http://127.0.0.1:{port}/", "pid": proc.pid, "aguardando_porta": True}


@router.post("/{slug}/stop")
def stop_app(slug: str, request: Request):
    check_local(request)
    slug = _validate_slug(slug)
    with _lock:
        proc = _procs.pop(slug, None)
        if proc is not None and proc.poll() is None:
            try:
                os.killpg(proc.pid, signal.SIGTERM)
                proc.wait(timeout=5)
            except (OSError, subprocess.TimeoutExpired):
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except OSError:
                    pass
    return {"ok": True}


@router.get("/{slug}/logs")
def read_logs(slug: str, request: Request):
    check_local(request)
    slug = _validate_slug(slug)
    log_file = LOGS_DIR / f"{slug}.log"
    if not log_file.is_file():
        return {"log": ""}
    lines = log_file.read_text(errors="replace").splitlines()[-200:]
    return {"log": "\n".join(lines)}


@router.delete("/{slug}")
def delete_app(slug: str, request: Request):
    check_local(request)
    slug = _validate_slug(slug)
    stop_app(slug, request)
    app_dir = APPS_DIR / slug
    if not (app_dir / "app.json").is_file():
        raise HTTPException(404, "Aplicativo Git/Node não encontrado.")
    shutil.rmtree(app_dir)
    return {"ok": True}
