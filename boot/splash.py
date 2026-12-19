"""Tribo Boot X11 hand-off, with genuine startup milestones and local logs."""
import math
import os
from pathlib import Path
import sys
import subprocess
import threading
import queue
import time
import tkinter as tk
from PIL import Image, ImageTk

state = Path(os.environ["TRIBO_BOOT_DIR"])
media = not Path("/etc/saci-desktop").exists()
lang = os.environ.get("LANG", "en")[:2]
labels = {
    "pt": ["Iniciando interface gráfica", "Serviços disponíveis", "Abrindo ambiente", "Carregando Tribo OS", "F1 · Diagnóstico    Esc · Voltar"],
    "en": ["Starting graphical interface", "Services available", "Opening environment", "Loading Tribo OS", "F1 · Diagnostics    Esc · Back"],
    "es": ["Iniciando interfaz gráfica", "Servicios disponibles", "Abriendo entorno", "Cargando Tribo OS", "F1 · Diagnóstico    Esc · Volver"],
}.get(lang, ["Starting graphical interface", "Services available", "Opening environment", "Loading Tribo OS", "F1 · Diagnostics    Esc · Back"])
root = tk.Tk()
root.configure(bg="#000000")
root.overrideredirect(True)
root.attributes("-topmost", True)
width, height = root.winfo_screenwidth(), root.winfo_screenheight()
root.geometry(f"{width}x{height}+0+0")
canvas = tk.Canvas(root, bg="#000000", highlightthickness=0, borderwidth=0)
canvas.pack(fill="both", expand=True)
kind = "installer" if media else "boot"
image_dir = Path("/boot/images/tribo")
method = subprocess.run(["/sbin/sysctl", "-n", "machdep.bootmethod"],capture_output=True,text=True).stdout.strip()
native_size = next((w for w in (960,640,400) if width >= w+32 and height >= w*9/16+32), 400)
native = image_dir / "native" / f"{kind}-{native_size}.png"
if method == "UEFI" and native.exists():
    # Match the kernel's centered artwork at the handoff.
    image = Image.open(native).convert("RGB")
    canvas.configure(bg="#000000")
else:
    image = Image.open(image_dir / f"{kind}.png").convert("RGB")
    factor = min(width / image.width, height / image.height)
    image = image.resize((round(image.width * factor), round(image.height * factor)), Image.Resampling.LANCZOS)
photo = ImageTk.PhotoImage(image)
art_id = canvas.create_image(width//2, height//2, image=photo)

class VideoLoop:
    """Decode locally at the target framebuffer size; never block Tk."""
    def __init__(self, path, size):
        self.frames = queue.Queue(maxsize=1)
        self.proc = None
        self.decoded = 0
        self.size = size
        if not path.is_file() or not Path("/usr/local/bin/ffmpeg").is_file():
            return
        w,h=size
        try:
            self.proc=subprocess.Popen([
                "/usr/local/bin/ffmpeg","-nostdin","-hide_banner","-loglevel","error",
                "-threads","2","-stream_loop","-1","-re","-i",str(path),
                "-an","-filter_threads","1","-vf",f"scale={w}:{h}:flags=bilinear,fps=18",
                "-f","rawvideo","-pix_fmt","rgb24","pipe:1"
            ],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
        except OSError:
            return
        threading.Thread(target=self.decode,daemon=True).start()
    def decode(self):
        n=self.size[0]*self.size[1]*3
        try:
            while self.proc and self.proc.poll() is None:
                raw=self.proc.stdout.read(n)
                if len(raw)!=n:break
                self.decoded += 1
                try:self.frames.get_nowait()
                except queue.Empty:pass
                try:self.frames.put_nowait(raw)
                except queue.Full:pass
        except OSError:pass
    def next(self):
        try:return self.frames.get_nowait()
        except queue.Empty:return None
    def close(self):
        print(f"Tribo Boot: {self.decoded} video frames decoded",flush=True)
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            try:self.proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait()

video_kind = "installer" if media and (image_dir/"installer-loop.mp4").exists() else "boot"
video_path = image_dir / f"{video_kind}-loop.mp4"
height_variant = 720 if image.height <= 720 else 1080 if image.height <= 1080 else None
if height_variant:
    variant=image_dir/"video"/f"{video_kind}-{height_variant}.mp4"
    if variant.is_file():video_path=variant
video=VideoLoop(video_path,image.size)
last_log=-1.0
y = round(height * .87)
# Ten discrete cells: completed milestones stay tinted, while the activity
# wave sweeps back and forth instead of pretending time equals progress.
count = 10
cell = max(15, round(width * .014))
gap = max(4, round(width * .004))
left = (width - (count*cell + (count-1)*gap)) / 2
bars = [canvas.create_rectangle(left+i*(cell+gap), y-4,
                               left+i*(cell+gap)+cell, y+4,
                               fill="#344747", outline="") for i in range(count)]
caption = canvas.create_text(width//2,y+22,text=labels[0],fill="#f3eee7", font=("Sans", 13))
canvas.create_text(width//2,y+49,text=labels[4],fill="#a0aaa8",font=("Sans",10))
log = tk.Text(root, bg="#111616", fg="#d7e7dd", font=("Monospace", 11), wrap="word", borderwidth=0)
diagnostic = False
started = time.monotonic()
def toggle(_=None):
    global diagnostic
    diagnostic = not diagnostic
    if diagnostic: log.place(relx=.03,rely=.06,relwidth=.94,relheight=.88)
    else: log.place_forget()
    root.focus_force()
root.bind_all("<F1>",toggle)
root.bind_all("<Escape>",toggle)
root.update_idletasks()
root.focus_force()
def tick():
    global photo,last_log
    elapsed = time.monotonic()-started
    frame=video.next()
    if frame is not None:
        photo=ImageTk.PhotoImage(Image.frombytes("RGB",video.size,frame))
        canvas.itemconfigure(art_id,image=photo)
    # Real observations: X is running; API answered; browser process launched.
    phase = 2 if (state/"browser").exists() else 1 if (state/"api").exists() else 0
    # Ping-pong activity wave, unrelated to a guessed percentage.
    travel = (elapsed * 5.0) % (2 * (count - 1))
    center = travel if travel <= count-1 else 2*(count-1)-travel
    completed = (0, 3, 6)[phase]
    for n, bar in enumerate(bars):
        pulse = math.exp(-((n-center)/1.45)**2)
        base = (46, 98, 151) if n < completed else (33, 45, 63)
        highlight = (147, 213, 255)
        color = "#%02x%02x%02x" % tuple(round(a+(b-a)*pulse) for a,b in zip(base, highlight))
        half = 4 + round(6*pulse)
        x = left+n*(cell+gap)
        canvas.coords(bar,x,y-half,x+cell,y+half)
        canvas.itemconfigure(bar,fill=color)
    canvas.itemconfigure(caption,text=labels[phase])
    if diagnostic and elapsed-last_log>=.5:
        last_log=elapsed
        chunks = []
        for path in ("/var/run/dmesg.boot","/tmp/tribo-rc.log","/tmp/saci-installer.log","/var/log/tribo-video.log","/var/log/tribo-xorg-failure.log","/tmp/saci-xinit.log","/tmp/saci-xorg.log","/tmp/saci-firefox.log"):
            try: chunks.append(path+"\n"+Path(path).read_text(errors="replace")[-9000:])
            except OSError: pass
        log.configure(state="normal")
        log.delete("1.0","end"); log.insert("end","\n\n".join(chunks)); log.see("end")
        log.configure(state="disabled")
    root.lift()
    if (state/"ready").exists():
        # Ensure the browser fills the actual framebuffer before revealing it.
        try:
            from paje_screen import display
            display("startup")
        except Exception as error:
            print("Tribo Boot: kiosk geometry:",error,file=sys.stderr)
        root.destroy(); return
    # A failed splash must never hide a failed browser or block the system.
    if elapsed > 60:
        print("Tribo Boot: no kiosk readiness signal; returning to native display",file=sys.stderr)
        root.destroy(); return
    root.after(45,tick)
try:
    tick()
    root.mainloop()
finally:
    video.close()
