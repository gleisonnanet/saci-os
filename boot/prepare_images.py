"""Build conservative RGBA assets for the FreeBSD native vt splash."""
from pathlib import Path
from PIL import Image

def prepare(source: Path, destination: Path):
    destination.mkdir(parents=True, exist_ok=True)
    for name in ("boot", "installer", "shutdown"):
        with Image.open(source / f"{name}.png") as original:
            if original.format != "PNG":
                raise ValueError(f"Tribo {name}: PNG required")
            for width in (1600, 1280, 960, 640, 400):
                image = original.convert("RGBA")
                image.thumbnail((width, round(width * 9 / 16)), Image.Resampling.LANCZOS)
                image.save(destination / f"{name}-{width}.png")

if __name__ == "__main__":
    import sys
    prepare(Path(sys.argv[1]), Path(sys.argv[2]))
