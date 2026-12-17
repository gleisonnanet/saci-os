from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.responses import FileResponse
from pathlib import Path

from .database import engine
from .models import Base
from .routes import router


@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)
    yield


app = FastAPI(lifespan=lifespan)
app.include_router(router)
public = Path(__file__).resolve().parents[1]


@app.get("/", include_in_schema=False)
def formulario():
    return FileResponse(public / "index.html")


@app.get("/{asset}", include_in_schema=False)
def arquivo(asset: str):
    from fastapi import HTTPException
    import re
    if not re.fullmatch(r"(designer\.js|eventos\.js|propriedades\.js|servico\.js|barramento\.js|EventBus\.js|player\.js|capas\.js|audio-api\.js|player\.css|components\.js|main\.js|actions\.js|endpoints\.json|event-[a-f0-9-]{36}\.js)", asset):
        raise HTTPException(404)
    file = public / asset
    if not file.is_file():
        raise HTTPException(404)
    return FileResponse(file)
