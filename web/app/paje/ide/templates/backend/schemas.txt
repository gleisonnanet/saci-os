from pydantic import BaseModel, Field


class Cadastro(BaseModel):
    nome: str = Field(min_length=1, max_length=200)


class Resultado(BaseModel):
    id: int
    message: str


class RegistroLido(Cadastro):
    id: int
