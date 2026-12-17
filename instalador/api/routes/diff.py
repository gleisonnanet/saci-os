"""Rota nativa de diff/diff3 (/api/system/diff) para o Tribo Diff (KDiff3 Web)."""
import shutil
import subprocess
import tempfile
from pathlib import Path
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/api/system", tags=["Diff"])


class DiffRequest(BaseModel):
    left: str
    right: str
    base: str | None = None
    left_label: str = "Esquerda"
    right_label: str = "Direita"
    base_label: str = "Base"


@router.post("/diff")
def run_native_diff(req: DiffRequest):
    """Executa diff -u (2 vias) ou diff3 -m (3 vias) nativo do FreeBSD sem tocar o disco permanente."""
    if len(req.left) > 8_000_000 or len(req.right) > 8_000_000 or (req.base and len(req.base) > 8_000_000):
        raise HTTPException(413, "Arquivo excede 8 MiB.")
    with tempfile.TemporaryDirectory() as tmp:
        d = Path(tmp)
        f_left = d / "left.txt"
        f_right = d / "right.txt"
        f_left.write_text(req.left, encoding="utf-8")
        f_right.write_text(req.right, encoding="utf-8")

        if req.base is not None and shutil.which("diff3"):
            f_base = d / "base.txt"
            f_base.write_text(req.base, encoding="utf-8")
            proc = subprocess.run(
                ["diff3", "-m", "-L", req.left_label, "-L", req.base_label, "-L", req.right_label,
                 str(f_left), str(f_base), str(f_right)],
                capture_output=True, text=True, timeout=15
            )
            return {
                "mode": "3way",
                "conflicts": proc.returncode == 1,
                "merged": proc.stdout,
            }

        if not shutil.which("diff"):
            raise HTTPException(503, "Utilitário diff não encontrado.")
        proc = subprocess.run(
            ["diff", "-u", "--label", req.left_label, "--label", req.right_label, str(f_left), str(f_right)],
            capture_output=True, text=True, timeout=15
        )
        return {
            "mode": "2way",
            "identical": proc.returncode == 0,
            "unified": proc.stdout,
        }
