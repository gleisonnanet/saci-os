"""Assistente local para a mídia de demonstração FreeBSD/amd64 (BIOS)."""
import hashlib
import json
import os
import re
import shutil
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


def build(mode, job):
    path = RUN / job
    try:
        with (path / "build.log").open("w", buffering=1) as log:
            print("Verificando mídia e conjuntos oficiais", file=log)
            cache = prepare()
            src = cache / ISO
            if mode == "saci":
                if sha(BASELINE) != PROFILE["baseline"]:
                    raise ValueError("A mídia de demonstração diverge da referência validada")
                src = BASELINE
            edition = {"versao": VERSION, "perfil": mode, "arquitetura": "amd64", "boot": "BIOS"}
            config = path / "edicao.json"
            config.write_text(json.dumps(edition, indent=2))
            partial = path / "imagem.part"
            args = ["xorriso", "-abort_on", "FAILURE", "-indev", src, "-outdev", partial,
                    "-map", config, "/paje/edicao.json", "-map", ED/"config", "/paje/config",
                    "-map", ED/"apps", "/paje/apps"]
            if mode == "saci":
                # Os arquivos do Saci vêm deste repositório e substituem os da ISO base.
                runtime = "/usr/local/share/saci-installer/"
                mapped = [
                    (INST/"api/main.py", runtime + "main.py"),
                    (INST/"api/paje_screen.py", runtime + "paje_screen.py"),
                    (INST/"sistema/saci-xsession.sh", runtime + "saci-xsession.sh"),
                    (REPO/"web", runtime + "ui"),
                    (INST/"sistema/saci-boot-kiosk.sh", "/usr/local/sbin/saci-boot-kiosk.sh"),
                    (INST/"sistema/saci-install-lab.sh", "/usr/local/sbin/saci-install-lab"),
                    (INST/"sistema/saci_kiosk", "/etc/rc.d/saci_kiosk"),
                    (INST/"sistema/70-paje-qemu.conf", "/usr/local/etc/X11/xorg.conf.d/70-paje-qemu.conf"),
                ]
                for source_file, destination in mapped:
                    args.extend(["-map", source_file, destination])
                # A ISO base de laboratório traz a chave SSH do autor; a mídia gerada não.
                args.extend(["-rm", runtime + "developer.pub", "--",
                             "-rm_r", runtime + "__pycache__", "--"])
                for _, destination in mapped:
                    args.extend(["-chown_r", "0", destination, "--", "-chgrp_r", "0", destination, "--",
                                 "-chmod_r", "go-w", destination, "--"])
            for name in ("MANIFEST", "base.txz", "kernel.txz"):
                args.extend(["-map", cache/name, "/usr/freebsd-dist/"+name])
            # Este perfil tem como alvo QEMU BIOS por CD-ROM.
            cmd(*args, "-boot_image", "any", "bin_path=/boot/cdboot",
                "-boot_image", "any", "emul_type=no_emulation", "-commit", log=log)
            with tempfile.TemporaryDirectory(dir=path) as tmp:
                verify = Path(tmp)
                cmd("xorriso", "-osirrox", "on", "-indev", partial, "-extract",
                    "/usr/freebsd-dist", verify/"dist", "-extract", "/paje/edicao.json", verify/"edicao", log=log)
                for name in ("MANIFEST", "base.txz", "kernel.txz"):
                    if sha(cache/name) != sha(verify/"dist"/name):
                        raise ValueError(f"Falha na releitura de {name}")
                if config.read_bytes() != (verify/"edicao").read_bytes():
                    raise ValueError("Perfil divergente")
            file = OUT / f"{mode}-{VERSION}-{job}.iso"
            digest = sha(partial)
            partial.replace(file)
            file.with_suffix(".sha256").write_text(f"{digest}  {file.name}\n")
            (path/"resultado").write_text(str(file))
    except Exception as err:
        (path/"erro").write_text(str(err))
        (path/"imagem.part").unlink(missing_ok=True)
    finally:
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
    disk = path/"teste.qcow2"
    if not disk.exists():
        cmd("qemu-img", "create", "-f", "qcow2", disk, "32G")
    cmd("qemu-system-x86_64", "-daemonize", "-name", "Pajé · teste de mídia", "-m", "3G",
        "-smp", "2", "-machine", "q35,accel=kvm:tcg", "-drive", f"file={disk},if=none,id=alvo,format=qcow2",
        "-device", "virtio-blk-pci,drive=alvo,serial=SACI-LAB-EMPTY",
        "-device", "virtio-vga,xres=1920,yres=1080",
        "-cdrom", (path/"resultado").read_text(), "-boot", "once=d", "-nic", "none",
        "-device", "qemu-xhci", "-device", "usb-tablet", "-display", "gtk",
        "-monitor", f"unix:{path}/monitor,server,nowait")
    return {"ok":True}

# VM de preparação com acesso SSH exclusivamente pelo loopback do host.
GUEST = RUN / "vm-preparo"
GUEST.mkdir(exist_ok=True)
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
