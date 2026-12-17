"""Tribo OS Studio — Criador Web de Sistema Operacional (Branding, Live Preview, Pacotes, Serviços, ISO e USB)."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import uuid
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel

STUDIO_DIR = Path(__file__).resolve().parent
REPO = STUDIO_DIR.parent
TRIBO_OS = REPO.parent / "tribo-os"
BUILDER_DIR = REPO / "builder"
BOOT_IMAGES = REPO / "boot" / "images"
SISTEMA_DIR = REPO / "instalador" / "sistema"
RENDER_SCRIPT = BUILDER_DIR / "preparar-renderizacao.py"
MANIFEST_PKG = REPO / "instalador" / "pacotes-graficos" / "manifest.json"
STUDIO_CFG = STUDIO_DIR / "studio-config.json"

sys.path.insert(0, str(BUILDER_DIR))

app = FastAPI(title="Tribo OS Studio")

# Estado de jobs em background (ISO, pacotes, USB)
JOBS: dict[str, dict[str, Any]] = {}
JOBS_LOCK = threading.Lock()

# Estado mock para Live Preview do painel de configurações (resolução/tela multi-monitor)
MOCK_SCREENS = [
    {
        "id": "edid-hdmi1",
        "saida": "HDMI-1",
        "conectada": True,
        "principal": True,
        "geometria": "2560x1440",
        "atual": "2560x1440",
        "hz": "144.0",
        "orientacao": "normal",
        "orientacoes": ["normal", "left", "right", "inverted"],
        "pos": ["0", "0"],
        "driver": "amdgpu (KMS)",
        "modos": ["3840x2160", "2560x1440", "1920x1080", "1680x1050", "1280x720"],
        "frequencias": {
            "3840x2160": ["60.0", "30.0"],
            "2560x1440": ["144.0", "120.0", "60.0"],
            "1920x1080": ["144.0", "120.0", "60.0"],
            "1680x1050": ["60.0"],
            "1280x720": ["60.0"],
        },
        "limites": {"h": 100, "v": 100},
        "margens": {"h": 0, "v": 0},
    },
    {
        "id": "edid-dp1",
        "saida": "DP-1",
        "conectada": True,
        "principal": False,
        "geometria": "1920x1080",
        "atual": "1920x1080",
        "hz": "60.0",
        "orientacao": "normal",
        "orientacoes": ["normal", "left", "right", "inverted"],
        "pos": ["2560", "180"],
        "driver": "amdgpu (KMS)",
        "modos": ["1920x1080", "1600x900", "1366x768", "1280x720"],
        "frequencias": {
            "1920x1080": ["75.0", "60.0"],
            "1600x900": ["60.0"],
            "1366x768": ["60.0"],
            "1280x720": ["60.0"],
        },
        "limites": {"h": 80, "v": 80},
        "margens": {"h": 0, "v": 0},
    },
]
MOCK_SCREEN_TEST_TOKEN: str | None = None

ALLOWED_BOOT_IMAGES = ("boot.png", "installer.png", "logo.png", "menu.png", "shutdown.png")

PREVIEW_ROOTS = {
    "configuracoes": TRIBO_OS / "configuracoes",
    "instalador": REPO / "web",
    "loja": TRIBO_OS / "loja",
}


def load_studio_cfg() -> dict:
    if STUDIO_CFG.is_file():
        try:
            return json.loads(STUDIO_CFG.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"os_name": "Tribo OS", "os_tagline": "Sistema Operacional Web sobre FreeBSD"}


def save_studio_cfg(cfg: dict):
    STUDIO_CFG.write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


# ---------------- UI Principal do Studio ----------------
@app.get("/")
def studio_index():
    return FileResponse(STUDIO_DIR / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/studio.css")
def studio_css():
    return FileResponse(STUDIO_DIR / "studio.css", media_type="text/css", headers={"Cache-Control": "no-cache"})


@app.get("/studio.js")
def studio_js():
    return FileResponse(STUDIO_DIR / "studio.js", media_type="application/javascript", headers={"Cache-Control": "no-cache"})


# ---------------- 1. Identidade, Menu de Boot, Resoluções & Mídia Validada ----------------
BOOT_IMAGE_SPECS = {
    "boot.png": {
        "label": "Tela de Boot (Splash)",
        "min_w": 1280, "min_h": 720, "max_w": 3840, "max_h": 2160,
        "recommended": "1920×1080 (PNG 16:9, até 10 MiB)", "max_mb": 10,
    },
    "installer.png": {
        "label": "Fundo do Instalador",
        "min_w": 1280, "min_h": 720, "max_w": 3840, "max_h": 2160,
        "recommended": "1920×1080 (PNG 16:9, até 10 MiB)", "max_mb": 10,
    },
    "menu.png": {
        "label": "Fundo do Menu de Boot",
        "min_w": 1280, "min_h": 720, "max_w": 3840, "max_h": 2160,
        "recommended": "1920×1080 (PNG 16:9, até 10 MiB)", "max_mb": 10,
    },
    "shutdown.png": {
        "label": "Tela de Desligamento",
        "min_w": 1280, "min_h": 720, "max_w": 3840, "max_h": 2160,
        "recommended": "1920×1080 (PNG 16:9, até 10 MiB)", "max_mb": 10,
    },
    "logo.png": {
        "label": "Logotipo do Sistema",
        "min_w": 128, "min_h": 128, "max_w": 1024, "max_h": 1024,
        "recommended": "512×512 (PNG transparente, até 4 MiB)", "max_mb": 4,
    },
}

BOOT_VIDEO_SPEC = {
    "min_w": 1280, "min_h": 720, "max_w": 3840, "max_h": 2160, "max_mb": 100,
    "recommended": "MP4 (H.264 / yuv420p) · mín. 1280×720 até máx. 3840×2160 (4K, 16:9) · 24–60 fps · máx. 100 MiB",
}

DEFAULT_BOOT_MENU = {
    "pt-BR": {
        "title": "Menu de Inicialização — Tribo OS",
        "start_live": "Iniciar Tribo OS (Modo Live / Desktop)",
        "install": "Instalar Tribo OS no Disco",
        "safe_video": "Iniciar com Vídeo Básico (UEFI SCFB)",
        "recovery": "Terminal de Recuperação (Root)",
        "reboot": "Reiniciar Computador",
        "shutdown": "Desligar Computador",
    },
    "en": {
        "title": "Boot Menu — Tribo OS",
        "start_live": "Start Tribo OS (Live / Desktop)",
        "install": "Install Tribo OS to Disk",
        "safe_video": "Start with Basic Video (UEFI SCFB)",
        "recovery": "Recovery Shell (Root)",
        "reboot": "Reboot Computer",
        "shutdown": "Power Off",
    },
    "es": {
        "title": "Menú de Arranque — Tribo OS",
        "start_live": "Iniciar Tribo OS (Modo Live / Escritorio)",
        "install": "Instalar Tribo OS en el Disco",
        "safe_video": "Iniciar con Vídeo Básico (UEFI SCFB)",
        "recovery": "Consola de Recuperación (Root)",
        "reboot": "Reiniciar Equipo",
        "shutdown": "Apagar Equipo",
    },
}

DEFAULT_BOOT_RESOLUTIONS = [
    "3840x2160", "3440x1440", "2560x1600", "2560x1440", "2560x1080",
    "1920x1200", "1920x1080", "1680x1050", "1600x900", "1440x900",
    "1366x768", "1280x1024", "1280x800", "1280x720", "1024x768", "800x600",
]


def _png_dimensions(raw: bytes) -> tuple[int, int]:
    if len(raw) < 24 or not raw.startswith(b"\x89PNG\r\n\x1a\n") or raw[12:16] != b"IHDR":
        return (0, 0)
    w = int.from_bytes(raw[16:20], "big")
    h = int.from_bytes(raw[20:24], "big")
    return (w, h)


def _probe_video(path: Path) -> dict[str, Any]:
    info: dict[str, Any] = {"exists": path.is_file(), "size": path.stat().st_size if path.is_file() else 0, "width": 0, "height": 0, "codec": "", "duration": 0.0}
    if not path.is_file():
        return info
    try:
        res = subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "v:0",
             "-show_entries", "stream=width,height,codec_name:format=duration",
             "-of", "json", str(path)],
            capture_output=True, text=True, timeout=5,
        )
        if res.returncode == 0:
            data = json.loads(res.stdout)
            st = (data.get("streams") or [{}])[0]
            info["width"] = int(st.get("width") or 0)
            info["height"] = int(st.get("height") or 0)
            info["codec"] = str(st.get("codec_name") or "")
            info["duration"] = round(float((data.get("format") or {}).get("duration") or 0), 1)
    except Exception:
        pass
    return info


class IdentityUpdate(BaseModel):
    os_name: str
    os_tagline: str = ""
    boot_menu_lang: str = "pt-BR"
    boot_menu: dict[str, dict[str, str]] | None = None
    boot_resolutions: list[str] | None = None


@app.get("/api/studio/identity")
def get_identity():
    cfg = load_studio_cfg()
    cfg.setdefault("boot_menu_lang", "pt-BR")
    menu = {lang: {**vals, **(cfg.get("boot_menu", {}).get(lang) or {})} for lang, vals in DEFAULT_BOOT_MENU.items()}
    cfg["boot_menu"] = menu
    cfg["boot_resolutions"] = cfg.get("boot_resolutions") or DEFAULT_BOOT_RESOLUTIONS
    images = []
    for name in ALLOWED_BOOT_IMAGES:
        p = BOOT_IMAGES / name
        w, h = _png_dimensions(p.read_bytes()[:32]) if p.is_file() else (0, 0)
        images.append({
            "name": name,
            "exists": p.is_file(),
            "size": p.stat().st_size if p.is_file() else 0,
            "mtime": int(p.stat().st_mtime) if p.is_file() else 0,
            "width": w,
            "height": h,
            "spec": BOOT_IMAGE_SPECS[name],
        })
    video = {**_probe_video(BOOT_IMAGES / "boot-loop.mp4"), "spec": BOOT_VIDEO_SPEC}
    return {"config": cfg, "images": images, "video": video}


@app.post("/api/studio/identity")
def update_identity(data: IdentityUpdate):
    name = data.os_name.strip()
    if not name or len(name) > 48:
        raise HTTPException(400, "Nome do OS inválido.")
    cfg = load_studio_cfg()
    old_name = cfg.get("os_name", "Tribo OS")
    cfg["os_name"] = name
    cfg["os_tagline"] = data.os_tagline.strip()
    cfg["boot_menu_lang"] = data.boot_menu_lang if data.boot_menu_lang in DEFAULT_BOOT_MENU else "pt-BR"
    if data.boot_menu:
        cfg["boot_menu"] = data.boot_menu
    if data.boot_resolutions is not None:
        valid_res = [r.strip() for r in data.boot_resolutions if re.fullmatch(r"\d{3,4}x\d{3,4}", r.strip())]
        if not valid_res:
            raise HTTPException(400, "Selecione ao menos uma resolução válida (ex: 1920x1080).")
        cfg["boot_resolutions"] = valid_res
    save_studio_cfg(cfg)

    # Atualiza título no instalador web/index.html se existir
    inst_html = REPO / "web" / "index.html"
    if inst_html.is_file() and old_name and old_name != name:
        txt = inst_html.read_text(encoding="utf-8")
        txt = txt.replace(f"<title>{old_name}", f"<title>{name}")
        inst_html.write_text(txt, encoding="utf-8")
    return {"ok": True, "config": cfg}


@app.get("/api/studio/boot-image/{name}")
def get_boot_image(name: str):
    if name not in ALLOWED_BOOT_IMAGES:
        raise HTTPException(404)
    p = BOOT_IMAGES / name
    if not p.is_file():
        raise HTTPException(404)
    return FileResponse(p, media_type="image/png", headers={"Cache-Control": "no-store"})


@app.post("/api/studio/boot-image/{name}")
async def upload_boot_image(name: str, file: UploadFile = File(...)):
    if name not in ALLOWED_BOOT_IMAGES:
        raise HTTPException(400, "Imagem de boot não permitida.")
    spec = BOOT_IMAGE_SPECS[name]
    raw = await file.read()
    w, h = _png_dimensions(raw)
    if w == 0 or h == 0:
        raise HTTPException(422, f"Arquivo inválido: {name} precisa ser um PNG válido.")
    if len(raw) > spec["max_mb"] * 1024 * 1024:
        raise HTTPException(413, f"{name} excede o limite de {spec['max_mb']} MiB.")
    if not (spec["min_w"] <= w <= spec["max_w"] and spec["min_h"] <= h <= spec["max_h"]):
        raise HTTPException(
            422,
            f"Resolução {w}×{h} fora da faixa permitida para {name} "
            f"(mín. {spec['min_w']}×{spec['min_h']}, máx. {spec['max_w']}×{spec['max_h']}).",
        )
    BOOT_IMAGES.mkdir(parents=True, exist_ok=True)
    (BOOT_IMAGES / name).write_bytes(raw)
    return {"ok": True, "name": name, "size": len(raw), "width": w, "height": h}


@app.get("/api/studio/boot-video")
def get_boot_video():
    p = BOOT_IMAGES / "boot-loop.mp4"
    if not p.is_file():
        raise HTTPException(404, "boot-loop.mp4 não encontrado.")
    return FileResponse(p, media_type="video/mp4", headers={"Cache-Control": "no-store"})


@app.post("/api/studio/boot-video")
async def upload_boot_video(file: UploadFile = File(...)):
    import tempfile
    raw = await file.read()
    if len(raw) < 64:
        raise HTTPException(400, "Arquivo de vídeo inválido.")
    if len(raw) > BOOT_VIDEO_SPEC["max_mb"] * 1024 * 1024:
        raise HTTPException(413, f"Vídeo excede o limite máximo de {BOOT_VIDEO_SPEC['max_mb']} MiB.")
    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as tmp:
        tmp.write(raw)
        tmp_path = Path(tmp.name)
    try:
        info = _probe_video(tmp_path)
        w, h = info["width"], info["height"]
        if w > 0 and h > 0:
            if not (BOOT_VIDEO_SPEC["min_w"] <= w <= BOOT_VIDEO_SPEC["max_w"] and BOOT_VIDEO_SPEC["min_h"] <= h <= BOOT_VIDEO_SPEC["max_h"]):
                raise HTTPException(
                    422,
                    f"Resolução do vídeo ({w}×{h}) fora do permitido "
                    f"(mín. {BOOT_VIDEO_SPEC['min_w']}×{BOOT_VIDEO_SPEC['min_h']}, máx. {BOOT_VIDEO_SPEC['max_w']}×{BOOT_VIDEO_SPEC['max_h']}).",
                )
        BOOT_IMAGES.mkdir(parents=True, exist_ok=True)
        shutil.move(str(tmp_path), str(BOOT_IMAGES / "boot-loop.mp4"))
        return {"ok": True, "size": len(raw), "video": info}
    finally:
        tmp_path.unlink(missing_ok=True)


ELEMENTS_CSS = REPO / "web" / "paje-ui" / "css" / "elements.css"
COMPONENTS_CSS = REPO / "web" / "paje-ui" / "css" / "components.css"
DS_CONFIG_JSON = REPO / "web" / "paje-ui" / "css" / "design-system.json"
DS_BLOCK_RE = re.compile(
    r"/\* === TRIBO DESIGN SYSTEM COMPILED BEGIN === \*/.*?/\* === TRIBO DESIGN SYSTEM COMPILED END === \*/",
    re.DOTALL,
)


@app.get("/datasheet")
def serve_datasheet():
    return FileResponse(STUDIO_DIR / "datasheet.html", headers={"Cache-Control": "no-store"})


@app.get("/studio-design.js")
def serve_studio_design_js():
    return FileResponse(STUDIO_DIR / "studio-design.js", media_type="application/javascript", headers={"Cache-Control": "no-store"})


@app.get("/api/design-system/config")
def get_design_system_config():
    default_cfg = {
        "seed": "#E67E22",
        "harmony": "tonal_spot",
        "radius": 10,
        "fontSans": "Inter",
        "fontMono": "JetBrains Mono",
        "accentOverride": "",
    }
    if DS_CONFIG_JSON.is_file():
        try:
            default_cfg.update(json.loads(DS_CONFIG_JSON.read_text(encoding="utf-8")))
        except Exception:
            pass
    return {"config": default_cfg}


class CompileDesignSystemReq(BaseModel):
    config: dict[str, Any]
    css_block: str


@app.post("/api/design-system/compile")
def compile_design_system(req: CompileDesignSystemReq):
    DS_CONFIG_JSON.write_text(json.dumps(req.config, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tokens_text = TOKENS_FILE.read_text(encoding="utf-8") if TOKENS_FILE.is_file() else ""
    block = req.css_block.strip()
    if DS_BLOCK_RE.search(tokens_text):
        new_text = DS_BLOCK_RE.sub(lambda _m: block, tokens_text)
    else:
        new_text = tokens_text.rstrip() + "\n\n" + block + "\n"
    TOKENS_FILE.write_text(new_text, encoding="utf-8")

    # Gera também a compilação final autocontida (bundle único) para qualquer página/app
    bundle_path = REPO / "web" / "paje-ui" / "css" / "tribo-design-system.css"
    parts = [
        "/* Tribo OS — Design System Compilado (Bundle Final Autocontido) */\n",
        new_text.replace("@import url('fonts.css');", ""),
        "\n\n/* === ELEMENTS === */\n",
        ELEMENTS_CSS.read_text(encoding="utf-8") if ELEMENTS_CSS.is_file() else "",
        "\n\n/* === COMPONENTS === */\n",
        COMPONENTS_CSS.read_text(encoding="utf-8") if COMPONENTS_CSS.is_file() else "",
    ]
    bundle_text = "\n".join(parts)
    bundle_path.write_text(bundle_text, encoding="utf-8")
    return {
        "ok": True,
        "tokens_file": str(TOKENS_FILE),
        "bundle_file": str(bundle_path),
        "bundle_bytes": len(bundle_text.encode("utf-8")),
        "config_file": str(DS_CONFIG_JSON),
    }


@app.get("/api/design-system/bundle.css")
def download_design_system_bundle():
    bundle_path = REPO / "web" / "paje-ui" / "css" / "tribo-design-system.css"
    if not bundle_path.is_file():
        raise HTTPException(404, "Compile o Design System primeiro para gerar tribo-design-system.css.")
    return FileResponse(
        bundle_path,
        media_type="text/css",
        filename="tribo-design-system.css",
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/design-system/dock-bg")
async def upload_dock_bg(file: UploadFile = File(...)):
    raw = await file.read()
    if len(raw) > 12 * 1024 * 1024:
        raise HTTPException(413, "Imagem do Dock excede 12 MiB.")
    ext = Path(file.filename or "dock-bg.png").suffix.lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp", ".svg"):
        ext = ".png"
    assets_dir = REPO / "web" / "paje-ui" / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)
    target = assets_dir / f"dock-bg{ext}"
    target.write_bytes(raw)
    return {"ok": True, "url": f"/paje-ui/assets/dock-bg{ext}?t={int(time.time())}"}


ICON_THEMES_DIR = REPO / "web" / "app" / "paje" / "icons" / "themes"


@app.get("/api/studio/icons/search")
def search_opendesktop_icons(q: str = "", page: int = 0):
    """Busca pacotes de ícones na API OCS v1 do OpenDesktop (KDE Store / GNOME-Look, categoria 132)."""
    import urllib.request
    import urllib.parse
    params = urllib.parse.urlencode({
        "categories": "132",
        "search": q.strip(),
        "sortmode": "high" if not q.strip() else "new",
        "pagesize": "12",
        "page": str(max(0, page)),
        "format": "json",
    })
    url = f"https://api.opendesktop.org/ocs/v1/content/data?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "TriboOS-Studio/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception as exc:
        raise HTTPException(502, f"Falha ao consultar OpenDesktop/Pling: {exc}")
    results = []
    for item in payload.get("data") or []:
        dl = item.get("downloadlink1") or item.get("downloadlink2") or ""
        if not dl:
            continue
        results.append({
            "id": str(item.get("id", "")),
            "name": item.get("name", "Sem nome"),
            "author": item.get("personid", ""),
            "version": item.get("version", ""),
            "license": item.get("license", ""),
            "downloads": item.get("downloads", 0),
            "preview": item.get("smallpreviewpic1") or item.get("previewpic1") or "",
            "detail_url": item.get("detailpage", ""),
            "download_url": dl,
            "filename": item.get("downloadname1") or Path(urllib.parse.urlparse(dl).path).name,
        })
    return {"items": results}


@app.get("/api/studio/icons/installed")
def list_installed_icon_themes():
    ICON_THEMES_DIR.mkdir(parents=True, exist_ok=True)
    themes = []
    for d in sorted(ICON_THEMES_DIR.iterdir()):
        if d.is_dir():
            meta_file = d / ".tribo-icon-meta.json"
            meta = {}
            if meta_file.is_file():
                try:
                    meta = json.loads(meta_file.read_text(encoding="utf-8"))
                except Exception:
                    pass
            svg_count = sum(1 for _ in d.rglob("*.svg")) + sum(1 for _ in d.rglob("*.png"))
            themes.append({
                "slug": d.name,
                "name": meta.get("name", d.name),
                "author": meta.get("author", ""),
                "preview": meta.get("preview", ""),
                "files": svg_count,
            })
    active = "default"
    if DS_CONFIG_JSON.is_file():
        try:
            active = json.loads(DS_CONFIG_JSON.read_text(encoding="utf-8")).get("iconTheme", "default")
        except Exception:
            pass
    return {"themes": themes, "active": active}


class InstallIconReq(BaseModel):
    name: str
    download_url: str
    author: str = ""
    preview: str = ""


@app.post("/api/studio/icons/install")
def install_opendesktop_icon_theme(req: InstallIconReq):
    import urllib.request
    import tarfile
    import zipfile
    import tempfile

    slug = re.sub(r"[^a-z0-9_-]+", "-", req.name.lower()).strip("-") or "icon-theme"
    dest = ICON_THEMES_DIR / slug
    ICON_THEMES_DIR.mkdir(parents=True, exist_ok=True)

    http_req = urllib.request.Request(req.download_url, headers={"User-Agent": "TriboOS-Studio/1.0"})
    try:
        with tempfile.NamedTemporaryFile(delete=False) as tmp:
            tmp_path = Path(tmp.name)
            with urllib.request.urlopen(http_req, timeout=60) as resp:
                total = 0
                while True:
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    total += len(chunk)
                    if total > 150 * 1024 * 1024:
                        raise HTTPException(413, "Pacote de ícones excede 150 MiB.")
                    tmp.write(chunk)
        if dest.exists():
            shutil.rmtree(dest)
        dest.mkdir(parents=True, exist_ok=True)

        if zipfile.is_zipfile(tmp_path):
            with zipfile.ZipFile(tmp_path) as zf:
                for member in zf.infolist():
                    if ".." in Path(member.filename).parts or member.filename.startswith("/"):
                        continue
                    zf.extract(member, dest)
        else:
            with tarfile.open(tmp_path, "r:*") as tf:
                for member in tf.getmembers():
                    if ".." in Path(member.name).parts or member.name.startswith("/") or member.issym() or member.islnk():
                        continue
                    tf.extract(member, dest)
        tmp_path.unlink(missing_ok=True)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, f"Erro ao baixar/extrair tema de ícones: {exc}")

    (dest / ".tribo-icon-meta.json").write_text(
        json.dumps({"name": req.name, "author": req.author, "preview": req.preview, "source": req.download_url}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    return {"ok": True, "slug": slug, "dest": str(dest)}


class ActivateIconReq(BaseModel):
    slug: str


@app.post("/api/studio/icons/activate")
def activate_icon_theme(req: ActivateIconReq):
    cfg = {}
    if DS_CONFIG_JSON.is_file():
        try:
            cfg = json.loads(DS_CONFIG_JSON.read_text(encoding="utf-8"))
        except Exception:
            pass
    cfg["iconTheme"] = req.slug
    DS_CONFIG_JSON.write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"ok": True, "active": req.slug}


class ElementsCssReq(BaseModel):
    content: str


@app.get("/api/studio/ds-css/{filename}")
def get_ds_css(filename: str):
    allowed = {"tokens.css": TOKENS_FILE, "elements.css": ELEMENTS_CSS, "components.css": COMPONENTS_CSS}
    if filename not in allowed:
        raise HTTPException(404, "Arquivo CSS não permitido.")
    p = allowed[filename]
    return {"file": filename, "content": p.read_text(encoding="utf-8") if p.is_file() else ""}


@app.post("/api/studio/ds-css/{filename}")
def save_ds_css(filename: str, req: ElementsCssReq):
    allowed = {"tokens.css": TOKENS_FILE, "elements.css": ELEMENTS_CSS, "components.css": COMPONENTS_CSS}
    if filename not in allowed:
        raise HTTPException(404, "Arquivo CSS não permitido.")
    allowed[filename].write_text(req.content, encoding="utf-8")
    return {"ok": True, "file": filename, "bytes": len(req.content.encode("utf-8"))}


@app.get("/api/studio/elements-css")
def get_elements_css():
    return {
        "file": str(ELEMENTS_CSS),
        "content": ELEMENTS_CSS.read_text(encoding="utf-8") if ELEMENTS_CSS.is_file() else "",
    }


@app.post("/api/studio/elements-css")
def save_elements_css(req: ElementsCssReq):
    ELEMENTS_CSS.write_text(req.content, encoding="utf-8")
    return {"ok": True, "bytes": len(req.content.encode("utf-8"))}


TOKENS_FILE = REPO / "web" / "paje-ui" / "css" / "tokens.css"
EDITABLE_TOKENS = [
    ("--paje-color-primary", "Cor Primária"),
    ("--paje-color-primary-dark", "Primária Escura"),
    ("--paje-color-accent", "Cor de Destaque"),
    ("--paje-color-bg", "Fundo Principal"),
    ("--paje-color-surface", "Superfície / Painéis"),
    ("--paje-color-surface-elevated", "Superfície Elevada"),
    ("--paje-color-text", "Texto Principal"),
    ("--paje-color-text-muted", "Texto Secundário"),
    ("--paje-color-border", "Bordas"),
]


@app.get("/api/studio/tokens")
def get_tokens():
    txt = TOKENS_FILE.read_text(encoding="utf-8") if TOKENS_FILE.is_file() else ""
    root_block = txt.split("[data-theme=", 1)[0]
    items = []
    for var, label in EDITABLE_TOKENS:
        m = re.search(rf"{re.escape(var)}\s*:\s*([^;]+);", root_block)
        items.append({"var": var, "label": label, "value": m.group(1).strip() if m else "#000000"})
    return {"file": str(TOKENS_FILE), "tokens": items}


class TokensUpdate(BaseModel):
    tokens: dict[str, str]


@app.post("/api/studio/tokens")
def update_tokens(req: TokensUpdate):
    if not TOKENS_FILE.is_file():
        raise HTTPException(404, "tokens.css não encontrado.")
    txt = TOKENS_FILE.read_text(encoding="utf-8")
    parts = txt.split("[data-theme=", 1)
    root_block = parts[0]
    rest = ("[data-theme=" + parts[1]) if len(parts) > 1 else ""
    allowed = {v for v, _ in EDITABLE_TOKENS}
    for var, val in req.tokens.items():
        if var not in allowed:
            continue
        clean = val.strip()
        if not re.fullmatch(r"#[0-9a-fA-F]{3,8}", clean):
            continue
        root_block = re.sub(
            rf"({re.escape(var)}\s*:\s*)([^;]+)(;)",
            rf"\g<1>{clean}\3",
            root_block,
            count=1,
        )
    TOKENS_FILE.write_text(root_block + rest, encoding="utf-8")
    return {"ok": True}


# ---------------- 2. Live Preview & Editor de Código ----------------
@app.get("/preview/js/{path:path}")
def serve_preview_js_fallback(path: str):
    target = (REPO / "web" / "app" / "paje" / "js" / path).resolve()
    base = (REPO / "web" / "app" / "paje" / "js").resolve()
    if not str(target).startswith(str(base)) or not target.is_file():
        raise HTTPException(404)
    return FileResponse(target, media_type="application/javascript", headers={"Cache-Control": "no-store"})


@app.get("/api/studio/preview-files/{target}")
def list_preview_files(target: str):
    root = PREVIEW_ROOTS.get(target)
    if not root or not root.is_dir():
        raise HTTPException(404, "Alvo de preview indisponível.")
    exts = {".html", ".css", ".js", ".mjs", ".json"}
    files = []
    if target == "configuracoes":
        files.append("TriboMonitor.js")
    for p in sorted(root.rglob("*")):
        rel = p.relative_to(root)
        if any(part.startswith(".") or part in ("node_modules", "__pycache__", "pacotes") for part in rel.parts):
            continue
        if p.is_file() and p.suffix.lower() in exts:
            files.append(rel.as_posix())
    return {"target": target, "root": str(root), "files": files[:180]}


@app.get("/api/studio/file/{target}")
def read_preview_file(target: str, path: str):
    if target == "configuracoes" and path == "TriboMonitor.js":
        fp = REPO / "web" / "app" / "paje" / "js" / "components" / "TriboMonitor.js"
        return {"path": path, "content": fp.read_text(encoding="utf-8", errors="replace")}
    root = PREVIEW_ROOTS.get(target)
    if not root:
        raise HTTPException(404)
    full = (root / path.lstrip("/")).resolve()
    if not full.is_relative_to(root.resolve()) or not full.is_file():
        raise HTTPException(404)
    return {"path": path, "content": full.read_text(encoding="utf-8", errors="replace")}


class FileSaveReq(BaseModel):
    path: str
    content: str


@app.post("/api/studio/file/{target}")
def save_preview_file(target: str, req: FileSaveReq):
    if target == "configuracoes" and req.path == "TriboMonitor.js":
        fp = REPO / "web" / "app" / "paje" / "js" / "components" / "TriboMonitor.js"
        fp.write_text(req.content, encoding="utf-8")
        return {"ok": True, "path": req.path, "bytes": len(req.content.encode("utf-8"))}
    root = PREVIEW_ROOTS.get(target)
    if not root:
        raise HTTPException(404)
    full = (root / req.path.lstrip("/")).resolve()
    if not full.is_relative_to(root.resolve()):
        raise HTTPException(403)
    full.write_text(req.content, encoding="utf-8")
    return {"ok": True, "path": req.path, "bytes": len(req.content.encode("utf-8"))}


@app.get("/preview/{target}/{asset:path}")
def serve_preview(target: str, asset: str = "index.html"):
    root = PREVIEW_ROOTS.get(target)
    if not root:
        raise HTTPException(404)
    rel = (asset or "index.html").lstrip("/")
    if not rel or rel.endswith("/"):
        rel += "index.html"
    full = (root / rel).resolve()
    if not full.is_relative_to(root.resolve()) or not full.is_file():
        # Fallback para libs compartilhadas paje-ui / app/paje
        alt = (REPO / "web" / rel).resolve()
        if alt.is_relative_to((REPO / "web").resolve()) and alt.is_file():
            return FileResponse(alt, headers={"Cache-Control": "no-store"})
        raise HTTPException(404)
    return FileResponse(full, headers={"Cache-Control": "no-store"})


def _serve_web_shared(rel: str):
    web_root = (REPO / "web").resolve()
    full = (web_root / rel.lstrip("/")).resolve()
    if not full.is_relative_to(web_root) or not full.is_file():
        raise HTTPException(404)
    return FileResponse(full, headers={"Cache-Control": "no-store"})


@app.get("/tribo-mark.svg")
def serve_tribo_mark():
    return _serve_web_shared("tribo-mark.svg")


@app.get("/paje-ui/{asset:path}")
def serve_paje_ui(asset: str):
    return _serve_web_shared(f"paje-ui/{asset}")


@app.get("/app/paje/{asset:path}")
def serve_app_paje(asset: str):
    return _serve_web_shared(f"app/paje/{asset}")


@app.get("/paje-branding/{asset:path}")
def serve_paje_branding(asset: str):
    return _serve_web_shared(f"paje-branding/{asset}")


# Mocks das APIs do Tribo OS para o Preview ao Vivo funcionar 100% interativo (zero 404)
MOCK_STORE: dict[str, Any] = {}


@app.get("/api/paje/tela")
@app.get("/api/screen")
@app.get("/api/settings/screen")
@app.get("/api/apps/configuracoes/screen")
def mock_get_screen():
    prim = next((s for s in MOCK_SCREENS if s["principal"]), MOCK_SCREENS[0])
    return {
        **prim,
        "telas": MOCK_SCREENS,
        "teste": MOCK_SCREEN_TEST_TOKEN,
    }


@app.post("/api/paje/tela/testar")
def mock_test_screen(
    modo: str = "",
    orientacao: str = "normal",
    hz: str = "",
    saida: str = "",
    principal: str = "",
    layout: str = "right",
    posicoes: str = "",
    margem_h: int | None = None,
    margem_v: int | None = None,
):
    global MOCK_SCREEN_TEST_TOKEN
    for s in MOCK_SCREENS:
        if principal:
            s["principal"] = (s["saida"] == principal)
        if s["saida"] == saida or layout == "mirror":
            if modo and modo in s["modos"]:
                s["atual"] = modo
                s["geometria"] = modo
            if orientacao in s["orientacoes"]:
                s["orientacao"] = orientacao
            if hz and s["saida"] == saida:
                s["hz"] = hz
            if s["saida"] == saida and margem_h is not None and margem_v is not None:
                s["margens"] = {"h": int(margem_h), "v": int(margem_v)}
    if layout == "custom" and posicoes:
        try:
            pos_map = json.loads(posicoes)
            for s in MOCK_SCREENS:
                if s["saida"] in pos_map:
                    s["pos"] = [str(int(pos_map[s["saida"]][0])), str(int(pos_map[s["saida"]][1]))]
        except Exception:
            pass
    else:
        ordered = sorted(MOCK_SCREENS, key=lambda x: not x["principal"])
        if layout in ("left", "above"):
            ordered = list(reversed(ordered))
        x = y = 0
        for s in ordered:
            s["pos"] = [str(x), str(y)]
            w, h = map(int, s["atual"].split("x"))
            if s["orientacao"] in ("left", "right"):
                w, h = h, w
            if layout in ("right", "left"):
                x += w
            elif layout in ("below", "above"):
                y += h
    MOCK_SCREEN_TEST_TOKEN = "preview-ok"
    return {"ok": True, **mock_get_screen()}


@app.post("/api/paje/tela/confirmar")
def mock_confirm_screen():
    global MOCK_SCREEN_TEST_TOKEN
    MOCK_SCREEN_TEST_TOKEN = None
    return {"ok": True, **mock_get_screen()}


@app.post("/api/paje/tela/detectar")
def mock_detect_screen():
    return {"ok": True, "portas": MOCK_SCREENS}


@app.get("/api/audio")
def mock_get_audio():
    return MOCK_STORE.get("audio", {
        "volume": 75,
        "muted": False,
        "default_sink": "pcm0",
        "sinks": [{"id": "pcm0", "name": "HDMI / DisplayPort (Preview)", "active": True}, {"id": "pcm1", "name": "Saída Analógica (Preview)", "active": False}],
        "sources": [{"id": "rec0", "name": "Microfone Integrado (Preview)", "active": True}],
    })


@app.post("/api/audio")
async def mock_set_audio(request: Request):
    body = await request.json()
    cur = mock_get_audio()
    cur.update(body if isinstance(body, dict) else {})
    MOCK_STORE["audio"] = cur
    return {"ok": True, **cur}


@app.get("/api/saci/machine")
def mock_machine():
    cfg = load_studio_cfg()
    return {
        "os": cfg.get("os_name", "Tribo OS"),
        "hostname": "tribo-preview",
        "kernel": "FreeBSD 15.2-RC1 (Preview Studio)",
        "cpu": "x86_64 · Ambiente de Preview",
        "memory_gb": 16,
        "disk_gb": 512,
    }


@app.api_route("/api/settings/{subpath:path}", methods=["GET", "POST", "PUT", "DELETE"])
async def mock_settings_catchall(subpath: str, request: Request):
    key = f"settings:{subpath}"
    if request.method == "GET":
        if key in MOCK_STORE:
            return MOCK_STORE[key]
        if subpath.startswith("accounts"):
            return {"accounts": [{"username": "gleison", "full_name": "Gleison (Preview)", "admin": True, "uid": 1001}]}
        if subpath.startswith("panel"):
            return {"position": "bottom", "autohide": False, "size": 48, "clock": True}
        return {"ok": True, "preview": True, "path": subpath, "items": [], "values": {}}
    try:
        body = await request.json()
    except Exception:
        body = {}
    if isinstance(body, dict):
        cur = MOCK_STORE.get(key, {})
        if isinstance(cur, dict):
            cur.update(body)
            MOCK_STORE[key] = cur
        else:
            MOCK_STORE[key] = body
    return {"ok": True, "preview": True, "saved": MOCK_STORE.get(key, {})}


@app.api_route("/api/apps/{ident}/{subpath:path}", methods=["GET", "POST", "PUT", "DELETE"])
async def mock_apps_catchall(ident: str, subpath: str, request: Request):
    key = f"app:{ident}:{subpath}"
    if request.method == "GET":
        return MOCK_STORE.get(key, {"ok": True, "preview": True, "items": []})
    try:
        body = await request.json()
    except Exception:
        body = {}
    MOCK_STORE[key] = body
    return {"ok": True, "preview": True}


@app.get("/api/setup")
def mock_setup():
    return {"default_uid": 1001, "step": "disk", "index": 4, "revision": 1, "configuration": {"language": {"locale": "pt-BR"}}}


@app.get("/api/setup/disk/options")
def mock_disk_options():
    return {
        "disks": [
            {"name": "nda0", "model": "NVMe SSD Preview 512GB", "size": 512 * 1024**3, "identity": "preview-nvme-512", "preserve": False},
            {"name": "ada0", "model": "SATA SSD Preview 1TB", "size": 1000 * 1024**3, "identity": "preview-sata-1tb", "preserve": False},
        ]
    }


@app.get("/api/webapps")
def mock_webapps():
    cat_path = TRIBO_OS / "apps" / "aplicativos.json"
    if not cat_path.is_file():
        return {"apps": []}
    cat = json.loads(cat_path.read_text(encoding="utf-8"))
    out = []
    for a in cat.get("apps", []):
        out.append({**a, "modo": None, "disponivel": True})
    return {"apps": out}


# ---------------- 3. Pacotes FreeBSD da ISO ----------------
def read_roots_from_script() -> list[str]:
    if MANIFEST_PKG.is_file():
        try:
            d = json.loads(MANIFEST_PKG.read_text(encoding="utf-8"))
            if isinstance(d.get("roots"), list):
                return list(d["roots"])
        except Exception:
            pass
    return []


@app.get("/api/studio/packages")
def get_packages():
    roots = read_roots_from_script()
    pkgs = []
    if MANIFEST_PKG.is_file():
        d = json.loads(MANIFEST_PKG.read_text(encoding="utf-8"))
        pkgs = d.get("packages", [])
    return {
        "roots": roots,
        "total_resolved": len(pkgs),
        "total_mb": round(sum(p.get("size", 0) for p in pkgs) / (1024 * 1024), 1),
    }


class PackagesReq(BaseModel):
    roots: list[str]


@app.post("/api/studio/packages")
def save_packages(req: PackagesReq):
    clean = []
    for r in req.roots:
        name = r.strip()
        if not name:
            continue
        if not re.fullmatch(r"[A-Za-z0-9._+-]{1,64}", name):
            raise HTTPException(400, f"Nome de pacote inválido: {name}")
        if name not in clean:
            clean.append(name)

    if RENDER_SCRIPT.is_file():
        txt = RENDER_SCRIPT.read_text(encoding="utf-8")
        m = re.search(r"(ROOTS\s*=\s*\[)([^\]]*)(\])", txt, re.S)
        if m:
            formatted = ",\n    ".join(f'"{x}"' for x in clean)
            new_txt = txt[:m.start()] + f"ROOTS = [\n    {formatted},\n]" + txt[m.end():]
            RENDER_SCRIPT.write_text(new_txt, encoding="utf-8")

    if MANIFEST_PKG.is_file():
        d = json.loads(MANIFEST_PKG.read_text(encoding="utf-8"))
        d["roots"] = clean
        MANIFEST_PKG.write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"ok": True, "roots": clean}


@app.post("/api/studio/packages/sync")
def sync_packages():
    job_id = "pkg-" + uuid.uuid4().hex[:8]
    with JOBS_LOCK:
        JOBS[job_id] = {"id": job_id, "type": "packages", "status": "running", "log": ""}

    def worker():
        try:
            proc = subprocess.Popen(
                [sys.executable, str(RENDER_SCRIPT)],
                cwd=str(BUILDER_DIR),
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
            )
            assert proc.stdout is not None
            for line in proc.stdout:
                with JOBS_LOCK:
                    JOBS[job_id]["log"] += line
            code = proc.wait()
            with JOBS_LOCK:
                JOBS[job_id]["status"] = "done" if code == 0 else "error"
        except Exception as exc:
            with JOBS_LOCK:
                JOBS[job_id]["log"] += f"\nERRO: {exc}\n"
                JOBS[job_id]["status"] = "error"

    threading.Thread(target=worker, daemon=True).start()
    return {"job_id": job_id}


# ---------------- 4. Serviços de Inicialização (rc.d) ----------------
@app.get("/api/studio/services")
def list_services():
    services = []
    boot_sh = (SISTEMA_DIR / "tribo-services.sh").read_text(encoding="utf-8", errors="ignore") if (SISTEMA_DIR / "tribo-services.sh").is_file() else ""
    for p in sorted(SISTEMA_DIR.iterdir()):
        if p.is_file() and (p.name.startswith("tribo_") or p.name in ("saci_kiosk", "tribo-services.sh")):
            services.append({
                "name": p.name,
                "enabled_in_boot": p.name in boot_sh or p.name == "saci_kiosk",
                "size": p.stat().st_size,
                "content": p.read_text(encoding="utf-8", errors="replace"),
            })
    return {"services": services}


class ServiceSaveReq(BaseModel):
    name: str
    content: str
    autostart: bool = True


@app.post("/api/studio/services")
def save_service(req: ServiceSaveReq):
    name = req.name.strip()
    if not re.fullmatch(r"tribo_[a-z0-9_]{1,32}|saci_kiosk|tribo-services\.sh", name):
        raise HTTPException(400, "Nome de serviço deve começar com tribo_ (ex: tribo_obs, tribo_dbgate).")
    target = SISTEMA_DIR / name
    target.write_text(req.content, encoding="utf-8")
    os.chmod(target, 0o755)

    # Atualiza tribo-services.sh para habilitar na inicialização se autostart=True
    boot_file = SISTEMA_DIR / "tribo-services.sh"
    if boot_file.is_file() and name.startswith("tribo_"):
        lines = boot_file.read_text(encoding="utf-8").splitlines()
        marker = f'{name}_enable="YES"'
        has_it = any(marker in ln for ln in lines)
        if req.autostart and not has_it:
            lines.append(f'sysrc {marker} >/dev/null 2>&1 || true')
            lines.append(f'service {name} onestart >/dev/null 2>&1 || true')
            boot_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
        elif not req.autostart and has_it:
            lines = [ln for ln in lines if name not in ln]
            boot_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return {"ok": True, "name": name}


# ---------------- 5. Gerar ISO & Pendrive USB ----------------
@app.get("/api/studio/iso/info")
def iso_info():
    iso = BUILDER_DIR / "saidas" / "saci.iso"
    sha_file = BUILDER_DIR / "saidas" / "saci.sha256"
    return {
        "exists": iso.is_file(),
        "path": str(iso),
        "size_gb": round(iso.stat().st_size / (1024**3), 2) if iso.is_file() else 0,
        "mtime": int(iso.stat().st_mtime) if iso.is_file() else 0,
        "sha256": sha_file.read_text(encoding="utf-8").strip().split()[0] if sha_file.is_file() else "",
    }


@app.post("/api/studio/iso/build")
def start_iso_build():
    job_id = "iso-" + uuid.uuid4().hex[:8]
    with JOBS_LOCK:
        JOBS[job_id] = {"id": job_id, "type": "iso", "status": "running", "log": "Iniciando geração da ISO...\n"}

    def worker():
        try:
            import builder as iso_builder
            bjob = uuid.uuid4().hex[:12]
            d = iso_builder.RUN / bjob
            d.mkdir(parents=True, exist_ok=True)
            (d / "status.json").write_text(json.dumps({"estado": "iniciando", "modo": "saci"}))
            with JOBS_LOCK:
                JOBS[job_id]["log"] += f"Job builder: {bjob}\n"
            iso_builder.lock.acquire()
            iso_builder.build("saci", bjob)
            sha_txt = (iso_builder.OUT / "saci.sha256").read_text(encoding="utf-8").strip()
            with JOBS_LOCK:
                JOBS[job_id]["log"] += f"\nISO gerada com sucesso!\nSHA-256: {sha_txt}\n"
                JOBS[job_id]["status"] = "done"
        except Exception as exc:
            with JOBS_LOCK:
                JOBS[job_id]["log"] += f"\nERRO: {exc}\n"
                JOBS[job_id]["status"] = "error"

    threading.Thread(target=worker, daemon=True).start()
    return {"job_id": job_id}


@app.get("/api/studio/usb/devices")
def list_usb_devices():
    raw = subprocess.check_output(
        ["lsblk", "-J", "-o", "NAME,TRAN,RM,SIZE,LABEL,FSTYPE,MOUNTPOINT,MODEL"],
        text=True,
    )
    data = json.loads(raw)
    usb_parts = []
    for dev in data.get("blockdevices", []):
        is_usb = dev.get("tran") == "usb" or bool(dev.get("rm"))
        if not is_usb:
            continue
        model = dev.get("model") or "USB Drive"
        for ch in dev.get("children", []) or []:
            if ch.get("fstype") in ("exfat", "vfat", "ntfs", "ext4"):
                usb_parts.append({
                    "device": "/dev/" + ch["name"],
                    "label": ch.get("label") or ch["name"],
                    "fstype": ch.get("fstype"),
                    "size": ch.get("size"),
                    "mountpoint": ch.get("mountpoint") or "",
                    "model": model.strip(),
                })
    return {"devices": usb_parts}


class UsbCopyReq(BaseModel):
    device: str
    filename: str = "Tribo-OS.iso"


@app.post("/api/studio/usb/copy")
def copy_iso_to_usb(req: UsbCopyReq):
    if not re.fullmatch(r"/dev/sd[a-z][0-9]+", req.device):
        raise HTTPException(400, "Dispositivo USB inválido.")
    iso = BUILDER_DIR / "saidas" / "saci.iso"
    if not iso.is_file():
        raise HTTPException(404, "Gere a ISO primeiro antes de copiar para o pendrive.")

    job_id = "usb-" + uuid.uuid4().hex[:8]
    with JOBS_LOCK:
        JOBS[job_id] = {"id": job_id, "type": "usb", "status": "running", "log": f"Preparando cópia para {req.device}...\n"}

    def worker():
        mounted_by_us = False
        mnt = ""
        try:
            # Verifica se já está montado
            out = subprocess.check_output(["lsblk", "-no", "MOUNTPOINT", req.device], text=True).strip()
            if out:
                mnt = out.splitlines()[0]
            else:
                res = subprocess.run(["udisksctl", "mount", "-b", req.device], capture_output=True, text=True, check=True)
                m = re.search(r"at\s+(.+?)\.?$", res.stdout.strip())
                if not m:
                    raise RuntimeError(f"Não foi possível detectar ponto de montagem: {res.stdout}")
                mnt = m.group(1).strip()
                mounted_by_us = True

            dest = Path(mnt) / req.filename
            with JOBS_LOCK:
                JOBS[job_id]["log"] += f"Montado em: {mnt}\nCopiando {iso.name} -> {dest}...\n"
            shutil.copy2(iso, dest)
            subprocess.run(["sync"], check=True)

            with JOBS_LOCK:
                JOBS[job_id]["log"] += "Cópia concluída. Verificando SHA-256...\n"
            src_sha = subprocess.check_output(["sha256sum", str(iso)], text=True).split()[0]
            dst_sha = subprocess.check_output(["sha256sum", str(dest)], text=True).split()[0]
            if src_sha != dst_sha:
                raise RuntimeError(f"Divergência SHA-256! origem={src_sha} destino={dst_sha}")

            with JOBS_LOCK:
                JOBS[job_id]["log"] += f"SHA-256 validado: {dst_sha}\nDesmontando {req.device} com segurança...\n"
            subprocess.run(["udisksctl", "unmount", "-b", req.device], capture_output=True, text=True)
            with JOBS_LOCK:
                JOBS[job_id]["log"] += "Pronto! Pode remover o pendrive com segurança.\n"
                JOBS[job_id]["status"] = "done"
        except Exception as exc:
            with JOBS_LOCK:
                JOBS[job_id]["log"] += f"\nERRO: {exc}\n"
                JOBS[job_id]["status"] = "error"
            if mounted_by_us:
                subprocess.run(["udisksctl", "unmount", "-b", req.device], capture_output=True, text=True)

    threading.Thread(target=worker, daemon=True).start()
    return {"job_id": job_id}


@app.get("/api/studio/jobs/{job_id}")
def get_job(job_id: str):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job:
        raise HTTPException(404)
    return job


# ---------------- 6. Testador de ISO em VM QEMU (HD Virtual 80 GB + UEFI) ----------------
VM_DISK = BUILDER_DIR / "saidas" / "tribo-test-disk.qcow2"
VM_OVMF_VARS = BUILDER_DIR / "saidas" / "tribo-test-ovmf-vars.fd"
VM_PROC: subprocess.Popen | None = None
VM_LOCK = threading.Lock()


def _ensure_vm_disk(disk_gb: int = 80):
    VM_DISK.parent.mkdir(parents=True, exist_ok=True)
    if not VM_DISK.is_file():
        subprocess.run(["qemu-img", "create", "-f", "qcow2", str(VM_DISK), f"{disk_gb}G"], check=True)
    if not VM_OVMF_VARS.is_file():
        src_vars = Path("/usr/share/OVMF/OVMF_VARS_4M.fd")
        if src_vars.is_file():
            shutil.copy2(src_vars, VM_OVMF_VARS)


@app.get("/api/studio/vm/status")
def vm_status():
    global VM_PROC
    with VM_LOCK:
        running = VM_PROC is not None and VM_PROC.poll() is None
        if not running:
            VM_PROC = None
    return {
        "running": running,
        "disk_exists": VM_DISK.is_file(),
        "disk_mb": round(VM_DISK.stat().st_size / (1024 * 1024), 1) if VM_DISK.is_file() else 0,
        "disk_path": str(VM_DISK),
    }


class VmStartReq(BaseModel):
    mode: str = "iso"  # "iso" ou "disk"
    ram_mb: int = 4096
    disk_gb: int = 80


@app.post("/api/studio/vm/start")
def vm_start(req: VmStartReq):
    global VM_PROC
    iso = BUILDER_DIR / "saidas" / "tribo-os.iso"
    if not iso.is_file():
        iso = BUILDER_DIR / "saidas" / "saci.iso"
    if req.mode == "iso" and not iso.is_file():
        raise HTTPException(404, "tribo-os.iso ainda não foi gerada. Gere a ISO primeiro.")
    with VM_LOCK:
        if VM_PROC is not None and VM_PROC.poll() is None:
            raise HTTPException(409, "A VM QEMU já está em execução.")
        _ensure_vm_disk(max(40, min(250, req.disk_gb)))
        ovmf_code = Path("/usr/share/OVMF/OVMF_CODE_4M.fd")
        cmd = [
            "qemu-system-x86_64",
            "-machine", "q35,accel=kvm",
            "-cpu", "host",
            "-smp", "4",
            "-m", str(max(2048, min(16384, req.ram_mb))),
            "-vga", "virtio",
            "-display", "gtk,gl=off",
            "-drive", f"file={VM_DISK},if=virtio,format=qcow2",
            "-netdev", "user,id=net0,hostfwd=tcp:127.0.0.1:18000-:8000,hostfwd=tcp:127.0.0.1:18443-:8443,hostfwd=tcp:127.0.0.1:18022-:22",
            "-device", "virtio-net-pci,netdev=net0",
            "-usb", "-device", "usb-tablet",
        ]
        if ovmf_code.is_file() and VM_OVMF_VARS.is_file():
            cmd += [
                "-drive", f"if=pflash,format=raw,readonly=on,file={ovmf_code}",
                "-drive", f"if=pflash,format=raw,file={VM_OVMF_VARS}",
            ]
        if req.mode == "iso":
            cmd += ["-cdrom", str(iso), "-boot", "d"]
        else:
            cmd += ["-boot", "c"]
        env = {**os.environ}
        env.setdefault("DISPLAY", ":0")
        VM_PROC = subprocess.Popen(cmd, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return {"ok": True, "pid": VM_PROC.pid, "mode": req.mode, "web_forward": "http://127.0.0.1:18000"}


@app.post("/api/studio/vm/stop")
def vm_stop():
    global VM_PROC
    with VM_LOCK:
        if VM_PROC is not None and VM_PROC.poll() is None:
            VM_PROC.terminate()
            try:
                VM_PROC.wait(timeout=5)
            except subprocess.TimeoutExpired:
                VM_PROC.kill()
        VM_PROC = None
    return {"ok": True}


@app.post("/api/studio/vm/reset-disk")
def vm_reset_disk():
    global VM_PROC
    with VM_LOCK:
        if VM_PROC is not None and VM_PROC.poll() is None:
            raise HTTPException(409, "Encerre a VM antes de zerar o disco virtual.")
        VM_DISK.unlink(missing_ok=True)
        VM_OVMF_VARS.unlink(missing_ok=True)
        _ensure_vm_disk(80)
    return {"ok": True, "disk_path": str(VM_DISK), "size_gb": 80}


def _studio_workspace_root() -> Path:
    ws = Path.home() / "Workspace"
    return ws if ws.is_dir() else Path.home()


def _studio_workspace_resolve(rel: str) -> Path:
    root = _studio_workspace_root().resolve()
    clean = str(rel or "").strip().lstrip("/")
    target = (root / clean).resolve() if clean else root
    if target != root and root not in target.parents:
        raise HTTPException(403, "Caminho fora do Workspace.")
    return target


@app.get("/api/studio/workspace/pastas")
def studio_workspace_list(path: str = ""):
    target = _studio_workspace_resolve(path)
    if not target.is_dir():
        target = _studio_workspace_root().resolve()
    root = _studio_workspace_root().resolve()
    rows = []
    try:
        for child in sorted(target.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower())):
            if child.name.startswith("."):
                continue
            try:
                st = child.stat()
            except OSError:
                continue
            rel = str(child.resolve().relative_to(root)).replace("\\", "/")
            rows.append({
                "name": child.name,
                "path": rel,
                "type": "dir" if child.is_dir() else "file",
                "size": 0 if child.is_dir() else st.st_size,
                "mtime": "",
            })
    except OSError as exc:
        raise HTTPException(500, str(exc))
    return rows


@app.get("/api/studio/workspace/conteudo")
def studio_workspace_content(path: str):
    import base64
    import mimetypes
    target = _studio_workspace_resolve(path)
    if not target.is_file():
        raise HTTPException(404, "Arquivo não encontrado.")
    if target.stat().st_size > 8 * 1024 * 1024:
        raise HTTPException(413, "Arquivo excede 8 MiB.")
    raw = target.read_bytes()
    mime, _ = mimetypes.guess_type(target.name)
    if mime and (mime.startswith("image/") or mime.startswith("video/") or mime.startswith("audio/") or mime == "application/pdf"):
        return {"src": f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}", "content": ""}
    try:
        return {"content": raw.decode("utf-8"), "src": None}
    except UnicodeDecodeError:
        m = mime or "application/octet-stream"
        return {"src": f"data:{m};base64,{base64.b64encode(raw).decode('ascii')}", "content": ""}
