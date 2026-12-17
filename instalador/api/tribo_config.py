"""Configuração centralizada de caminhos do sistema (/usr/tribo).

Alterar TRIBO_ROOT (ou DISTRO_ROOT) muda o diretório raiz de toda a distribuição
em um único ponto, sem depender de nomes históricos espalhados no código.
"""
import os
from pathlib import Path

DISTRO_ROOT = Path(os.environ.get("TRIBO_ROOT", "/usr/tribo"))
LEGACY_CORE = Path("/usr/local/share/saci-installer")
LEGACY_APPS = Path("/var/db/saci-webapps")
LEGACY_LIBS = Path("/usr/local/share/tribo/libs")

CORE_DIR = DISTRO_ROOT / "core" if (DISTRO_ROOT / "core").is_dir() else Path(__file__).resolve().parent
FRONTEND_DIR = DISTRO_ROOT / "frontend" if (DISTRO_ROOT / "frontend").is_dir() else CORE_DIR / "ui"
APPS_DIR = DISTRO_ROOT / "apps" if (DISTRO_ROOT / "apps").is_dir() else LEGACY_APPS
SERVICES_DIR = DISTRO_ROOT / "services" if (DISTRO_ROOT / "services").is_dir() else CORE_DIR
LIBS_DIR = FRONTEND_DIR / "libs" if (FRONTEND_DIR / "libs").is_dir() else LEGACY_LIBS
LOGS_DIR = Path("/var/log/tribo-apps")
ROUTES_DIR = CORE_DIR / "routes"
