"""Módulo Gás do Povo: preço de referência e valor a receber do governo — Back-end 1."""

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from postgrest.exceptions import APIError
from supabase import Client

from app.core.auth import get_db, require_admin
from app.core.tempo import agora
from app.gas_do_povo.schemas import (
    GasDoPovoAReceber,
    PrecoGasDoPovoCreate,
    PrecoGasDoPovoOut,
    PrecoGasDoPovoUpdate,
    RecargasDoDia,
)

router = APIRouter(
    prefix="/gas-do-povo", tags=["Gás do Povo"], dependencies=[Depends(require_admin)]
)
consulta_router = APIRouter(prefix="/gas-do-povo", tags=["Gás do Povo"])

MAX_DIAS = 366


def _periodo(inicio: date | None, fim: date | None) -> tuple[date, date]:
    fim = fim or agora().date()
    inicio = inicio or fim.replace(day=1)
    if inicio > fim:
        raise HTTPException(422, "inicio não pode ser depois de fim")
    if (fim - inicio).days > MAX_DIAS:
        raise HTTPException(422, f"Período máximo de {MAX_DIAS} dias")
    return inicio, fim


def _gravar_preco(query, vigente_desde: date | None) -> list[dict]:
    try:
        return query.execute().data
    except APIError as e:
        if e.code == "23505":
            dia = vigente_desde.strftime("%d/%m/%Y") if vigente_desde else "essa data"
            raise HTTPException(
                409, f"Já existe um preço que começa em {dia}: corrija o valor dele"
            ) from e
        raise


@consulta_router.get("/preco-vigente", response_model=PrecoGasDoPovoOut)
def preco_vigente(db: Client = Depends(get_db)):
    """Preço da Caixa vigente para exibir ao operador antes de registrar a venda."""
    linhas = (
        db.table("precos_gas_do_povo")
        .select("id, valor, vigente_desde, criado_em")
        .lte("vigente_desde", agora().date().isoformat())
        .order("vigente_desde", desc=True)
        .limit(1)
        .execute()
        .data
    )
    if not linhas:
        raise HTTPException(404, "O preço do Gás do Povo ainda não foi cadastrado")
    return linhas[0]


@router.get("/a-receber", response_model=GasDoPovoAReceber)
def a_receber(
    inicio: date | None = Query(None, description="Padrão: dia 1 do mês"),
    fim: date | None = Query(None, description="Padrão: hoje"),
    db: Client = Depends(get_db),
):
    """Quanto a Caixa deve pelas recargas do Gás do Povo no período.

    Usa o valor da Caixa salvo na venda; registros antigos sem snapshot usam o
    preço de referência vigente no dia. Recargas sem preço aparecem em
    `recargas_sem_preco` e ficam fora do valor.
    O sistema não registra o pagamento da Caixa: o valor é para conferir
    com o extrato.
    """
    inicio, fim = _periodo(inicio, fim)
    periodo = {"p_inicio": inicio.isoformat(), "p_fim": fim.isoformat()}
    linhas = db.rpc("gas_do_povo_a_receber", periodo).execute().data
    dias = [RecargasDoDia(**linha) for linha in linhas]
    valor = sum((Decimal(str(d.valor_a_receber)) for d in dias), Decimal(0))
    return GasDoPovoAReceber(
        inicio=inicio,
        fim=fim,
        recargas=sum(d.recargas for d in dias),
        recargas_sem_preco=sum(d.recargas_sem_preco for d in dias),
        valor_a_receber=float(valor),
        por_dia=dias,
    )


@router.get("/precos", response_model=list[PrecoGasDoPovoOut])
def listar_precos(db: Client = Depends(get_db)):
    """Histórico do preço de referência do P13, do mais recente para o mais antigo."""
    return (
        db.table("precos_gas_do_povo")
        .select("id, valor, vigente_desde, criado_em")
        .order("vigente_desde", desc=True)
        .execute()
        .data
    )


@router.post("/precos", response_model=PrecoGasDoPovoOut, status_code=201)
def cadastrar_preco(
    dados: PrecoGasDoPovoCreate,
    db: Client = Depends(get_db),
    usuario: dict = Depends(require_admin),
):
    """Cadastra o preço de uma portaria nova.

    Vale a partir de `vigente_desde` até o próximo preço cadastrado. 409 se
    já existe preço com a mesma data de início.
    """
    if dados.vigente_desde < agora().date():
        raise HTTPException(422, "A vigência do preço deve ser hoje ou uma data futura")
    novo = {
        "valor": float(dados.valor),
        "vigente_desde": dados.vigente_desde.isoformat(),
        "usuario_id": usuario["id"],
    }
    return _gravar_preco(db.table("precos_gas_do_povo").insert(novo), dados.vigente_desde)[0]


@router.patch("/precos/{preco_id}", response_model=PrecoGasDoPovoOut)
def corrigir_preco(
    preco_id: int,
    dados: PrecoGasDoPovoUpdate,
    db: Client = Depends(get_db),
    usuario: dict = Depends(require_admin),
):
    """Corrige apenas preços futuros; valores já vigentes preservam o histórico."""
    atuais = (
        db.table("precos_gas_do_povo")
        .select("id, vigente_desde")
        .eq("id", preco_id)
        .limit(1)
        .execute()
        .data
    )
    if not atuais:
        raise HTTPException(404, "Preço não encontrado")
    if date.fromisoformat(str(atuais[0]["vigente_desde"])) <= agora().date():
        raise HTTPException(
            422, "Preços já vigentes não podem ser alterados; cadastre um novo valor"
        )

    campos = {}
    if dados.valor is not None:
        campos["valor"] = float(dados.valor)
    if dados.vigente_desde is not None:
        campos["vigente_desde"] = dados.vigente_desde.isoformat()
    if not campos:
        raise HTTPException(422, "Informe o valor ou a data de início")
    if dados.vigente_desde is not None and dados.vigente_desde < agora().date():
        raise HTTPException(422, "A vigência do preço deve ser hoje ou uma data futura")

    linhas = _gravar_preco(
        db.table("precos_gas_do_povo")
        .update({**campos, "usuario_id": usuario["id"]})
        .eq("id", preco_id),
        dados.vigente_desde,
    )
    if not linhas:
        raise HTTPException(404, "Preço não encontrado")
    return linhas[0]
