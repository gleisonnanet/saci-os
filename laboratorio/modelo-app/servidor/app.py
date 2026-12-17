"""Fronteira HTTP do domínio. Cada arquivo de modulos exporta um router."""
from importlib import import_module
from pathlib import Path
from fastapi import APIRouter

router = APIRouter()
for path in sorted((Path(__file__).parent/'modulos').glob('*.py')):
    if path.stem.isidentifier() and not path.stem.startswith('_'):
        router.include_router(import_module(f'.modulos.{path.stem}', __package__).router)
