"""Derive low-latency playback variants from the replaceable 4K master."""
import subprocess,sys
from pathlib import Path

def prepare(source:Path,dest:Path):
    dest.mkdir(parents=True,exist_ok=True)
    for kind in ("boot","installer"):
        master=source/f"{kind}-loop.mp4"
        if not master.is_file(): continue
        for width,height in ((1280,720),(1920,1080)):
            subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y",
                "-i",str(master),"-vf",f"scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1",
                "-an","-c:v","libx264","-preset","fast","-crf","20","-pix_fmt","yuv420p",
                "-movflags","+faststart",str(dest/f"{kind}-{height}.mp4")],check=True)
if __name__=="__main__":
    prepare(Path(sys.argv[1]),Path(sys.argv[2]))
