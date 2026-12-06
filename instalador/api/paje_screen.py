"""Controle da tela X11 local no desktop Pajé (uma saída VESA)."""
import ctypes as c
import os
import re
from pathlib import Path
from threading import RLock, Timer
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request

router = APIRouter(prefix="/api/paje/tela")
saved = Path("/var/db/paje-resolucao")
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


def display(mode=None):
    x = c.CDLL("libX11.so.6")
    r = c.CDLL("libXrandr.so.2")
    x.XOpenDisplay.restype = c.c_void_p
    d = c.c_void_p(x.XOpenDisplay(b":0"))
    if not d:
        raise RuntimeError("Tela X11 indisponível")
    try:
        x.XDefaultRootWindow.restype = c.c_ulong
        root = c.c_ulong(x.XDefaultRootWindow(d))
        r.XRRGetScreenInfo.restype = c.c_void_p
        cfg = c.c_void_p(r.XRRGetScreenInfo(d, root))
        if not cfg:
            raise RuntimeError("Extensão RandR indisponível")
        try:
            count = c.c_int()
            r.XRRConfigSizes.restype = c.POINTER(c.c_int * 4)
            sizes = r.XRRConfigSizes(cfg, c.byref(count))
            modes = [f"{s[0]}x{s[1]}" for s in sizes[:count.value]]
            rotation = c.c_ushort()
            current = r.XRRConfigCurrentConfiguration(cfg, c.byref(rotation))
            # Xorg/VESA também anuncia a área virtual panorâmica como um modo.
            # A lista de modos físicos vem do próprio driver no log desta sessão.
            physical = set(re.findall(r'VESA\(0\):\s+\*?Built-in mode "(\d+x\d+)"',
                                      Path("/tmp/saci-xorg.log").read_text(errors="replace")))
            available = [m for m in modes if m in physical]
            if not available:
                raise RuntimeError("Driver sem modos físicos VESA identificados")
            if mode == "startup":
                choice = saved.read_text().strip() if saved.exists() else ""
                mode = choice if choice in available else available[0]
            if mode:
                if mode not in available:
                    raise ValueError("Resolução indisponível nesta saída")
                if r.XRRSetScreenConfig(d, cfg, root, modes.index(mode), rotation, c.c_ulong(0)):
                    raise RuntimeError("Xorg recusou a mudança")
                fit_browser(x, d, root, *map(int, mode.split("x")))
                x.XSync(d, 0)
                current = modes.index(mode)
            return {"atual": modes[current], "modos": available}
        finally:
            r.XRRFreeScreenConfigInfo(cfg)
    finally:
        x.XCloseDisplay(d)


def restore(token):
    global pending
    with lock:
        if pending and pending[0] == token:
            display(pending[1])
            pending = None


def local(request):
    if request.client.host != "127.0.0.1" or request.headers.get("origin") != "http://127.0.0.1:8000":
        raise HTTPException(403, "Abra a configuração no desktop local")


@router.get("")
def read():
    with lock:
        try:
            return {**display(), "teste": pending[0] if pending else None}
        except (OSError, RuntimeError) as err:
            raise HTTPException(503, str(err))


@router.post("/testar")
def test(request: Request, modo: str):
    global pending
    local(request)
    with lock:
        if pending:
            raise HTTPException(409, "Já existe um teste em andamento")
        previous = display()["atual"]
        try:
            display(modo)
        except (ValueError, RuntimeError) as err:
            raise HTTPException(422, str(err))
        token = uuid4().hex
        timer = Timer(15, restore, (token,))
        timer.daemon = True
        pending = (token, previous, timer)
        timer.start()
        return {"teste": token}


@router.post("/confirmar")
def confirm(request: Request, teste: str):
    global pending
    local(request)
    with lock:
        if not pending or pending[0] != teste:
            raise HTTPException(409, "O teste já terminou")
        tmp = saved.with_suffix(".tmp")
        tmp.write_text(display()["atual"] + "\n")
        os.replace(tmp, saved)
        pending[2].cancel()
        pending = None
        return {"ok": True}


if __name__ == "__main__":
    print(display("startup")["atual"].replace("x", " "))
