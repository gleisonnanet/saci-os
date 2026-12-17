"""Rota nativa do Compilador de Design System (/api/design-system/*) no Tribo OS."""
import json
import re
from pathlib import Path
from typing import Any

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
import time

router = APIRouter(prefix="/api/design-system")

DS_BLOCK_RE = re.compile(
    r"/\* === TRIBO DESIGN SYSTEM COMPILED BEGIN === \*/.*?/\* === TRIBO DESIGN SYSTEM COMPILED END === \*/",
    re.DOTALL,
)


def _css_dir() -> Path:
    for candidate in (
        Path("/usr/tribo/frontend/paje-ui/css"),
        Path("/usr/tribo/web/paje-ui/css"),
        Path("/usr/local/share/tribo/web/paje-ui/css"),
        Path("/storage/fast/Linux/saci-os/web/paje-ui/css"),
    ):
        if candidate.is_dir():
            return candidate
    p = Path("/var/db/tribo-design-system")
    p.mkdir(parents=True, exist_ok=True)
    return p


@router.get("/config")
def get_config():
    cfg_file = _css_dir() / "design-system.json"
    default_cfg = {
        "seed": "#E67E22",
        "harmony": "tonal_spot",
        "radius": 10,
        "fontSans": "Inter",
        "fontMono": "JetBrains Mono",
        "accentOverride": "",
    }
    if cfg_file.is_file():
        try:
            default_cfg.update(json.loads(cfg_file.read_text(encoding="utf-8")))
        except Exception:
            pass
    return {"config": default_cfg}


class CompileReq(BaseModel):
    config: dict[str, Any]
    css_block: str


@router.post("/compile")
def compile_ds(req: CompileReq):
    css_dir = _css_dir()
    cfg_file = css_dir / "design-system.json"
    tokens_file = css_dir / "tokens.css"
    cfg_file.write_text(json.dumps(req.config, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tokens_text = tokens_file.read_text(encoding="utf-8") if tokens_file.is_file() else ""
    block = req.css_block.strip()
    if DS_BLOCK_RE.search(tokens_text):
        new_text = DS_BLOCK_RE.sub(lambda _m: block, tokens_text)
    else:
        new_text = tokens_text.rstrip() + "\n\n" + block + "\n"
    tokens_file.write_text(new_text, encoding="utf-8")
    elements_file = css_dir / "elements.css"
    components_file = css_dir / "components.css"
    bundle_file = css_dir / "tribo-design-system.css"
    bundle_text = "\n".join([
        "/* Tribo OS — Design System Compilado (Bundle Final Autocontido) */\n",
        new_text.replace("@import url('fonts.css');", ""),
        "\n\n/* === ELEMENTS === */\n",
        elements_file.read_text(encoding="utf-8") if elements_file.is_file() else "",
        "\n\n/* === COMPONENTS === */\n",
        components_file.read_text(encoding="utf-8") if components_file.is_file() else "",
    ])
    bundle_file.write_text(bundle_text, encoding="utf-8")
    return {"ok": True, "tokens_file": str(tokens_file), "bundle_file": str(bundle_file), "bundle_bytes": len(bundle_text.encode("utf-8"))}


@router.get("/bundle.css")
def download_bundle():
    bundle_file = _css_dir() / "tribo-design-system.css"
    if not bundle_file.is_file():
        raise HTTPException(404, "Compile o Design System primeiro.")
    return FileResponse(bundle_file, media_type="text/css", filename="tribo-design-system.css", headers={"Cache-Control": "no-store"})


@router.post("/dock-bg")
async def upload_dock_bg(file: UploadFile = File(...)):
    raw = await file.read()
    if len(raw) > 12 * 1024 * 1024:
        raise HTTPException(413, "Imagem do Dock excede 12 MiB.")
    ext = Path(file.filename or "dock-bg.png").suffix.lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp", ".svg"):
        ext = ".png"
    assets_dir = _css_dir().parent / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)
    target = assets_dir / f"dock-bg{ext}"
    target.write_bytes(raw)
    return {"ok": True, "url": f"/paje-ui/assets/dock-bg{ext}?t={int(time.time())}"}
