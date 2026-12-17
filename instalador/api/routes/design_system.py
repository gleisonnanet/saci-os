"""Rota nativa do Compilador de Design System (/api/design-system/*) no Tribo OS."""
import json
import re
from pathlib import Path
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/api/design-system")

DS_BLOCK_RE = re.compile(
    r"/\* === TRIBO DESIGN SYSTEM COMPILED BEGIN === \*/.*?/\* === TRIBO DESIGN SYSTEM COMPILED END === \*/",
    re.DOTALL,
)


def _css_dir() -> Path:
    for candidate in (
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
    return {"ok": True, "tokens_file": str(tokens_file)}
