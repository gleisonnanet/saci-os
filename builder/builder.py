"""Assistente local para a mídia de demonstração FreeBSD/amd64 (BIOS)."""
import fcntl
import hashlib
import json
import os
import re
import shutil
import sqlite3
import subprocess
import tempfile
import threading
import uuid
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, PlainTextResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).resolve().parent
# Pasta com os downloads oficiais (references/ e a ISO bootonly). Ver laboratorio/.
LAB = Path(os.environ.get("SACI_LAB", ROOT.parent.parent / "freebsd-minimal"))
REPO = ROOT.parent
INST = REPO / "instalador"
ED = ROOT / "edicoes/demonstracao"
OUT = ROOT / "saidas"
TEST_DISK = LAB.parent / "saci-teste.qcow2"
RUN = ROOT / "execucoes"
CACHE = ROOT / "cache"
PROFILE = json.loads((ED / "perfil.json").read_text())
VERSION = PROFILE["versao"]
ISO = f"FreeBSD-{VERSION}-amd64-bootonly.iso"
CHECK = f"CHECKSUM.SHA256-FreeBSD-{VERSION}-amd64"
MEDIA = f"https://download.freebsd.org/releases/ISO-IMAGES/{VERSION.split('-')[0]}"
DIST = f"https://download.freebsd.org/releases/amd64/{VERSION}"
# ISO de quiosque usada como base (pacotes Xorg, Firefox e Python já instalados).
BASELINE = Path(os.environ.get("SACI_BASELINE_ISO", LAB / "shared/iso-remaster-test/Saci-OS-Instalacao-CSS-Quiosque.iso"))
app = FastAPI(docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
lock = threading.Lock()


def sha(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def cmd(*args, log=None):
    return subprocess.run(list(map(str, args)), check=True, stdout=log, stderr=subprocess.STDOUT)


def official_efi_image(iso, destination):
    """Extract the EFI El Torito payload from the already verified release ISO."""
    report = subprocess.run(["xorriso", "-indev", str(iso), "-report_el_torito", "plain"],
                            capture_output=True, text=True, check=True)
    match = re.search(r"El Torito boot img\s*:\s*\d+\s+UEFI\s+y\s+none\s+\S+\s+\S+\s+(\d+)\s+(\d+)", report.stdout)
    if not match:
        raise ValueError("Imagem EFI oficial não encontrada")
    sectors, lba = map(int, match.groups())
    if not 0 < sectors <= 65535 or lba * 2048 + sectors * 512 > iso.stat().st_size:
        raise ValueError("Imagem EFI oficial inválida")
    with iso.open("rb") as stream:
        stream.seek(lba * 2048)
        destination.write_bytes(stream.read(sectors * 512))
    return destination


def prepare():
    directory = CACHE / VERSION
    directory.mkdir(exist_ok=True)
    def obtain(name, local, url, digest):
        target = directory / name
        if target.exists() and sha(target) == digest:
            return target
        with tempfile.NamedTemporaryFile(dir=directory, delete=False) as tmp:
            part = Path(tmp.name)
        try:
            if local.is_file() and sha(local) == digest:
                shutil.copyfile(local, part)
            else:
                cmd("curl", "-fsSL", "--retry", "2", "-o", part, f"{url}/{name}")
            if sha(part) != digest:
                raise ValueError(f"SHA-256 divergente em {name}")
            part.replace(target)
        finally:
            part.unlink(missing_ok=True)
        return target

    obtain(CHECK, LAB / CHECK, MEDIA, PROFILE["checksum"])
    obtain("MANIFEST", LAB / "references" / f"MANIFEST-{VERSION}-amd64", DIST, PROFILE["manifesto"])
    checks = (directory / CHECK).read_text()
    expected = re.search(r"SHA256 \(" + re.escape(ISO) + r"\) = ([0-9a-f]{64})", checks)[1]
    files = {ISO: (LAB / ISO, MEDIA, expected)}
    for line in (directory / "MANIFEST").read_text().splitlines():
        name, digest, *_ = line.split()
        if name in ("base.txz", "kernel.txz"):
            files[name] = (LAB / "references" / name, DIST, digest)
    if len(files) != 3:
        raise ValueError("Manifesto incompleto")
    for name, (local, url, digest) in files.items():
        obtain(name, local, url, digest)
    return directory


def package_registry(src, work, log):
    # Replay the source database and any committed WAL in writable staging.
    raw = work / "pkg"
    cmd("xorriso", "-osirrox", "on", "-indev", src, "-extract", "/var/db/pkg", raw, log=log)
    db = raw / "local.sqlite"
    snapshot = work / "pkg-registry.sqlite"
    with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True) as source, sqlite3.connect(snapshot) as dest:
        source.backup(dest)
        dest.execute("PRAGMA journal_mode=DELETE")
        if dest.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
            raise ValueError("Registro de pacotes inconsistente")
        # The upstream kiosk includes the unused Openbox desktop sessions.
        dest.execute("PRAGMA foreign_keys=ON")
        if dest.execute("SELECT 1 FROM deps WHERE name='openbox' LIMIT 1").fetchone():
            raise ValueError("A base passou a depender do Openbox")
        removed = [row[0] for row in dest.execute(
            "SELECT path FROM files JOIN packages ON packages.id=files.package_id WHERE name='openbox'")]
        if any(not name.startswith('/usr/local/') or '..' in Path(name).parts for name in removed):
            raise ValueError("Caminho inesperado no pacote Openbox")
        dest.execute("DELETE FROM packages WHERE name='openbox'")
        dest.commit()
        count = dest.execute("SELECT count(*) FROM packages").fetchone()[0]
        if not count:
            raise ValueError("Registro de pacotes vazio")
        print(f"Registro SQLite validado: {count} pacotes", file=log)
    return snapshot, removed


def build(mode, job):
    path = RUN / job
    build_lock = None
    partial = None
    try:
        build_lock = (OUT / ".build.lock").open("a")
        fcntl.flock(build_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        partial = OUT / f".{mode}.part"
        partial.unlink(missing_ok=True)
        with (path / "build.log").open("w", buffering=1) as log:
            print("Verificando mídia e conjuntos oficiais", file=log)
            cache = prepare()
            src = cache / ISO
            if mode == "saci":
                if sha(BASELINE) != PROFILE["baseline"]:
                    raise ValueError("A mídia de demonstração diverge da referência validada")
                src = BASELINE
            edition = {"versao": VERSION, "perfil": mode, "arquitetura": "amd64", "boot": "BIOS+UEFI"}
            config = path / "edicao.json"
            config.write_text(json.dumps(edition, indent=2))
            args = ["xorriso", "-abort_on", "FAILURE", "-indev", src, "-outdev", partial,
                    "-map", config, "/paje/edicao.json", "-map", ED/"config", "/paje/config",
                    "-map", ED/"apps", "/paje/apps"]
            if mode == "saci":
                cmd("python3", ROOT/"preparar-renderizacao.py", log=log)
                cmd("python3", ROOT/"preparar-video.py", log=log)
                # Os arquivos do Saci vêm deste repositório e substituem os da ISO base.
                runtime = "/usr/local/share/saci-installer/"
                # Mapeia automaticamente todos os arquivos do núcleo em instalador/api/
                api_mapped = []
                for item in sorted((INST / "api").iterdir()):
                    if item.name in {"__pycache__", "saci_files"}:
                        continue
                    if item.is_file() and item.suffix in (".py", ".json", ".c"):
                        api_mapped.append((item, runtime + item.name))
                    elif item.is_dir():
                        api_mapped.append((item, runtime + item.name))
                mapped = [
                    (INST/"sistema/loader.conf.midia", "/boot/loader.conf"),
                    (INST/"sistema/rc.conf.midia", "/etc/rc.conf"),
                    (INST/"sistema/resolvconf.midia.conf", "/etc/resolvconf.conf"),
                    (REPO/"boot/rc-silent.sh", "/etc/tribo-rc-silent.sh"),
                    (REPO/"marca/gfx-saci.lua", "/boot/lua/gfx-saci.lua"),
                    (REPO/"boot/images", "/boot/images/tribo"),
                    (REPO/"boot/gfx-tribo.lua", "/boot/lua/gfx-tribo.lua"),
                    (REPO/"boot/tribo.lua", "/boot/lua/tribo.lua"),
                    (REPO/"boot/local.lua", "/boot/lua/local.lua"),
                    (REPO/"boot/boot_ready.py", runtime + "boot_ready.py"),
                    (REPO/"boot/splash.py", runtime + "tribo-splash.py"),
                    (REPO/"boot/xorg-kms.conf", runtime + "xorg-kms.conf"),
                    (REPO/"boot/xorg-bios.conf", runtime + "xorg-bios.conf"),
                    (REPO/"boot/xorg-uefi.conf", runtime + "xorg-uefi.conf"),
                    (REPO/"boot/loader.conf", "/boot/tribo-loader.conf"),
                    *[(package, "/usr/freebsd-dist/"+package.name) for package in sorted((INST/"pacotes").glob("*.pkg"))],
                    *api_mapped,
                    (INST/"sistema/tribo_lan", runtime + "tribo_lan.rc"),
                    (INST/"sistema/tribo_code", runtime + "tribo_code.rc"),
                    (INST/"sistema/tribo_ai", runtime + "tribo_ai.rc"),
                    (INST/"sistema/tribo_lfm2", runtime + "tribo_lfm2.rc"),
                    (INST/"sistema/tribo_caderno", runtime + "tribo_caderno.rc"),
                    (INST/"sistema/tribo.service", runtime + "tribo.service"),
                    (INST/"sistema/tribo-services.sh", runtime + "tribo-services.sh"),
                    (INST/"quiosque/paje.cfg", "/usr/local/lib/firefox/paje.cfg"),
                    (INST/"quiosque/capture", "/usr/local/lib/firefox/tribo-capture"),
                    (INST/"quiosque/paje-prefs.js", "/usr/local/lib/firefox/defaults/pref/paje-prefs.js"),
                    (INST/"grafico", runtime + "grafico"),
                    (INST/"ports.sqlite", runtime + "ports.sqlite"),
                    (INST/"runtime/python312/_sqlite3.cpython-312.so", "/usr/local/lib/python3.12/site-packages/_sqlite3.cpython-312.so"),
                    (INST/"runtime/python312/PSFL", "/usr/local/share/licenses/saci-python-sqlite/PSFL"),
                    (INST/"sistema/saci-xsession.sh", runtime + "saci-xsession.sh"),
                    (INST/"sistema/tribo-xorg-recovery.sh", runtime + "tribo-xorg-recovery.sh"),
                    (REPO/"web", runtime + "ui"),
                    (INST/"sistema/saci-boot-kiosk.sh", "/usr/local/sbin/saci-boot-kiosk.sh"),
                    (INST/"sistema/saci-install-lab.sh", "/usr/local/sbin/saci-install-lab"),
                    (INST/"sistema/tribo-new-app", "/usr/local/bin/tribo-new-app"),
                    (INST/"sistema/tribo-guard/tribo-guard", "/usr/local/bin/tribo-guard"),
                    (INST/"sistema/tribo-guard/tribo_guard.c", "/usr/local/share/tribo-guard/tribo_guard.c"),
                    (INST/"sistema/saci_kiosk", "/etc/rc.d/saci_kiosk"),
                    (INST/"sistema/70-paje-qemu.conf", "/usr/local/etc/X11/xorg.conf.d/70-paje-qemu.conf"),
                ]
                from libs_tribo import bundle
                libraries = bundle()
                mapped.extend((file, '/usr/freebsd-dist/'+file.name) for file in libraries)
                for source_file, destination in mapped:
                    args.extend(["-map", source_file, destination])
                # Start with an empty app tree even when the source ISO includes demos.
                args.extend(["-rm_r", runtime + "ui/app", "--",
                             "-mkdir", runtime + "ui/app/paje", "--",
                             "-map", REPO/"web/app/paje/login", runtime + "ui/app/paje/login",
                             "-map", REPO/"web/app/paje/icons", runtime + "ui/app/paje/icons",
                             "-map", REPO/"web/app/paje/vendor", runtime + "ui/app/paje/vendor",
                             "-map", INST/"grafico/terminal/vendor/vs", runtime + "ui/paje-ui/vendor/vs",
                             "-map", INST/"api/routes", runtime + "routes",
                             "-rm_r", runtime + "ui/filemanager", "--",
                             "-rm", runtime + "ui/paje-ui/index.html", "--"])
                # A ISO base de laboratório traz a chave SSH do autor; a mídia gerada não.
                args.extend(["-rm", runtime + "developer.pub", "--",
                             "-rm_r", runtime + "__pycache__", "--"])
                for _, destination in mapped:
                    args.extend(["-chown_r", "0", destination, "--", "-chgrp_r", "0", destination, "--",
                                 "-chmod_r", "go-w", destination, "--"])
            for name in ("MANIFEST", "base.txz", "kernel.txz"):
                args.extend(["-map", cache/name, "/usr/freebsd-dist/"+name])
            # Mídia óptica com carregadores oficiais BIOS e UEFI.
            with tempfile.TemporaryDirectory(dir=path) as tmp:
                verify = Path(tmp)
                if mode == "saci":
                    args.extend(["-rm_r", runtime+"ui/loja", "/paje/apps", "--", "-mkdir", "/paje/apps", "--"])
                    args.extend(["-rm_r", runtime+"grafico/terminal", "--"])
                    for asset in ("index.html", "app.js", "style.css", "timezones-data.js", "world-map.svg"):
                        args.extend(["-rm", runtime+"ui/"+asset, "--"])
                    args.extend(["-chown_r","0",runtime,"/paje/apps","--",
                                 "-chgrp_r","0",runtime,"/paje/apps","--",
                                 "-chmod_r","go-w",runtime,"/paje/apps","--"])
                    video = verify/"video"
                    video.mkdir()
                    video_source = INST/"pacotes-video"
                    video_manifest = json.loads((video_source/"manifest.json").read_text())
                    video_manifest["packages"] = {
                        name: item for name, item in video_manifest["packages"].items() if "nvidia" not in name
                    }
                    for name, item in video_manifest["packages"].items():
                        if any("nvidia" in dep for dep in item["deps"]):
                            raise ValueError(f"Pacote de vídeo depende da NVIDIA: {name}")
                        os.link(video_source/(name+".pkg"), video/(name+".pkg"))
                    (video/"manifest.json").write_text(json.dumps(video_manifest))
                    args.extend(["-map", video, "/usr/freebsd-dist/video"])
                    native_images = verify / "tribo-native-images"
                    cmd("python3", REPO/"boot/prepare_images.py", REPO/"boot/images", native_images, log=log)
                    args.extend(["-map", native_images, "/boot/images/tribo/native"])
                    menu_images = verify / "tribo-menu-images"
                    cmd("python3", REPO/"boot/prepare_menu.py", REPO/"boot/images/menu.png", menu_images, log=log)
                    args.extend(["-map", menu_images, "/boot/images/tribo/menu"])
                    video_images = verify / "tribo-video"
                    cmd("python3", REPO/"boot/prepare_video.py", REPO/"boot/images", video_images, log=log)
                    if any(video_images.iterdir()):
                        args.extend(["-map", video_images, "/boot/images/tribo/video"])
                    registry, removed = package_registry(src, verify, log)
                    if removed:
                        args.extend(["-rm", *removed, "--", "-rm_r", "/usr/local/etc/xdg/openbox",
                                     "/usr/local/include/openbox", "/usr/local/share/doc/openbox", "--"])
                    # Enxugamento seguro da ISO (~2.3 GB economizados sem tocar em bibliotecas .so de runtime):
                    # remove compiladores/headers/docs estáticos da ISO Live (preserva 100% dos .so do Mesa/Xorg/Firefox/Python).
                    args.extend([
                        "-rm_r",
                        "/usr/local/llvm19/bin",
                        "/usr/local/llvm19/include",
                        "/usr/local/share/doc",
                        "/usr/local/share/gtk-doc",
                        "/usr/local/include/boost",
                        "/usr/local/libexec/gcc14",
                        "/usr/local/lib/gcc14",
                        "/usr/local/lib32/gcc14",
                        "--",
                        "-find", "/usr/local/llvm19/lib", "-name", "*.a", "-exec", "rm", "--",
                        "-find", "/usr/local/lib", "-maxdepth", "1", "-name", "libopenblasp*.a", "-exec", "rm", "--",
                    ])
                    for sidecar in ("local.sqlite-shm", "local.sqlite-wal"):
                        if (verify/"pkg"/sidecar).exists():
                            args.extend(["-rm", "/var/db/pkg/"+sidecar, "--"])
                    args.extend(["-map", registry, "/var/db/pkg/local.sqlite",
                                 "-map", INST/"sistema/xinitrc", "/usr/local/etc/X11/xinit/xinitrc"])
                    args.extend(["-map", registry, "/usr/freebsd-dist/pkg-registry.sqlite"])
                    # The installer runs from a read-only ISO; include the small
                    # verified runtime closure for its splash and EFI X driver.
                    live = verify / "boot-live"
                    live.mkdir()
                    live_names = {"xrandr", "xf86-video-scfb", "tcl86", "tk86", "py312-tkinter",
                                  "libyuv", "libavif", "libimagequant", "libraqm",
                                  "py312-olefile", "py312-pillow"}
                    manifest = json.loads((INST / "pacotes-graficos/manifest.json").read_text())
                    optional_tools = {
                        "code-server", "clamav", "llama-cpp", "tor", "hunspell",
                        "npm-node22", "yarn-node22", "podman", "buildah", "skopeo",
                        "postgresql16-client", "redis", "gmake", "cmake",
                    }
                    rows = {row["name"]: row for row in manifest["packages"]}
                    required = set()
                    def keep_package(name):
                        if name in required or name not in rows:
                            return
                        required.add(name)
                        metadata = json.loads(subprocess.check_output([
                            "tar", "-xOf", str(INST/"pacotes-graficos"/rows[name]["file"]), "+COMPACT_MANIFEST"
                        ]))
                        for dependency in metadata.get("deps", {}):
                            keep_package(dependency)
                    for name in (set(manifest["roots"]) - optional_tools) | live_names:
                        keep_package(name)
                    if required & optional_tools:
                        raise ValueError("Pacote opcional exigido pelo ambiente-base: "+", ".join(sorted(required & optional_tools)))
                    manifest["packages"] = [row for row in manifest["packages"] if row["name"] in required]
                    for key in ("roots", "resolved_roots"):
                        manifest[key] = [name for name in manifest[key] if name in required]
                    print(f"{len(required)} pacotes para o ambiente-base; aplicativos obtidos da Loja", file=log)
                    graphical = verify/"graphical"
                    graphical.mkdir()
                    (graphical/"manifest.json").write_text(json.dumps(manifest))
                    for row in manifest["packages"]:
                        os.link(INST/"pacotes-graficos"/row["file"], graphical/row["file"])
                    args.extend(["-map", graphical, "/usr/freebsd-dist/graphical"])
                    selected = {row["name"]: row for row in manifest["packages"] if row["name"] in live_names}
                    if set(selected) != live_names:
                        raise ValueError("Dependências da interface de boot não encontradas")
                    for row in selected.values():
                        cmd("tar", "-xf", INST / "pacotes-graficos" / row["file"],
                            "-C", live, "--wildcards", "/usr/local/*", log=log)
                    args.extend(["-map", live / "usr/local", "/usr/local"])

                efi = official_efi_image(cache / ISO, verify / "tribo-efi.img")
                args.extend(["-map", efi, "/boot/tribo-efi.img"])
                cmd(*args, "-boot_image", "any", "discard",
                    "-boot_image", "any", "system_area=/dev/zero",
                    "-append_partition", "2", "0xef", efi,
                    "-boot_image", "any", "appended_part_as=gpt",
                    "-boot_image", "any", "bin_path=/boot/cdboot",
                    "-boot_image", "any", "emul_type=no_emulation",
                    "-boot_image", "any", "next", "-boot_image", "any",
                    "efi_path=/boot/tribo-efi.img", "-commit", log=log)
                cmd("xorriso", "-osirrox", "on", "-indev", partial, "-extract",
                    "/usr/freebsd-dist", verify/"dist", "-extract", "/paje/edicao.json", verify/"edicao", log=log)
                for name in ("MANIFEST", "base.txz", "kernel.txz"):
                    if sha(cache/name) != sha(verify/"dist"/name):
                        raise ValueError(f"Falha na releitura de {name}")
                if mode == "saci" and sha(verify/"dist/pkg-registry.sqlite") != sha(registry):
                    raise ValueError("Registro de pacotes divergente após a gravação da ISO")
                if mode == "saci":
                    if (verify/"dist/webapps.tar").exists():
                        raise ValueError("A ISO contém um pacote de aplicativos")
                    tree = subprocess.check_output(
                        ["xorriso", "-indev", str(partial), "-find", runtime, "--", "-find", "/paje/apps", "--"],
                        text=True, stderr=log,
                    )
                    paths = {line.strip("'") for line in tree.splitlines()}
                    excluded = ("ui/loja", "ui/filemanager", "ui/app/saci", "ui/app/paje/configuracoes",
                                "ui/app/paje/js", "ui/app/paje/index.html", "ui/index.html", "ui/app.js",
                                "ui/style.css", "ui/timezones-data.js", "ui/world-map.svg", "grafico/terminal",
                                "painel", "saci_files")
                    if any(path.startswith('/paje/apps/') or any(
                            path == runtime+name or path.startswith(runtime+name+'/') for name in excluded)
                           for path in paths):
                        raise ValueError("A ISO contém um aplicativo que deve vir do GitHub")
                    for library in libraries:
                        if sha(library) != sha(verify/'dist'/library.name):
                            raise ValueError(f'Biblioteca divergente na ISO: {library.name}')
                    check = ['xorriso', '-osirrox', 'on', '-indev', partial]
                    files = {'main.py': INST/'api/main.py', 'tribo_web.py': INST/'api/tribo_web.py',
                             'tribo_server.py': INST/'api/tribo_server.py', 'store.py': INST/'api/store.py',
                             'tribo_config.py': INST/'api/tribo_config.py',
                             'install_github_apps.py': INST/'api/install_github_apps.py',
                             'installer_bootstrap.py': INST/'api/installer_bootstrap.py',
                             'ui/installer-bootstrap.html': REPO/'web/installer-bootstrap.html',
                             'grafico/ponte.py': INST/'grafico/ponte.py',
                             'tribo-policy.json': INST/'api/tribo-policy.json',
                             'tribo-xorg-recovery.sh': INST/'sistema/tribo-xorg-recovery.sh',
                             'tribo_loader.py': INST/'api/tribo_loader.py',
                             'tribo_runner.py': INST/'api/tribo_runner.py',
                             'tribo_caderno.py': INST/'api/tribo_caderno.py',
                             'tribo_code.rc': INST/'sistema/tribo_code',
                             'tribo_ai.rc': INST/'sistema/tribo_ai',
                             'tribo_lfm2.rc': INST/'sistema/tribo_lfm2'}
                    files.update({'ui/docs-assets/'+f.name:f for f in (REPO/'web/docs-assets').iterdir() if f.is_file()})
                    for rel, source in files.items():
                        check.extend(['-extract',runtime+rel,verify/source.name])
                    cmd(*check,log=log)
                    for source in files.values():
                        if sha(source) != sha(verify/source.name):
                            raise ValueError(f'API ou documentação divergente na ISO: {source.name}')
                    print('API, documentação offline e bibliotecas verificadas',file=log)
                    listing = subprocess.check_output(["xorriso","-indev",str(partial),"-find","/usr/local"],
                                                      stderr=log,text=True)
                    unwanted = [line for line in listing.splitlines() if
                                any(root in line for root in ("/xsessions/","/wayland-sessions/","/gnome-session/sessions/"))
                                or line.strip("'").split("/")[-1] in {"openbox","blackbox","i3","i3lock","xautolock","startplasma-x11","gnome-session-binary","xfce4-session"}]
                    if unwanted:
                        raise ValueError("Sessões externas na ISO: "+", ".join(unwanted))
                if config.read_bytes() != (verify/"edicao").read_bytes():
                    raise ValueError("Perfil divergente")
            file = OUT / f"{mode}.iso"
            digest = sha(partial)
            partial.replace(file)
            file.with_suffix(".sha256").write_text(f"{digest}  {file.name}\n")
            (path/"resultado").write_text(str(file))
    except Exception as err:
        (path/"erro").write_text(str(err))
    finally:
        if partial is not None:
            partial.unlink(missing_ok=True)
        if build_lock is not None:
            build_lock.close()
        lock.release()


@app.get("/")
def index():
    return FileResponse(ROOT/"index.html")


@app.get("/referencia/{etapa}", response_class=PlainTextResponse)
def reference(etapa: str):
    chapter = {"vm":"03-instalacao-da-vm", "ssh":"04-preparando-ambiente-ssh"}.get(etapa)
    if not chapter:
        raise HTTPException(404)
    return (ROOT.parent/"freebsd-ebook/chapters"/(chapter+".md")).read_text()


def local(request):
    if request.headers.get("x-paje") != "wizard":
        raise HTTPException(403)


@app.post("/build/{mode}")
def start(mode: str, request: Request):
    local(request)
    if mode not in ("freebsd", "saci"):
        raise HTTPException(400)
    if not lock.acquire(blocking=False):
        raise HTTPException(409, "Build em andamento")
    job = uuid.uuid4().hex[:12]
    (RUN/job).mkdir()
    threading.Thread(target=build, args=(mode, job), daemon=True).start()
    return {"id": job}


def jobdir(job):
    if not re.fullmatch("[0-9a-f]{12}", job) or not (RUN/job).is_dir():
        raise HTTPException(404)
    return RUN/job


@app.get("/estado/{job}")
def state(job: str):
    path = jobdir(job)
    def read(name):
        p = path/name
        return p.read_text(errors="replace")[-3500:] if p.exists() else ""
    return {"iso":read("resultado"), "erro":read("erro"), "log":read("build.log")}


@app.post("/teste/{job}")
def boot(job: str, request: Request):
    local(request)
    path = jobdir(job)
    if not (path/"resultado").exists():
        raise HTTPException(409, "Mídia ainda indisponível")
    edition = json.loads((path/"edicao.json").read_text())
    iso = OUT / (edition["perfil"] + ".iso")
    if not iso.is_file():
        raise HTTPException(409, "Gere a mídia deste perfil primeiro")
    with Path(str(TEST_DISK) + ".lock").open("a") as disk_lock:
        try:
            fcntl.flock(disk_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise HTTPException(409, "A VM já está em uso")
        if not TEST_DISK.exists():
            cmd("qemu-img", "create", "-f", "qcow2", TEST_DISK, "64G")
        share = LAB / "apps"
        share.mkdir(exist_ok=True)
        cmd("qemu-system-x86_64", "-virtfs", f"local,path={share},mount_tag=saciapps,security_model=none,readonly=on", "-daemonize", "-name", "Pajé · teste de mídia", "-m", "3G",
            "-smp", "2", "-machine", "q35,accel=kvm:tcg", "-drive", f"file={TEST_DISK},if=none,id=alvo,format=qcow2",
            "-device", "virtio-blk-pci,drive=alvo,serial=SACI-LAB-EMPTY",
            "-device", "virtio-vga,xres=1920,yres=1080",
            "-cdrom", iso, "-boot", "order=c,once=d", "-nic", "user,model=virtio-net-pci",
            "-device", "qemu-xhci", "-device", "usb-tablet", "-display", "gtk",
            "-monitor", f"unix:{path}/monitor,server,nowait")
    return {"ok":True}

# VM de preparação com acesso SSH exclusivamente pelo loopback do host.
GUEST = RUN / "vm-preparo"
GUEST.mkdir(parents=True, exist_ok=True)
for directory in (OUT, CACHE):
    directory.mkdir(exist_ok=True)
guest_lock = threading.Lock()
SSH_PORT = 12428


@app.post("/preparo/{action}")
def guest(action: str, request: Request, usuario: str = "usuario"):
    local(request)
    if not re.fullmatch(r"[a-z_][a-z0-9_-]{0,30}", usuario):
        raise HTTPException(400, "Nome de usuário inválido")
    with guest_lock:
        disk = GUEST/"freebsd.qcow2"
        key = GUEST/"chave"
        if not key.exists():
            cmd("ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", key)
        if action in ("instalar", "disco"):
            if action == "disco" and not disk.is_file():
                raise HTTPException(409, "Instale o FreeBSD na VM de preparo primeiro.")
            if not disk.exists():
                cmd("qemu-img", "create", "-f", "qcow2", disk, "48G")
            args = ["qemu-system-x86_64", "-daemonize", "-name", "Pajé · VM de preparo",
                    "-machine", "q35,accel=kvm:tcg", "-m", "4G", "-smp", "2",
                    "-drive", f"file={disk},format=qcow2,if=virtio",
                    "-nic", f"user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:{SSH_PORT}-:22",
                    "-display", "gtk", "-device", "qemu-xhci", "-device", "usb-tablet"]
            if action == "instalar":
                cache = prepare()
                args.extend(["-cdrom", cache/ISO, "-boot", "once=d"])
            cmd(*args)
            return {"mensagem":"Janela do QEMU aberta."}
        address = f"{usuario}@127.0.0.1"
        options = ["-p", str(SSH_PORT), "-o", f"UserKnownHostsFile={GUEST}/known_hosts",
                   "-o", "StrictHostKeyChecking=accept-new", "-o", "ConnectTimeout=6"]
        if action == "chave":
            subprocess.Popen(["x-terminal-emulator", "-e", "ssh-copy-id", "-i", str(key)+".pub",
                              *options, address], start_new_session=True)
            return {"mensagem":"Autorize a chave no terminal local."}
        ssh = ["ssh", *options, "-o", "BatchMode=yes", "-i", str(key), address]
        identity = subprocess.run([*ssh, "uname -sr"], capture_output=True, text=True)
        if identity.returncode or not identity.stdout.startswith("FreeBSD "+VERSION):
            raise HTTPException(409, "Confira a versão do FreeBSD, o serviço SSH, o usuário e a chave.")
        if action == "verificar":
            return {"mensagem":identity.stdout.strip()}
        if action != "enviar":
            raise HTTPException(404)
        # Publica uma edição completa em um diretório novo e privado do usuário.
        with tempfile.TemporaryFile() as archive:
            cmd("tar", "-C", ED, "-cf", "-", "perfil.json", "apps", "config", log=archive)
            archive.seek(0)
            result = subprocess.run([*ssh, 'set -e; umask 077; mkdir -p "$HOME/paje-edicoes"; '
                                     'd=$(mktemp -d "$HOME/paje-edicoes/demo.XXXXXX"); '
                                     'tar -xf - -C "$d"; echo "$d"'], stdin=archive, capture_output=True, text=True)
            if result.returncode:
                raise HTTPException(409, "Transferência incompleta")
        return {"mensagem":"Edição enviada para "+result.stdout.strip()}

@app.get("/ultima")
def latest():
    builds = [d for d in RUN.iterdir() if re.fullmatch("[0-9a-f]{12}", d.name)]
    return {"id": max(builds, key=lambda d: d.stat().st_mtime).name if builds else ""}
