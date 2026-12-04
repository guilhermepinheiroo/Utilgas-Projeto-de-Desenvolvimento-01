import re

from pydantic import BaseModel, Field, field_validator


class LoginIn(BaseModel):
    email: str
    senha: str


class RefreshIn(BaseModel):
    refresh_token: str


class CadastroIn(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=3, max_length=254)
    senha: str = Field(min_length=6, max_length=128)

    @field_validator("nome")
    @classmethod
    def nome_nao_vazio(cls, valor: str) -> str:
        valor = valor.strip()
        if not valor:
            raise ValueError("Informe seu nome completo")
        return valor

    @field_validator("email")
    @classmethod
    def email_valido(cls, valor: str) -> str:
        valor = valor.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", valor):
            raise ValueError("Informe um e-mail válido")
        return valor


class Usuario(BaseModel):
    id: str
    nome: str
    papel: str


class SessaoOut(BaseModel):
    access_token: str
    refresh_token: str
    expires_at: int | None = None
    usuario: Usuario
