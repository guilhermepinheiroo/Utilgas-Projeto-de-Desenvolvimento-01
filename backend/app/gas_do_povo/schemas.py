from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class PrecoGasDoPovoCreate(BaseModel):
    """Corpo de POST /gas-do-povo/precos."""

    valor: Decimal = Field(
        gt=0,
        max_digits=10,
        decimal_places=2,
        description="Preço de referência do P13 na portaria do governo, em reais",
    )
    vigente_desde: date = Field(description="Primeiro dia em que o preço vale")


class PrecoGasDoPovoUpdate(BaseModel):
    """Corpo de PATCH /gas-do-povo/precos/{id}: só os campos que mudam."""

    valor: Decimal | None = Field(None, gt=0, max_digits=10, decimal_places=2)
    vigente_desde: date | None = None


class PrecoGasDoPovoOut(BaseModel):
    id: int
    valor: float
    vigente_desde: date
    criado_em: datetime


class RecargasDoDia(BaseModel):
    dia: date
    recargas: int
    recargas_sem_preco: int
    valor_a_receber: float


class GasDoPovoAReceber(BaseModel):
    inicio: date
    fim: date
    recargas: int = Field(description="Botijões P13 entregues pelo Gás do Povo no período")
    recargas_sem_preco: int = Field(
        description="Recargas de dias sem preço de referência cadastrado (fora do valor)"
    )
    valor_a_receber: float = Field(description="Recargas × preço de referência vigente no dia")
    por_dia: list[RecargasDoDia] = Field(description="Só os dias com recarga")
