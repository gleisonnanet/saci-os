from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .database import session
from .repository import criar_registro, excluir_registro
from .schemas import Cadastro, Resultado, RegistroLido
from .models import Registro
from sqlalchemy import select

router = APIRouter(prefix="/api/registros")


@router.post("", status_code=201, response_model=Resultado)
def criar(dados: Cadastro, db: Session = Depends(session)):
    registro = criar_registro(db, dados.nome)
    return Resultado(id=registro.id, message=f"{registro.nome} salvo.")


@router.delete("/{id}", response_model=Resultado)
def excluir(id: int, db: Session = Depends(session)):
    nome = excluir_registro(db, id)
    if nome is None:
        raise HTTPException(404, "Registro não encontrado.")
    return Resultado(id=id, message=f"{nome} excluído.")


@router.get("", response_model=list[RegistroLido])
def listar(db: Session = Depends(session)):
    return db.scalars(select(Registro).order_by(Registro.id)).all()


@router.get("/{id}", response_model=RegistroLido)
def obter(id: int, db: Session = Depends(session)):
    registro = db.get(Registro, id)
    if registro is None:
        raise HTTPException(404, "Registro não encontrado.")
    return registro


@router.put("/{id}", response_model=RegistroLido)
def atualizar(id: int, dados: Cadastro, db: Session = Depends(session)):
    registro = obter(id, db)
    registro.nome = dados.nome
    db.commit()
    db.refresh(registro)
    return registro
