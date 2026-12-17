"""Rota nativa de captura de tela X11 (/api/system/screenshot) para o Tribo Spectacle."""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

router = APIRouter(prefix="/api/system", tags=["Screenshot"])


@router.get("/screenshot")
def capture_x11_screenshot():
    """Captura a tela atual do display X11 (:0) como PNG sem abrir janelas externas."""
    env = os.environ.copy()
    env.setdefault("DISPLAY", ":0")

    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
        out_path = Path(tmp.name)

    try:
        if shutil.which("scrot"):
            subprocess.run(["scrot", "-o", str(out_path)], env=env, check=True, timeout=10)
        elif shutil.which("maim"):
            subprocess.run(["maim", str(out_path)], env=env, check=True, timeout=10)
        elif shutil.which("ffmpeg"):
            subprocess.run(
                [
                    "ffmpeg", "-y", "-loglevel", "error",
                    "-f", "x11grab", "-i", env["DISPLAY"],
                    "-frames:v", "1", str(out_path),
                ],
                env=env,
                check=True,
                timeout=10,
            )
        else:
            raise HTTPException(503, "Nenhuma ferramenta de captura X11 (ffmpeg/scrot/maim) disponível.")

        data = out_path.read_bytes()
        if not data:
            raise HTTPException(500, "Captura X11 retornou imagem vazia.")
        return Response(content=data, media_type="image/png", headers={"Cache-Control": "no-store"})
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(503, f"Falha na captura X11: {exc}") from exc
    finally:
        try:
            out_path.unlink(missing_ok=True)
        except OSError:
            pass
