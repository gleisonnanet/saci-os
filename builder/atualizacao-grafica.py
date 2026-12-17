"""Prepara o mesmo conjunto de arquivos gráficos que entra na ISO para a VM instalada."""
from pathlib import Path
import tarfile
import tempfile
import os

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT.parent/'freebsd-minimal/apps/atualizacao-saci'
FILES={
    'web/app/paje/icons/assistentes':'ui/app/paje/icons/assistentes',
    'web/app/paje/js/components/PajePanel.js':'ui/app/paje/js/components/PajePanel.js',
    'instalador/api/main.py':'main.py',
    'instalador/api/store.py':'store.py',
    'instalador/api/ports_catalog.py':'ports_catalog.py',
    'instalador/ports.sqlite':'ports.sqlite',
    'instalador/runtime/python312':'runtime/python312',
    'instalador/grafico':'grafico',
    'instalador/sistema/saci-xsession.sh':'saci-xsession.sh',
    'web/app/paje/js/components/PajeWindows.js':'ui/app/paje/js/components/PajeWindows.js',
    'web/app/paje/js/services/Agent.js':'ui/app/paje/js/services/Agent.js',
    'web/app/paje/js/desktop.js':'ui/app/paje/js/desktop.js',
    'web/app/paje/js/services/WindowManager.js':'ui/app/paje/js/services/WindowManager.js',
    'web/app/paje/js/services/NativeSessions.js':'ui/app/paje/js/services/NativeSessions.js',
    'web/loja':'ui/loja',
    'web/docs-assets':'ui/docs-assets',
}

def package():
    OUT.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=OUT,delete=False) as temp:
        target=Path(temp.name)
    try:
        with tarfile.open(target,'w:gz') as tar:
            for relative,dest in FILES.items():
                src=ROOT/relative
                if src.is_file():
                    tar.add(src,arcname=dest)
                else:
                    for file in sorted(src.rglob('*')):
                        if file.is_file() and '__pycache__' not in file.parts and file.suffix!='.pyc':
                            tar.add(file,arcname=str(Path(dest)/file.relative_to(src)))
        target.chmod(0o644);os.replace(target,OUT/'graficos.tar.gz')
    finally:
        target.unlink(missing_ok=True)
    print(OUT/'graficos.tar.gz')

if __name__=='__main__':
    package()
