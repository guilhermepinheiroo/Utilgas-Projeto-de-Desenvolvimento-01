"""Ações exclusivas de administração de acesso e regiões."""

from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from postgrest.exceptions import APIError
from supabase import Client

from app.admin.schemas import (
    RegiaoAdminOut,
    RegiaoCreate,
    RegiaoUpdate,
    SolicitacaoAcessoOut,
)
from app.core.auth import get_db, require_admin
from app.core.tempo import agora

router = APIRouter(
    prefix="/admin",
    tags=["Administração"],
    dependencies=[Depends(require_admin)],
)


@router.get("/solicitacoes", response_model=list[SolicitacaoAcessoOut])
def listar_solicitacoes(
    status_acesso: Literal["pendente", "recusado"] = Query("pendente"),
    db: Client = Depends(get_db),
):
    return (
        db.table("perfis")
        .select("id, nome, email, status_acesso, criado_em, decidido_em")
        .eq("status_acesso", status_acesso)
        .order("criado_em")
        .execute()
        .data
    )


def _alterar_status(
    db: Client,
    usuario_id: str,
    estado_atual: str,
    estado_novo: str,
    ativo: bool,
    administrador_id: str,
):
    agora_iso = agora().isoformat()
    atualizacao = {
        "status_acesso": estado_novo,
        "ativo": ativo,
        "papel": "operador",
        "decidido_por": administrador_id if estado_novo != "pendente" else None,
        "decidido_em": agora_iso if estado_novo != "pendente" else None,
    }
    resultado = (
        db.table("perfis")
        .update(atualizacao)
        .eq("id", usuario_id)
        .eq("status_acesso", estado_atual)
        .select("id, nome, email, status_acesso, criado_em, decidido_em")
        .execute()
        .data
    )
    if resultado:
        return resultado[0]

    existe = db.table("perfis").select("id").eq("id", usuario_id).limit(1).execute().data
    if not existe:
        raise HTTPException(404, "Solicitação não encontrada")
    raise HTTPException(409, "A solicitação já foi atualizada")


@router.post("/solicitacoes/{usuario_id}/aprovar", response_model=SolicitacaoAcessoOut)
def aprovar_solicitacao(
    usuario_id: str,
    db: Client = Depends(get_db),
    administrador: dict = Depends(require_admin),
):
    return _alterar_status(db, usuario_id, "pendente", "aprovado", True, administrador["id"])


@router.post("/solicitacoes/{usuario_id}/recusar", response_model=SolicitacaoAcessoOut)
def recusar_solicitacao(
    usuario_id: str,
    db: Client = Depends(get_db),
    administrador: dict = Depends(require_admin),
):
    return _alterar_status(db, usuario_id, "pendente", "recusado", False, administrador["id"])


@router.post("/solicitacoes/{usuario_id}/reabrir", response_model=SolicitacaoAcessoOut)
def reabrir_solicitacao(
    usuario_id: str,
    db: Client = Depends(get_db),
):
    return _alterar_status(db, usuario_id, "recusado", "pendente", False, "")


def _executar_regiao(query, nome: str):
    try:
        return query.execute().data
    except APIError as e:
        if e.code == "23505":
            raise HTTPException(409, f"Já existe uma região chamada {nome}.") from e
        raise


@router.get("/regioes", response_model=list[RegiaoAdminOut])
def listar_regioes_admin(db: Client = Depends(get_db)):
    return db.table("regioes").select("id, nome, taxa_entrega, ativo").order("nome").execute().data


@router.post("/regioes", response_model=RegiaoAdminOut, status_code=201)
def criar_regiao(dados: RegiaoCreate, db: Client = Depends(get_db)):
    nome = dados.nome
    linhas = _executar_regiao(
        db.table("regioes")
        .insert({"nome": nome, "taxa_entrega": float(dados.taxa_entrega), "ativo": True})
        .select("id, nome, taxa_entrega, ativo"),
        nome,
    )
    return linhas[0]


@router.patch("/regioes/{regiao_id}", response_model=RegiaoAdminOut)
def atualizar_regiao(
    regiao_id: int,
    dados: RegiaoUpdate,
    db: Client = Depends(get_db),
):
    campos = dados.model_dump(exclude_unset=True)
    if not campos or any(valor is None for valor in campos.values()):
        raise HTTPException(422, "Informe ao menos um campo válido para atualizar")
    if "taxa_entrega" in campos:
        campos["taxa_entrega"] = float(Decimal(campos["taxa_entrega"]))
    nome = campos.get("nome", f"#{regiao_id}")
    linhas = _executar_regiao(
        db.table("regioes")
        .update(campos)
        .eq("id", regiao_id)
        .select("id, nome, taxa_entrega, ativo"),
        nome,
    )
    if not linhas:
        raise HTTPException(404, "Região não encontrada")
    return linhas[0]
