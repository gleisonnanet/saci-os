"""Configuração do monitor do quiosque pelo RandR do Xorg."""
import ctypes as c
import json
import hashlib
import os
import subprocess
import re
from pathlib import Path
from threading import Event, RLock, Thread, Timer
from contextlib import asynccontextmanager
import logging
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request

@asynccontextmanager
async def monitor_lifespan(app):
    stop = Event()
    worker = Thread(target=watch_outputs, args=(stop,), daemon=True)
    worker.start()
    try:
        yield
    finally:
        stop.set()


router = APIRouter(prefix="/api/paje/tela", lifespan=monitor_lifespan)
saved = Path("/var/db/paje-resolucao")
if not Path("/etc/saci-desktop").exists() and os.environ.get("TRIBO_BOOT_DIR"):
    saved = Path(os.environ["TRIBO_BOOT_DIR"]) / "paje-resolucao"
lock = RLock()
pending = None


def fit_browser(x, d, root, width, height):
    # No quiosque sem gerenciador de janelas, RandR muda a saída mas o
    # Firefox conserva a geometria anterior. Redimensione a janela já aberta.
    parent, tree_root = c.c_ulong(), c.c_ulong()
    children = c.POINTER(c.c_ulong)()
    count = c.c_uint()
    if not x.XQueryTree(d, root, c.byref(tree_root), c.byref(parent),
                        c.byref(children), c.byref(count)):
        return
    try:
        for window in children[:count.value] if count.value else []:
            name, cls = (c.c_void_p * 2)(), None
            if x.XGetClassHint(d, c.c_ulong(window), c.byref(name)):
                try:
                    cls = c.string_at(name[1]).lower() if name[1] else b""
                    if cls == b"firefox":
                        x.XMoveResizeWindow(d, c.c_ulong(window), 0, 0, width, height)
                finally:
                    for value in name:
                        if value:
                            x.XFree(c.c_void_p(value))
    finally:
        if children:
            x.XFree(children)


ROTATIONS = ("normal", "left", "right", "inverted")


def randr(*args):
    binary = "/usr/local/bin/xrandr" if Path("/usr/local/bin/xrandr").exists() else "/usr/bin/xrandr"
    env = {**os.environ, "DISPLAY": os.environ.get("DISPLAY", ":0"), "LC_ALL": "C"}
    auth = Path('/var/run/tribo-display-auth')
    if not env.get('XAUTHORITY') and auth.is_file() and os.geteuid() == 0:
        os.environ['XAUTHORITY'] = env['XAUTHORITY'] = auth.read_text().strip()
    result = subprocess.run([binary, *args], env=env,
                            capture_output=True, text=True, timeout=6)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or "RandR indisponível")
    return result.stdout


def monitor_state(report):
    active = []
    monitor = None
    for line in report.splitlines():
        if not line.startswith((" ", "\t")):
            monitor = None
            head = re.match(r"^(\S+) connected (?:primary )?(\d+x\d+)[+-]\d+[+-]\d+([^()]*)(?:\(([^)]*)\))?", line)
            if head:
                name, geometry, flags, supported = head.groups()
                rotations = [value for value in ROTATIONS if value in (supported or "").split()]
                rotation = next((v for v in ROTATIONS if v in flags.split()), "normal")
                monitor = dict(saida=name, geometria=geometry, orientacao=rotation, orientacoes=rotations or [rotation],
                               frequencias={}, hz=None, atual=None)
                active.append(monitor)
            continue
        parts = line.split()
        if monitor is None or len(parts)<2 or not re.fullmatch(r"\d+x\d+",parts[0]):
            continue
        rates = monitor["frequencias"].setdefault(parts[0], [])
        for rate in parts[1:]:
            value = rate.rstrip("*+")
            if re.fullmatch(r"\d+(?:\.\d+)?", value):
                if value not in rates:
                    rates.append(value)
                if "*" in rate:
                    monitor.update(atual=parts[0], hz=value)
    if len(active)!=1 or not active[0]["atual"]:
        raise RuntimeError("O ajuste do totem requer uma única saída ativa com modo identificado.")
    result = active[0]
    result["modos"] = list(result["frequencias"])
    return result


def selection(state):
    return {k:state[k] for k in ("modo","orientacao","hz","saida") if k in state} | {"modo":state["atual"]}


def resize_kiosk(geometry):
    x = c.CDLL("libX11.so.6")
    x.XOpenDisplay.restype = c.c_void_p
    d = c.c_void_p(x.XOpenDisplay(os.fsencode(os.environ.get("DISPLAY",":0"))))
    if d:
        try:
            x.XDefaultRootWindow.restype = c.c_ulong
            fit_browser(x, d, c.c_ulong(x.XDefaultRootWindow(d)), *map(int,geometry.split("x")))
            x.XSync(d,0)
        finally:
            x.XCloseDisplay(d)


def display(modo=None, orientacao=None, hz=None, saida=None):
    state = monitor_state(randr("--query"))
    if state["saida"] == "default":
        log = Path("/tmp/saci-xorg.log")
        physical = set(re.findall(r'VESA\(0\):\s+\*?Built-in mode "(\d+x\d+)"',
                                  log.read_text(errors="replace") if log.exists() else ""))
        if physical:
            state["modos"] = [m for m in state["modos"] if m in physical or m == state["atual"]]
    if state["saida"] == "default":
        log = Path("/tmp/saci-xorg.log")
        if log.is_file() and os.access(log, os.R_OK):
            match = re.search(r'\(II\) (scfb|VESA)\(0\)', log.read_text(errors="replace"), re.I)
            if match:
                state["driver"] = match.group(1)
    if modo is None:
        return state
    if saida and saida != state["saida"]:
        raise ValueError("O monitor conectado mudou")
    if modo not in state["modos"] or orientacao not in state["orientacoes"]:
        raise ValueError("Configuração indisponível neste monitor")
    args = ["--output",state["saida"],"--mode",modo,"--rotate",orientacao]
    if hz:
        if hz not in state["frequencias"][modo]:
            raise ValueError("Frequência indisponível nesta resolução")
        if float(hz)>0:
            args += ["--rate",hz]
    randr(*args)
    current = monitor_state(randr("--query"))
    if current["atual"]!=modo or current["orientacao"]!=orientacao or (hz and current["hz"]!=hz):
        raise RuntimeError("O driver não aplicou o modo solicitado")
    resize_kiosk(current["geometria"])
    return current


def startup():
    screens = active_ports(topology())
    if len(screens) > 1:
        return screens[0]
    current = display()
    if saved.is_file():
        try:
            raw = saved.read_text().strip()
            settings = json.loads(raw) if raw.startswith("{") else {"modo":raw,"orientacao":current["orientacao"]}
            if "telas" in settings:
                apply_layout(settings["telas"])
                return display()
            return display(**settings)
        except (TypeError, ValueError, RuntimeError, OSError, subprocess.SubprocessError):
            return display()
    return current


def restore(token):
    global pending
    with lock:
        if pending and pending[0] == token:
            try:
                apply_layout(pending[1])
            except (ValueError, RuntimeError, OSError, subprocess.SubprocessError) as exc:
                logging.warning("Reversão de vídeo indisponível: %s", exc)
            finally:
                pending = None


def local(request):
    admin = getattr(request.state, 'tribo_admin', '')
    if admin and request.url.scheme == 'https' and request.headers.get('origin') == 'https://' + request.url.netloc:
        if admin == Path('/etc/saci-session-user').read_text().strip():
            return
        raise HTTPException(403, 'Use a conta ativa no monitor')
    if request.client.host != "127.0.0.1" or request.headers.get("origin") != "http://127.0.0.1:8000":
        raise HTTPException(403, "Abra a configuração no desktop local")


LOADER_LOCAL = Path("/boot/loader.conf.local")
EFI_LIMITS = ("800x600", "1024x768", "1280x720", "1280x1024", "1366x768", "1600x900", "1920x1080", "2560x1440", "3840x2160")
EFI_SECTION = re.compile(r"^# Tribo display begin\n.*?^# Tribo display end\n?", re.M | re.S)


EFI_PRESETS = {"720p": "1280x720", "1080p": "1920x1080", "1440p": "2560x1440", "2160p": "3840x2160", "4k": "3840x2160", "5k": "5120x2880"}


def boot_resolution():
    def read_key(key):
        result = subprocess.run(["/bin/kenv", "-q", key], capture_output=True,
                                text=True, timeout=2)
        return result.stdout.strip() if not result.returncode else ""
    try:
        size = read_key("screen.width") + "x" + read_key("screen.height")
        raw_limit = read_key("efi_max_resolution")
        limit = EFI_PRESETS.get(raw_limit.lower(), raw_limit)
    except (OSError, subprocess.SubprocessError):
        return {}
    if not re.fullmatch(r"[1-9]\d{1,4}x[1-9]\d{1,4}", size):
        return {}
    return {"modo_boot": size, "limite_boot": limit if limit in EFI_LIMITS or limit == "5120x2880" else None}


GOP_REPORT = Path('/var/db/tribo-gop.json')


def firmware_limits():
    # Only trust a verified GOP list for the board and firmware that supplied it.
    try:
        report = json.loads(GOP_REPORT.read_text())
        for key in ('smbios.planar.product', 'smbios.bios.version', 'smbios.bios.reldate'):
            value = subprocess.check_output(['/bin/kenv', '-q', key], text=True, timeout=2).strip()
            if not value or value != report[key]:
                return EFI_LIMITS
        modes = tuple(m for m in EFI_LIMITS if m in report['modes'])
        if boot_resolution().get('modo_boot') in modes:
            return modes
    except (OSError, ValueError, TypeError, KeyError, subprocess.SubprocessError):
        pass
    return EFI_LIMITS


def firmware_settings():
    text = LOADER_LOCAL.read_text() if LOADER_LOCAL.exists() else ""
    section = EFI_SECTION.search(text)
    limit = re.search(r'efi_max_resolution="(\d+x\d+)"', section[0]) if section else None
    return {"limites": firmware_limits(), "selecionado": limit[1] if limit else "auto", **boot_resolution()}


def set_firmware_limit(limit):
    if limit != "auto" and limit not in firmware_limits():
        raise HTTPException(422, "Resolução inválida")
    text = LOADER_LOCAL.read_text() if LOADER_LOCAL.exists() else ""
    text = EFI_SECTION.sub("", text)
    if limit != "auto":
        if text and not text.endswith("\n"):
            text += "\n"
        text += ('# Tribo display begin\n'
                 f'efi_max_resolution="{limit}"\n# Tribo display end\n')
    import tempfile
    with tempfile.NamedTemporaryFile(mode="w", dir=LOADER_LOCAL.parent, delete=False) as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    os.chmod(f.name, 0o644)
    os.replace(f.name, LOADER_LOCAL)


@router.post("/firmware")
def firmware_resolution(request: Request, limite: str):
    local(request)
    with lock:
        if pending or not Path("/etc/saci-desktop").exists() or display().get("driver") != "scfb":
            raise HTTPException(409, "Requer o modo de vídeo básico UEFI")
        set_firmware_limit(limite)
        return firmware_settings()


from pydantic import BaseModel, SecretStr


class DriverAuthPayload(BaseModel):
    senha: SecretStr


@router.post("/ativar-driver")
def activate_video_driver(request: Request, body: DriverAuthPayload):
    local(request)
    with lock:
        if pending or not Path("/etc/saci-desktop").exists():
            raise HTTPException(409, "Indisponível neste momento")
        vm_guest = subprocess.run(["/sbin/sysctl", "-n", "kern.vm_guest"], capture_output=True, text=True).stdout.strip()
        if vm_guest and vm_guest != "none":
            raise HTTPException(409, f"Driver KMS físico indisponível em máquina virtual ({vm_guest}).")
        account_file = Path("/etc/saci-session-user")
        if not account_file.is_file():
            raise HTTPException(403, "Conta de administrador indisponível.")
        from partition_admin import verify_password
        account = account_file.read_text().strip()
        if not verify_password(account, body.senha.get_secret_value()):
            raise HTTPException(403, "Senha de administrador incorreta.")
        set_firmware_limit("auto")
        for name in ("tribo-video-attempt", "tribo-xorg-quarantine", "tribo-xorg-safe-reboot"):
            Path("/var/db", name).unlink(missing_ok=True)
        script = Path(__file__).with_name("tribo_video.py")
        if script.is_file():
            res = subprocess.run(["/usr/local/bin/python3.12", str(script), "activate"],
                                 capture_output=True, text=True, timeout=30)
            if res.stdout.strip() in ("kms", "nvidia"):
                Path("/var/run/tribo-switch-request").write_text(f"driver:{res.stdout.strip()}\n")
                subprocess.Popen(["/usr/bin/pkill", "-TERM", "-x", "Xorg"])
                return {"ok": True, "driver": res.stdout.strip(), "recarregando": True}
        return {"ok": True, "driver": "auto", "recarregando": False}


@router.get("")
def read():
    with lock:
        try:
            screens = active_ports(topology())
            if not screens:
                return {"telas": [], "teste": None}
            primary = next((p for p in screens if p["principal"]), screens[0])
            if len(screens) == 1:
                primary.update(display())
                if primary.get("driver") == "scfb" and Path("/etc/saci-desktop").exists():
                    primary["firmware"] = firmware_settings()
            vm_guest = subprocess.run(["/sbin/sysctl", "-n", "kern.vm_guest"], capture_output=True, text=True).stdout.strip()
            return {**primary, "telas": screens,
                    "vm_guest": vm_guest if vm_guest and vm_guest != "none" else "",
                    "teste": pending[0] if pending else None}
        except (OSError, RuntimeError, subprocess.SubprocessError) as err:
            raise HTTPException(503, str(err))


@router.post("/testar")
def test(request: Request, modo: str, orientacao: str | None = None, hz: str | None = None,
         saida: str = "", principal: str = "", layout: str = "right",
         posicoes: str = "",
         margem_h: int | None = None, margem_v: int | None = None, monitor: str = ""):
    global pending
    local(request)
    with lock:
        if pending:
            raise HTTPException(409, "Já existe um teste em andamento")
        ports = topology()
        previous = snapshot(ports)
        if not previous:
            raise HTTPException(409, "Nenhum monitor ativo")
        try:
            custom_pos = json.loads(posicoes) if posicoes else None
            plan = arrange(ports, saida or previous[0]["saida"], modo,
                           orientacao or previous[0]["orientacao"], hz,
                           principal or previous[0]["saida"], layout, custom_pos)
            if margem_h is not None or margem_v is not None:
                if not saida:
                    raise ValueError("Selecione o monitor")
                target = next(p for p in plan if p["saida"] == saida)
                limits = next(p for p in ports if p["saida"] == saida).get("limites", {})
                if not monitor or monitor != target["id"] or not limits:
                    raise ValueError("Monitor alterado ou sem suporte a margens")
                values = {"h": margem_h, "v": margem_v}
                for axis, value in values.items():
                    if value is None or not 0 <= value <= limits[axis]:
                        raise ValueError("Margem fora do limite do monitor")
                target["margens"] = values
            apply_layout(plan)
        except ValueError as err:
            raise HTTPException(422, str(err))
        except (RuntimeError, OSError, subprocess.SubprocessError) as err:
            apply_layout(previous)
            raise HTTPException(422, str(err))
        token = uuid4().hex
        timer = Timer(20, restore, (token,))
        timer.daemon = True
        pending = (token, previous, timer)
        timer.start()
        return {"teste": token}


def read_profile():
    try:
        return json.loads(saved.read_text()).get('telas',[])
    except (ValueError,AttributeError,OSError):
        return []


def save_screens(screens):
    tmp = saved.with_suffix(".tmp")
    profiles = margin_profiles()
    for screen in screens:
        if screen["id"] and "margens" in screen:
            profiles[screen["id"]] = screen["margens"]
    tmp.write_text(json.dumps({"telas": screens, "margens_por_monitor": profiles}) + "\n")
    os.replace(tmp, saved)


@router.post("/confirmar")
def confirm(request: Request, teste: str):
    global pending
    local(request)
    with lock:
        if not pending or pending[0] != teste:
            raise HTTPException(409, "O teste já terminou")
        screens = snapshot(topology())
        if not screens or [(p["saida"],p["id"]) for p in screens] != [(p["saida"],p["id"]) for p in pending[1]]:
            raise HTTPException(409, "Os monitores mudaram")
        save_screens(screens)
        pending[2].cancel()
        pending = None
        return {"ok": True}


@router.post("/reverter")
def revert_now(request: Request, teste: str = ""):
    global pending
    local(request)
    with lock:
        if not pending:
            return {"ok": True, "reverted": False}
        if teste and pending[0] != teste:
            raise HTTPException(409, "O teste já terminou")
        token, previous, timer = pending
        timer.cancel()
        pending = None
    apply_layout(previous)
    return {"ok": True, "reverted": True}


def outputs(report):
    result = []
    for line in report.splitlines():
        match = re.match(r"^(\S+) (connected|disconnected)(?: primary)?(?: (\d+x\d+)[+-]\d+[+-]\d+)?", line)
        if match:
            name, status, geometry = match.groups()
            result.append(dict(saida=name, conectada=status == "connected", geometria=geometry))
    return result


def margin_profiles():
    try:
        data = json.loads(saved.read_text())
    except (OSError, ValueError):
        return {}
    if not isinstance(data, dict):
        return {}
    profiles = data.get("margens_por_monitor", {})
    for screen in data.get("telas", []):
        if screen.get("id") and "margens" in screen:
            profiles[screen["id"]] = screen["margens"]
    return profiles


def topology():
    report = randr("--query", "--props")
    ports = outputs(report)
    for port in ports:
        name = port["saida"]
        block = re.search(r"^" + re.escape(name) + r" [^\n]*(?:\n[ \t][^\n]*)*", report, re.M)[0]
        edid = re.search(r"EDID:\s*\n((?:[ \t]+[0-9a-fA-F]{32}\s*\n?)+)", block)
        port["id"] = hashlib.sha256(bytes.fromhex(edid[1])).hexdigest() if edid else ""
        limits = {a: int(n) for a, n in re.findall(
            r"underscan ([hv])border: \d+\s+range: \(0, (\d+)\)", block)}
        if len(limits) == 2 and port["id"]:
            port["limites"] = limits
            port["margens"] = {"h": 0, "v": 0}
        if re.search(r"^\s*underscan: on\s*$", block, re.M):
            borders = dict(re.findall(r"underscan ([hv])border: (\d+)", block))
            if len(borders) == 2:
                port["margens"] = borders
        port["principal"] = " connected primary " in block.splitlines()[0]
        if port["conectada"] and port["geometria"]:
            try:
                port.update(monitor_state(block))
            except RuntimeError:
                # O conector já mudou, mas o driver ainda não listou os modos.
                port["geometria"] = None
                continue
            port["pos"] = list(re.search(r"\d+x\d+\+(\d+)\+(\d+)", block).groups())
    return ports


def active_ports(ports):
    return [p for p in ports if p["conectada"] and p["geometria"]]


def identity(ports):
    return [(p["saida"], p["id"]) for p in ports if p["conectada"]]


def snapshot(ports):
    return [selection(p) | {k:p[k] for k in ("id", "principal", "pos", "margens") if k in p} for p in active_ports(ports)]


def fit_desktop():
    size = re.search(r"current (\d+) x (\d+)", randr("--current"))
    if size:
        resize_kiosk("x".join(size.groups()))


def apply_layout(layout):
    ports = topology()
    if identity(ports) != [(p["saida"], p["id"]) for p in layout]:
        raise ValueError("Os monitores mudaram. Atualize a lista.")
    args = []
    for p in layout:
        args += ["--output", p["saida"], "--mode", p["modo"], "--rotate", p["orientacao"],
                 "--pos", "x".join(p["pos"])]
        if p.get("margens") and p.get("id"):
            for axis in ("h", "v"):
                args.extend(["--set", f"underscan {axis}border", str(int(p["margens"][axis]))])
            enabled = any(int(v) for v in p["margens"].values())
            args.extend(["--set", "underscan", "on" if enabled else "off"])
        if p["principal"]:
            args.append("--primary")
        if p["hz"] and float(p["hz"]) > 0:
            args += ["--rate", p["hz"]]
    randr(*args)
    fit_desktop()


def arrange(ports, saida, modo, orientacao, hz, principal, layout, custom_pos=None):
    screens = active_ports(ports)
    plan = snapshot(ports)
    if layout not in ("right", "left", "above", "below", "mirror", "custom") or principal not in [p["saida"] for p in plan]:
        raise ValueError("Disposição inválida")
    if saida not in [p["saida"] for p in plan]:
        raise ValueError("Saída indisponível")
    for state, p in zip(screens, plan):
        p["principal"] = p["saida"] == principal
        if p["saida"] == saida or layout == "mirror":
            if modo not in state["modos"] or orientacao not in state["orientacoes"]:
                raise ValueError("Modo incompatível com " + p["saida"])
            rate = hz if p["saida"] == saida else None
            if rate and rate not in state["frequencias"][modo]:
                raise ValueError("Frequência inválida")
            p.update(modo=modo, orientacao=orientacao, hz=rate)
    if layout == "custom" and isinstance(custom_pos, dict):
        coords = []
        for p in plan:
            raw = custom_pos.get(p["saida"])
            if isinstance(raw, (list, tuple)) and len(raw) == 2:
                coords.append((p, int(round(float(raw[0]))), int(round(float(raw[1])))))
            else:
                coords.append((p, int(p["pos"][0]), int(p["pos"][1])))
        min_x = min(c[1] for c in coords)
        min_y = min(c[2] for c in coords)
        for p, cx, cy in coords:
            p["pos"] = [str(cx - min_x), str(cy - min_y)]
        return plan
    ordered = sorted(plan, key=lambda item: not item["principal"])
    if layout in ("left", "above"):
        ordered = list(reversed(ordered))
    x = y = 0
    for p in ordered:
        p["pos"] = [str(x), str(y)]
        w, h = map(int, p["modo"].split("x"))
        if p["orientacao"] in ("left", "right"):
            w, h = h, w
        if layout in ("right", "left"):
            x += w
        elif layout in ("below", "above"):
            y += h
    return plan


last_identity = None


def recover_output():
    global last_identity
    with lock:
        if pending:
            return topology()
        ports = topology()
        signature = identity(ports)
        if not signature:
            last_identity = []
            return ports
        if signature == last_identity and len(active_ports(ports)) == len(signature):
            return ports
        # Aplicar diretamente o perfil conhecido, sem passar pelo modo nativo.
        if saved.is_file() and all(edid for _, edid in signature) and not any(
                not port["conectada"] and port["geometria"] for port in ports):
            try:
                profile = json.loads(saved.read_text())
                if isinstance(profile, dict) and profile.get("telas"):
                    apply_layout(profile["telas"])
                    current = topology()
                    if len(active_ports(current)) == len(signature):
                        last_identity = signature
                        return current
            except (OSError, ValueError, RuntimeError, TypeError, KeyError) as exc:
                logging.info("Perfil de vídeo indisponível: %s", exc)
        previous = dict(last_identity or [])
        anchor = None
        changed = False
        ordered = sorted(ports, key=lambda p: not (p["geometria"] and previous.get(p["saida"], p["id"]) == p["id"]))
        for port in ordered:
            if not port["conectada"]:
                continue
            name = port["saida"]
            if not port["geometria"] or (last_identity is not None and port["id"] and previous.get(name) != port["id"]):
                args = ["--output", name, "--preferred", "--rotate", "normal"]
                args += ["--right-of", anchor] if anchor else ["--primary", "--pos", "0x0"]
                randr(*args)
                changed = True
            anchor = name
        stale = [p for p in ports if not p["conectada"] and p["geometria"]]
        if stale and active_ports(topology()):
            for p in stale:
                randr("--output", p["saida"], "--off")
            changed = True
        if saved.is_file():
            try:
                data = json.loads(saved.read_text())
                if isinstance(data, dict) and data.get("telas"):
                    apply_layout(data["telas"])
                elif len(signature) == 1 and changed and last_identity is None:
                    startup()
            except (OSError, ValueError, RuntimeError, TypeError, KeyError) as exc:
                logging.info("Perfil de vídeo ignorado: %s", exc)
        profiles = margin_profiles()
        for screen in active_ports(topology()):
            limits = screen.get("limites")
            if not limits:
                continue
            values = profiles.get(screen["id"], {"h": 0, "v": 0})
            if screen["id"] not in profiles and last_identity is None:
                continue
            h, v = (min(int(values[k]), limits[k]) for k in ("h", "v"))
            if (h, v) != tuple(int(screen["margens"][k]) for k in ("h", "v")):
                randr("--output", screen["saida"], "--set", "underscan hborder", str(h),
                      "--set", "underscan vborder", str(v), "--set", "underscan",
                      "on" if h or v else "off")
        if changed:
            fit_desktop()
        last_identity = signature
        return topology()


def watch_outputs(stop):
    while not stop.wait(3):
        try:
            recover_output()
        except (RuntimeError, OSError, ValueError, subprocess.SubprocessError) as exc:
            logging.warning("Tribo: falha ao detectar monitor: %s", exc)
            stop.wait(7)


@router.post("/detectar")
def detect(request: Request):
    local(request)
    try:
        return {"portas": recover_output()}
    except (RuntimeError, OSError, ValueError, subprocess.SubprocessError) as exc:
        raise HTTPException(503, str(exc)) from exc


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--monitor"]:
        watch_outputs(Event())
    else:
        print(startup()["geometria"].replace("x", " "))
