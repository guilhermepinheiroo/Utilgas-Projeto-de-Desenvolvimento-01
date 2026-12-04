import pytest
from fastapi.testclient import TestClient

from app.core.auth import get_current_user, get_db
from app.main import app
from tests.banco_falso import BancoFalso

ADMIN = {"id": "admin-1", "nome": "Roberto", "papel": "admin"}
OPERADOR = {"id": "operador-1", "nome": "Ana", "papel": "operador"}


@pytest.fixture
def client():
    app.dependency_overrides[get_current_user] = lambda: ADMIN
    yield TestClient(app)
    app.dependency_overrides.clear()


def usar_db(banco):
    app.dependency_overrides[get_db] = lambda: banco


def test_admin_aprova_solicitacao_como_operador(client):
    banco = BancoFalso(
        {"data": [
            {
                "id": "novo-1",
                "nome": "Novo Usuário",
                "email": "novo@example.com",
                "status_acesso": "aprovado",
                "criado_em": "2026-12-01T10:00:00+00:00",
                "decidido_em": "2026-12-02T10:00:00+00:00",
            }
        ]}
    )
    usar_db(banco)

    resposta = client.post("/admin/solicitacoes/novo-1/aprovar")

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["status_acesso"] == "aprovado"
    atualizacao = banco.gravado("update")[0]
    assert atualizacao["status_acesso"] == "aprovado"
    assert atualizacao["ativo"] is True
    assert atualizacao["papel"] == "operador"
    assert atualizacao["decidido_por"] == ADMIN["id"]
    assert atualizacao["decidido_em"]


def test_aprovacao_so_pode_ser_feita_por_admin(client):
    app.dependency_overrides[get_current_user] = lambda: OPERADOR
    banco = BancoFalso()
    usar_db(banco)

    resposta = client.post("/admin/solicitacoes/novo-1/aprovar")

    assert resposta.status_code == 403
    assert banco.executadas == []


def test_reabrir_solicitacao_limpa_decisao_e_mantem_acesso_bloqueado(client):
    banco = BancoFalso(
        {"data": [
            {
                "id": "novo-1",
                "nome": "Novo Usuário",
                "email": "novo@example.com",
                "status_acesso": "pendente",
                "criado_em": "2026-12-01T10:00:00+00:00",
                "decidido_em": None,
            }
        ]}
    )
    usar_db(banco)

    resposta = client.post("/admin/solicitacoes/novo-1/reabrir")

    assert resposta.status_code == 200, resposta.text
    atualizacao = banco.gravado("update")[0]
    assert atualizacao == {
        "status_acesso": "pendente",
        "ativo": False,
        "papel": "operador",
        "decidido_por": None,
        "decidido_em": None,
    }


def test_listagem_admin_inclui_regioes_inativas(client):
    banco = BancoFalso(
        {
            "data": [
                {"id": 1, "nome": "Centro", "taxa_entrega": 8, "ativo": True},
                {"id": 2, "nome": "Interior", "taxa_entrega": 12, "ativo": False},
            ]
        }
    )
    usar_db(banco)

    resposta = client.get("/admin/regioes")

    assert resposta.status_code == 200, resposta.text
    assert [r["ativo"] for r in resposta.json()] == [True, False]
