"""Galeria de papéis de parede do usuário (/api/paje/wallpapers) com busca, paginação e upload."""
from __future__ import annotations

import json
import math
import pwd
import re
import time
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse

router = APIRouter(prefix="/api/paje/wallpapers")

ALLOWED_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".svg", ".avif"}
SAFE_NAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")

BUILTIN_WALLPAPERS = [
    {"id": "saci", "label": "Tribo OS", "url": "/desktop/wallpaper.png", "custom": False},
    {"id": "tribal", "label": "Tribal escuro", "url": "/paje-branding/output/wallpapers/master/paje_dark_tribal.png", "custom": False},
    {"id": "floresta", "label": "Cyber floresta", "url": "/paje-branding/output/wallpapers/master/cyber_forest.png", "custom": False},
    {"id": "matriz", "label": "Matriz amazônica", "url": "/paje-branding/output/wallpapers/master/amazon_matrix.png", "custom": False},
    {"id": "constelacao", "label": "Constelação", "url": "/paje-branding/output/wallpapers/master/shamanic_constellation.png", "custom": False},
    {"id": "padrao", "label": "Padrão", "url": "/paje-branding/output/wallpapers/master/paje_default.png", "custom": False},
]


def _user_wallpapers_dir() -> Path:
    account_file = Path("/etc/saci-session-user")
    if account_file.is_file():
        try:
            user = account_file.read_text().strip()
            home = Path(pwd.getpwnam(user).pw_dir)
            d = home / ".local/share/paje/wallpapers"
            d.mkdir(parents=True, exist_ok=True)
            return d
        except Exception:
            pass
    d = Path.home() / ".local/share/paje/wallpapers"
    d.mkdir(parents=True, exist_ok=True)
    return d


@router.get("")
def list_wallpapers(q: str = "", page: int = 1, per_page: int = 12):
    per_page = max(4, min(48, int(per_page or 12)))
    page = max(1, int(page or 1))
    query = (q or "").strip().lower()

    items = list(BUILTIN_WALLPAPERS)
    wdir = _user_wallpapers_dir()
    if wdir.is_dir():
        for child in sorted(wdir.iterdir(), key=lambda p: p.stat().st_mtime if p.is_file() else 0, reverse=True):
            if not child.is_file() or child.suffix.lower() not in ALLOWED_EXTS:
                continue
            label = re.sub(r"^\d+_", "", child.stem).replace("_", " ").replace("-", " ").strip() or child.stem
            items.append({
                "id": f"custom:{child.name}",
                "label": label,
                "url": f"/api/paje/wallpapers/file/{child.name}",
                "filename": child.name,
                "custom": True,
            })

    if query:
        items = [it for it in items if query in it["label"].lower() or query in it["id"].lower()]

    total = len(items)
    pages = max(1, math.ceil(total / per_page))
    page = min(page, pages)
    start = (page - 1) * per_page
    return {
        "items": items[start : start + per_page],
        "total": total,
        "page": page,
        "pages": pages,
        "per_page": per_page,
    }


@router.post("")
async def upload_wallpaper(file: UploadFile = File(...)):
    orig = Path(file.filename or "wallpaper.png").name
    ext = Path(orig).suffix.lower()
    if ext not in ALLOWED_EXTS:
        raise HTTPException(400, "Formato não suportado. Use PNG, JPG, WebP, AVIF ou SVG.")
    raw = await file.read()
    if not raw or len(raw) > 16 * 1024 * 1024:
        raise HTTPException(413, "Imagem inválida ou maior que 16 MiB.")
    stem = SAFE_NAME_RE.sub("_", Path(orig).stem).strip("._") or "wallpaper"
    fname = f"{int(time.time())}_{stem[:48]}{ext}"
    wdir = _user_wallpapers_dir()
    dest = wdir / fname
    dest.write_bytes(raw)
    return {
        "ok": True,
        "item": {
            "id": f"custom:{fname}",
            "label": stem.replace("_", " ").replace("-", " "),
            "url": f"/api/paje/wallpapers/file/{fname}",
            "filename": fname,
            "custom": True,
        },
    }


@router.get("/animated/{app_id}")
def animated_wallpaper_meta(app_id: str):
    clean = Path(app_id).name
    if clean != app_id or ".." in app_id:
        raise HTTPException(400, "Aplicativo inválido.")
    for base in (Path("/usr/tribo/apps"), Path("/usr/local/share/tribo/apps")):
        meta_file = base / clean / "wallpaper.json"
        if meta_file.is_file():
            try:
                return json.loads(meta_file.read_text(encoding="utf-8"))
            except Exception:
                return {}
    return {}


@router.get("/file/{fname}")
def serve_wallpaper(fname: str):
    clean = Path(fname).name
    if clean != fname or Path(clean).suffix.lower() not in ALLOWED_EXTS:
        raise HTTPException(400, "Arquivo inválido.")
    target = _user_wallpapers_dir() / clean
    if not target.is_file():
        raise HTTPException(404, "Papel de parede não encontrado.")
    return FileResponse(str(target))


@router.delete("/{fname}")
def delete_wallpaper(fname: str):
    clean = Path(fname).name
    if clean != fname:
        raise HTTPException(400, "Arquivo inválido.")
    target = _user_wallpapers_dir() / clean
    target.unlink(missing_ok=True)
    return {"ok": True}
