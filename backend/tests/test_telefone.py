from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.clientes.router import _aplicar_busca
from app.core.auth import get_current_user, get_db
from app.core.telefone import telefone_nacional
from app.entregas.router import _dados_entregador
from app.main import app
from tests.test_clientes_vendas import USUARIO, FakeDB, cliente_row, usar_db

COPIADO_DO_WHATSAPP = "+55 53 98812-4477"


@pytest.fixture
def client():
    app.dependency_overrides[get_current_user] = lambda: USUARIO
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.mark.parametrize(
    "digitado, esperado",
    [
        pytest.param(COPIADO_DO_WHATSAPP, "53988124477", id="celular-copiado-do-whatsapp"),
        pytest.param("5553988124477", "53988124477", id="celular-com-55-sem-mais"),
        pytest.param("+55 53 3222-1234", "5332221234", id="fixo-com-55"),
        pytest.param("(53) 98812-4477", "53988124477", id="celular-formatado"),
        pytest.param("(55) 99123-4567", "55991234567", id="ddd-55-de-santa-maria"),
        pytest.param("5332221234", "5332221234", id="fixo-sem-55"),
        pytest.param("", "", id="vazio"),
        pytest.param(None, "", id="nulo"),
    ],
)
def test_telefone_nacional(digitado, esperado):
    assert telefone_nacional(digitado) == esperado


class ConsultaQueGuardaFiltros:
    def __init__(self, filtros: list, resposta: list):
        self._filtros = filtros
        self._resposta = resposta

    def __getattr__(self, nome):
        def guardar(*args, **_kwargs):
            self._filtros.append((nome, args))
            return self

        return guardar

    def execute(self):
        return SimpleNamespace(data=self._resposta, count=None)


class BancoQueGuardaFiltros:
    def __init__(self):
        self.filtros: list = []

    def table(self, _nome):
        return ConsultaQueGuardaFiltros(self.filtros, [])


def test_cadastro_de_cliente_grava_o_numero_sem_o_55_do_pais(client):
    db = usar_db(FakeDB(1, [cliente_row()], []))
    resposta = client.post(
        "/clientes", json={"nome": "Maria Souza", "telefone": COPIADO_DO_WHATSAPP}
    )
    assert resposta.status_code == 201, resposta.text
    assert db.rpcs[0][1]["p_cliente"]["telefone"] == "53988124477"


def test_cadastro_de_cliente_continua_recusando_numero_incompleto(client):
    db = usar_db(FakeDB())
    resposta = client.post("/clientes", json={"nome": "Maria Souza", "telefone": "+55 53 98812"})
    assert resposta.status_code == 422
    assert db.rpcs == []


def test_busca_do_atendimento_procura_o_numero_sem_o_55_do_pais(client):
    db = BancoQueGuardaFiltros()
    app.dependency_overrides[get_db] = lambda: db
    resposta = client.get("/clientes/por-telefone/5553988124477")
    assert resposta.status_code == 404
    assert ("eq", ("telefone", "53988124477")) in db.filtros


def test_busca_da_lista_de_clientes_acha_numero_colado_do_whatsapp():
    filtros: list = []
    _aplicar_busca(ConsultaQueGuardaFiltros(filtros, []), COPIADO_DO_WHATSAPP)
    [(_, (condicoes,))] = filtros
    assert "telefone.ilike.*53988124477*" in condicoes.split(",")


def test_cadastro_de_entregador_grava_o_numero_sem_o_55_do_pais():
    dados = _dados_entregador(
        {
            "nome": "João Pereira",
            "telefone": "+55 53 99876-5432",
            "cpf": "529.982.247-25",
            "tipo_veiculo": "Moto",
            "placa": "IXY1A23",
        }
    )
    assert dados["telefone"] == "53998765432"
