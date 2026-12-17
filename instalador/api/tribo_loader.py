"""Carregador dinâmico de aplicativos (/usr/tribo/apps) com isolamento de falhas e hot reload.

Suporta dois layouts de pasta dentro de APPS_DIR (/usr/tribo/apps/<slug>):
1. Layout novo unificado:
   - app.json
   - frontend/index.html (+ css/, js/, assets/) -> servido dinamicamente em /apps/<slug>/
   - backend/router.py (exporta `router = APIRouter()`) -> /api/apps/<slug>/
2. Layout legado da Loja:
   - tribo.json / .origem-git.json
   - index.html na raiz -> servido dinamicamente em /apps/<slug>/ e /app/<slug>/
   - paje.json + servidor/*.py -> worker IPC em domain_modules.py
"""
import importlib
import importlib.util
import json
import logging
import mimetypes
import re
import sys
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse

from tribo_config import APPS_DIR, ROUTES_DIR

SLUG_RE = re.compile(r"^[a-z][a-z0-9_-]{0,63}$")
NO_CACHE_EXTS = {".html", ".js", ".mjs", ".css", ".json", ".svg"}

router = APIRouter(prefix="/api/system/apps", tags=["AppLoader"])


def _safe_slug(slug: str) -> bool:
    return bool(SLUG_RE.fullmatch(slug)) and not slug.startswith(".")


def _read_json(path: Path) -> dict | None:
    try:
        if path.is_file():
            return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return None


def resolve_frontend_dir(app_dir: Path) -> Path | None:
    """Retorna a pasta de frontend do app (frontend/ no layout novo ou raiz no legado)."""
    modern = app_dir / "frontend"
    if (modern / "index.html").is_file():
        return modern
    if (app_dir / "index.html").is_file():
        return app_dir
    return None


def resolve_backend_entry(app_dir: Path) -> tuple[str, Path] | None:
    """Identifica se o app possui backend Python (backend/router.py ou paje.json)."""
    modern_router = app_dir / "backend" / "router.py"
    if modern_router.is_file():
        return ("backend.router:router", modern_router)
    paje = _read_json(app_dir / "paje.json")
    if paje and isinstance(paje.get("modulo"), str):
        return (paje["modulo"], app_dir / "paje.json")
    return None


def discover_apps(root: Path | None = None) -> list[dict]:
    """Escaneia dinamicamente APPS_DIR sem precisar reiniciar o servidor."""
    base = root or APPS_DIR
    if not base.is_dir():
        return []
    items = []
    for entry in sorted(base.iterdir(), key=lambda p: p.name):
        if entry.name.startswith(".") or not entry.is_dir() or not _safe_slug(entry.name):
            continue
        try:
            real_dir = entry.resolve(strict=True)
            manifest = (
                _read_json(real_dir / "app.json")
                or _read_json(real_dir / "tribo.json")
                or _read_json(real_dir / ".origem-git.json")
                or {}
            )
            front = resolve_frontend_dir(real_dir)
            back = resolve_backend_entry(real_dir)
            runtime = manifest.get("runtime", "web")
            if not front and not back and runtime == "web":
                continue
            items.append({
                "slug": entry.name,
                "nome": manifest.get("nome", entry.name),
                "versao": manifest.get("versao", "dev"),
                "categoria": manifest.get("categoria", "Aplicativos"),
                "descricao": manifest.get("descricao", ""),
                "runtime": runtime,
                "sistema": bool(manifest.get("sistema") or manifest.get("tipo") == "sistema"),
                "frontend_url": f"/apps/{entry.name}/" if front else None,
                "backend_entry": back[0] if back else None,
                "port": manifest.get("port"),
                "layout": "tribo-v2" if (real_dir / "frontend").is_dir() else "legado",
                "estado": "ok",
                "erro": None,
            })
        except Exception as exc:
            logging.warning("AppLoader: app %s isolado por erro: %s", entry.name, exc)
            items.append({
                "slug": entry.name,
                "nome": entry.name,
                "estado": "erro",
                "erro": str(exc)[:300],
            })
    return items


@router.get("/status")
def apps_status():
    """Retorna todos os apps descobertos em APPS_DIR e o estado de cada um."""
    return {"root": str(APPS_DIR), "apps": discover_apps()}


def serve_dynamic_frontend(slug: str, asset: str = "index.html", root: Path | None = None) -> FileResponse:
    """Serve arquivos do frontend de qualquer app dinamicamente (sem StaticFiles fixo)."""
    if not _safe_slug(slug):
        raise HTTPException(404)
    base = root or APPS_DIR
    app_dir = base / slug
    if not app_dir.is_dir():
        raise HTTPException(404, "Aplicativo não encontrado.")
    try:
        real_app = app_dir.resolve(strict=True)
        front_dir = resolve_frontend_dir(real_app)
        if front_dir is None:
            raise HTTPException(404, "Frontend indisponível.")
        rel = (asset or "index.html").lstrip("/")
        if not rel or rel.endswith("/"):
            rel += "index.html"
        target = (front_dir / rel).resolve(strict=True)
        if not target.is_relative_to(front_dir.resolve(strict=True)) or not target.is_file():
            raise HTTPException(404)
        # Bloqueia arquivos ocultos (.origem-git.json, .env, etc.)
        if any(part.startswith(".") for part in target.relative_to(front_dir.resolve()).parts):
            raise HTTPException(404)
    except HTTPException:
        raise
    except OSError:
        raise HTTPException(404)

    headers = {"Cache-Control": "no-cache"} if target.suffix.lower() in NO_CACHE_EXTS else None
    media_type, _ = mimetypes.guess_type(str(target))
    return FileResponse(target, media_type=media_type, headers=headers)


def attach_dynamic_frontend(app):
    """Registra a rota dinâmica /apps/{slug}/{asset:path} no servidor estático/principal."""
    @app.get("/apps/{slug}", include_in_schema=False)
    def dynamic_app_root(slug: str):
        return serve_dynamic_frontend(slug, "index.html")

    @app.get("/apps/{slug}/{asset:path}", include_in_schema=False)
    def dynamic_app_asset(slug: str, asset: str):
        return serve_dynamic_frontend(slug, asset)


def autoload_core_routes(app, routes_dir: Path | None = None) -> list[dict]:
    """Carrega automaticamente routers de core/routes/*.py com isolamento de falhas."""
    directory = routes_dir or ROUTES_DIR
    report = []
    if not directory.is_dir():
        return report
    for py_file in sorted(directory.glob("*.py")):
        if py_file.name.startswith("_"):
            continue
        mod_name = f"tribo_route_{py_file.stem}"
        try:
            spec = importlib.util.spec_from_file_location(mod_name, py_file)
            if spec is None or spec.loader is None:
                continue
            mod = importlib.util.module_from_spec(spec)
            sys.modules[mod_name] = mod
            spec.loader.exec_module(mod)
            mod_router = getattr(mod, "router", None)
            if mod_router is not None:
                app.include_router(mod_router)
                report.append({"arquivo": py_file.name, "estado": "ok"})
        except Exception as exc:
            logging.exception("Falha ao carregar rota do núcleo %s (ignorada)", py_file.name)
            report.append({"arquivo": py_file.name, "estado": "erro", "erro": str(exc)[:300]})
    return report
