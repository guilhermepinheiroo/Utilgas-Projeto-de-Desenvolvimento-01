import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.auth import get_current_user, get_db
from app.core.config import settings
from app.main import app
from tests.banco_falso import BancoFalso


@pytest.fixture
def client():
    app.dependency_overrides[get_current_user] = lambda: {
        "id": "admin-1",
        "nome": "Roberto",
        "papel": "admin",
    }
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_cadastro_cria_solicitacao_sem_entregar_sessao(client, monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", "https://x.supabase.co")
    monkeypatch.setattr(settings, "supabase_service_key", "sb_secret_x")
    chamadas = []

    def criar(url, **kwargs):
        chamadas.append((url, kwargs))
        return httpx.Response(200, json={"user": {"id": "novo-1"}})

    monkeypatch.setattr(httpx, "post", criar)

    resposta = client.post(
        "/auth/cadastro",
        json={"nome": "Novo Usuário", "email": " Novo@Example.com ", "senha": "senha123"},
    )

    assert resposta.status_code == 202
    assert "Aguarde a aprovação" in resposta.json()["mensagem"]
    assert "access_token" not in resposta.json()
    assert chamadas[0][0] == "https://x.supabase.co/auth/v1/admin/users"
    assert chamadas[0][1]["json"] == {
        "email": "novo@example.com",
        "password": "senha123",
        "email_confirm": True,
        "user_metadata": {"nome": "Novo Usuário"},
    }


def test_cadastro_invalido_nao_chama_supabase(client, monkeypatch):
    monkeypatch.setattr(httpx, "post", lambda *args, **kwargs: pytest.fail("não deveria chamar"))

    resposta = client.post(
        "/auth/cadastro",
        json={"nome": "A", "email": "email-invalido", "senha": "123"},
    )

    assert resposta.status_code == 422


def test_login_pendente_nao_entrega_sessao(client, monkeypatch):
    monkeypatch.setattr(settings, "supabase_url", "https://x.supabase.co")
    monkeypatch.setattr(settings, "supabase_service_key", "sb_secret_x")
    monkeypatch.setattr(
        httpx,
        "post",
        lambda *args, **kwargs: httpx.Response(
            200,
            json={"access_token": "a", "refresh_token": "r", "user": {"id": "novo-1"}},
        ),
    )
    app.dependency_overrides[get_db] = lambda: BancoFalso(
        {"data": [
            {
                "id": "novo-1",
                "nome": "Novo Usuário",
                "papel": "operador",
                "ativo": False,
                "status_acesso": "pendente",
            }
        ]}
    )

    resposta = client.post("/auth/login", json={"email": "novo@example.com", "senha": "senha123"})

    assert resposta.status_code == 403
    assert "Aguarde a aprovação" in resposta.json()["detail"]
