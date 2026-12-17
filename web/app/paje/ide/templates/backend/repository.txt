from sqlalchemy.orm import Session

from .models import Registro


def criar_registro(db: Session, nome: str) -> Registro:
    registro = Registro(nome=nome)
    db.add(registro)
    db.commit()
    db.refresh(registro)
    return registro


def excluir_registro(db: Session, id: int) -> str | None:
    registro = db.get(Registro, id)
    if registro is None:
        return None
    nome = registro.nome
    db.delete(registro)
    db.commit()
    return nome
