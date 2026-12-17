"""Render a seamless 4K light sweep from the approved Tribo artwork."""
from pathlib import Path
import math
import subprocess
import numpy as np
from PIL import Image

here = Path(__file__).resolve().parent
source = here / "images/boot.png"
target = here / "images/boot-loop.mp4"
image = Image.open(source).convert("RGB").resize((1280,720),Image.Resampling.LANCZOS)
base = np.asarray(image,dtype=np.float32)
y,x = np.mgrid[0:720,0:1280].astype(np.float32)
dx,dy=x-640,y-357
r=np.sqrt(dx*dx+dy*dy)
a=np.arctan2(dy,dx)
band=np.exp(-((r-200)/43)**2)
fps=24
frames=144
cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s","1280x720","-r",str(fps),"-i","-","-vf","scale=3840:2160:flags=lanczos","-c:v","libx264","-preset","fast","-crf","20","-pix_fmt","yuv420p","-movflags","+faststart","-an",str(target)]
with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
    for n in range(frames):
        angle=2*math.pi*n/frames
        distance=np.arctan2(np.sin(a-angle),np.cos(a-angle))
        sweep=np.exp(-(distance/.34)**2)*band
        second=np.exp(-(np.arctan2(np.sin(a-angle-math.pi),np.cos(a-angle-math.pi))/.5)**2)*band
        former=base+sweep[...,None]*np.array([20,47,43],dtype=np.float32)+second[...,None]*np.array([24,15,5],dtype=np.float32)
        proc.stdin.write(np.clip(former,0,255).astype(np.uint8).tobytes())
    proc.stdin.close()
    if proc.wait()!=0:raise SystemExit("FFmpeg render failed")
print(target)
