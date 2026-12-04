from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class SolicitacaoAcessoOut(BaseModel):
    id: str
    nome: str
    email: str | None = None
    status_acesso: Literal["pendente", "aprovado", "recusado"]
    criado_em: datetime
    decidido_em: datetime | None = None


class RegiaoAdminOut(BaseModel):
    id: int
    nome: str
    taxa_entrega: float
    ativo: bool


class RegiaoCreate(BaseModel):
    nome: str = Field(min_length=1, max_length=100)
    taxa_entrega: Decimal = Field(ge=0, max_digits=10, decimal_places=2)

    @field_validator("nome")
    @classmethod
    def nome_limpo(cls, valor: str) -> str:
        valor = valor.strip()
        if not valor:
            raise ValueError("Informe o nome da região")
        return valor


class RegiaoUpdate(BaseModel):
    nome: str | None = Field(None, min_length=1, max_length=100)
    taxa_entrega: Decimal | None = Field(None, ge=0, max_digits=10, decimal_places=2)
    ativo: bool | None = None

    @field_validator("nome")
    @classmethod
    def nome_limpo(cls, valor: str | None) -> str | None:
        if valor is None:
            return None
        valor = valor.strip()
        if not valor:
            raise ValueError("Informe o nome da região")
        return valor
