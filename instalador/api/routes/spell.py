"""Corretor ortográfico multilíngue do Tribo OS (/api/paje/spell) via Hunspell."""
from __future__ import annotations

import pwd
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/api/paje/spell")

DICT_DIRS = (
    Path("/usr/local/share/hunspell"),
    Path("/usr/local/share/myspell"),
    Path("/usr/share/hunspell"),
    Path("/usr/share/myspell/dicts"),
)

LANG_LABELS = {
    "pt_BR": "Português (Brasil)",
    "pt_PT": "Português (Portugal)",
    "en_US": "English (US)",
    "en_GB": "English (UK)",
    "es_ES": "Español (España)",
    "es_MX": "Español (México)",
    "fr_FR": "Français",
    "de_DE": "Deutsch",
    "it_IT": "Italiano",
}

CODE_FENCE_RE = re.compile(r"```[\s\S]*?```", re.MULTILINE)
INLINE_CODE_RE = re.compile(r"`[^`\n]+`")
URL_RE = re.compile(r"https?://\S+", re.IGNORECASE)
SAFE_DICT_RE = re.compile(r"^[a-zA-Z]{2,3}(?:_[a-zA-Z]{2,4})?$")


def _personal_dict_path() -> Path:
    account_file = Path("/etc/saci-session-user")
    if account_file.is_file():
        try:
            user = account_file.read_text().strip()
            home = Path(pwd.getpwnam(user).pw_dir)
            d = home / ".local/share/paje"
            d.mkdir(parents=True, exist_ok=True)
            return d / "personal-dict.txt"
        except Exception:
            pass
    d = Path.home() / ".local/share/paje"
    d.mkdir(parents=True, exist_ok=True)
    return d / "personal-dict.txt"


def _load_personal_words() -> set[str]:
    p = _personal_dict_path()
    if not p.is_file():
        return set()
    try:
        return {line.strip().lower() for line in p.read_text(encoding="utf-8").splitlines() if line.strip()}
    except Exception:
        return set()


def _discover_dictionaries() -> list[dict[str, str]]:
    found: dict[str, Path] = {}
    for d in DICT_DIRS:
        if not d.is_dir():
            continue
        for dic in sorted(d.glob("*.dic")):
            if dic.is_symlink():
                continue
            name = dic.stem
            if not SAFE_DICT_RE.match(name):
                continue
            if dic.with_suffix(".aff").is_file() and name not in found:
                found[name] = dic
    # Prioriza os idiomas mais usados no topo
    priority = ["pt_BR", "en_US", "es_ES", "fr_FR", "de_DE", "it_IT", "pt_PT", "en_GB"]
    ordered = sorted(
        found.keys(),
        key=lambda k: (priority.index(k) if k in priority else 999, k),
    )
    return [{"id": k, "label": LANG_LABELS.get(k, k.replace("_", " "))} for k in ordered]


def _mask_markdown(text: str) -> str:
    """Substitui blocos de código e URLs por espaços preservando quebras de linha e colunas."""
    def _blank(m: re.Match[str]) -> str:
        return re.sub(r"[^\n]", " ", m.group(0))

    masked = CODE_FENCE_RE.sub(_blank, text)
    masked = INLINE_CODE_RE.sub(_blank, masked)
    masked = URL_RE.sub(_blank, masked)
    return masked


class SpellCheckBody(BaseModel):
    text: str = ""
    languages: list[str] = []


class LearnWordBody(BaseModel):
    word: str = ""


@router.get("/languages")
def list_languages() -> dict[str, Any]:
    dicts = _discover_dictionaries()
    ids = [d["id"] for d in dicts]
    default = "pt_BR" if "pt_BR" in ids else ("en_US" if "en_US" in ids else (ids[0] if ids else ""))
    return {
        "available": bool(shutil.which("hunspell") and dicts),
        "languages": dicts,
        "default": default,
    }


@router.post("/learn")
def learn_word(body: LearnWordBody) -> dict[str, Any]:
    word = (body.word or "").strip()
    if not word or len(word) > 64 or "\n" in word or " " in word:
        raise HTTPException(400, "Palavra inválida.")
    p = _personal_dict_path()
    words = _load_personal_words()
    if word.lower() not in words:
        with p.open("a", encoding="utf-8") as fh:
            fh.write(word + "\n")
    return {"ok": True, "word": word}


@router.post("/check")
def check_spelling(body: SpellCheckBody) -> dict[str, Any]:
    text = body.text or ""
    if not text.strip():
        return {"issues": [], "languages": []}
    if len(text) > 60_000:
        text = text[:60_000]

    hunspell_bin = shutil.which("hunspell")
    available = {d["id"] for d in _discover_dictionaries()}
    if not hunspell_bin or not available:
        return {"issues": [], "languages": [], "available": False}

    langs = [l for l in (body.languages or []) if l in available]
    if not langs:
        langs = ["pt_BR"] if "pt_BR" in available else ([next(iter(available))])
    # Limita a 6 idiomas simultâneos por performance
    langs = langs[:6]

    personal = _load_personal_words()
    masked = _mask_markdown(text)
    lines = masked.splitlines()
    # Prefixa cada linha com '^' (modo terse/pipe do hunspell) para escapar comandos
    pipe_input = "\n".join("^" + line for line in lines) + "\n"

    try:
        proc = subprocess.run(
            [hunspell_bin, "-a", "-i", "utf-8", "-d", ",".join(langs)],
            input=pipe_input,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=4,
        )
    except Exception as exc:
        return {"issues": [], "languages": langs, "error": str(exc)}

    issues: list[dict[str, Any]] = []
    line_idx = 0  # 1-based após cabeçalho
    first_header = True
    for raw in proc.stdout.splitlines():
        if first_header:
            first_header = False
            line_idx = 1
            continue
        if raw == "":
            line_idx += 1
            continue
        if raw.startswith(("& ", "# ")):
            # & word count offset: sug1, sug2, ...
            # # word offset
            try:
                if raw.startswith("& "):
                    head, _, sug_part = raw[2:].partition(": ")
                    parts = head.split()
                    word = parts[0]
                    offset = int(parts[2]) - 1  # -1 pelo prefixo '^'
                    suggestions = [s.strip() for s in sug_part.split(",") if s.strip()][:8]
                else:
                    parts = raw[2:].split()
                    word = parts[0]
                    offset = int(parts[1]) - 1
                    suggestions = []
            except Exception:
                continue

            if not word or len(word) < 2 or word.lower() in personal:
                continue
            if word.isupper() and len(word) <= 5:
                continue
            start_col = max(1, offset + 1)
            end_col = start_col + len(word)
            issues.append({
                "word": word,
                "line": line_idx,
                "startCol": start_col,
                "endCol": end_col,
                "suggestions": suggestions,
            })
            if len(issues) >= 200:
                break

    return {"issues": issues, "languages": langs, "available": True}
