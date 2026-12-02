from datetime import datetime
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from postgrest.exceptions import APIError

from app.core.auth import get_current_user, get_db
from app.core.tempo import FUSO
from app.main import app

DONO = {"id": "00000000-0000-0000-0000-000000000001", "nome": "Roberto", "papel": "admin"}
ATENDENTE = {**DONO, "nome": "Ana", "papel": "operador"}

PRECO = {
    "id": 2,
    "valor": 110.5,
    "vigente_desde": "2026-12-03",
    "criado_em": "2026-11-29T15:00:00+00:00",
}


class Consulta:
    def __init__(self, banco, alvo):
        self._banco = banco
        self._alvo = alvo

    def __getattr__(self, metodo):
        def gravar(*args, **kwargs):
            self._banco.chamadas.append((self._alvo, metodo, args, kwargs))
            return self

        return gravar

    def execute(self):
        resposta = self._banco.respostas.pop(0)
        if isinstance(resposta, Exception):
            raise resposta
        return SimpleNamespace(data=resposta)


class BancoFalso:
    def __init__(self, *respostas):
        self.respostas = list(respostas)
        self.chamadas: list[tuple] = []

    def table(self, nome):
        return Consulta(self, nome)

    def rpc(self, nome, parametros):
        self.chamadas.append((nome, "rpc", (parametros,), {}))
        return Consulta(self, nome)

    def argumentos(self, metodo):
        return [args for _, nome, args, _ in self.chamadas if nome == metodo]


@pytest.fixture
def api():
    app.dependency_overrides[get_current_user] = lambda: DONO
    yield TestClient(app)
    app.dependency_overrides.clear()


def usar(banco: BancoFalso) -> BancoFalso:
    app.dependency_overrides[get_db] = lambda: banco
    return banco


def duplicado():
    return APIError(
        {
            "message": "duplicate key value violates unique constraint",
            "code": "23505",
            "details": None,
            "hint": None,
        }
    )


def test_a_receber_soma_os_dias_do_periodo(api):
    banco = usar(
        BancoFalso(
            [
                {
                    "dia": "2026-11-03",
                    "recargas": 2,
                    "recargas_sem_preco": 0,
                    "valor_a_receber": 200.1,
                },
                {
                    "dia": "2026-11-10",
                    "recargas": 1,
                    "recargas_sem_preco": 0,
                    "valor_a_receber": 100.2,
                },
                {"dia": "2026-11-11", "recargas": 3, "recargas_sem_preco": 3, "valor_a_receber": 0},
            ]
        )
    )

    resposta = api.get(
        "/gas-do-povo/a-receber", params={"inicio": "2026-11-01", "fim": "2026-11-29"}
    )

    assert resposta.status_code == 200, resposta.text
    corpo = resposta.json()
    assert corpo["recargas"] == 6
    assert corpo["recargas_sem_preco"] == 3
    assert corpo["valor_a_receber"] == 300.3
    assert [d["dia"] for d in corpo["por_dia"]] == ["2026-11-03", "2026-11-10", "2026-11-11"]
    assert banco.argumentos("rpc") == [({"p_inicio": "2026-11-01", "p_fim": "2026-11-29"},)]


def test_a_receber_usa_o_mes_atual_ate_hoje_por_padrao(api, monkeypatch):
    monkeypatch.setattr(
        "app.gas_do_povo.router.agora", lambda: datetime(2026, 11, 29, 10, 0, tzinfo=FUSO)
    )
    banco = usar(BancoFalso([]))

    corpo = api.get("/gas-do-povo/a-receber").json()

    assert (corpo["inicio"], corpo["fim"]) == ("2026-11-01", "2026-11-29")
    assert (corpo["recargas"], corpo["valor_a_receber"], corpo["por_dia"]) == (0, 0, [])
    assert banco.argumentos("rpc") == [({"p_inicio": "2026-11-01", "p_fim": "2026-11-29"},)]


@pytest.mark.parametrize(
    "periodo",
    [
        pytest.param({"inicio": "2026-11-29", "fim": "2026-11-01"}, id="inicio-depois-do-fim"),
        pytest.param({"inicio": "2025-01-01", "fim": "2026-11-29"}, id="mais-de-um-ano"),
    ],
)
def test_a_receber_recusa_periodo_invalido(api, periodo):
    banco = usar(BancoFalso())
    assert api.get("/gas-do-povo/a-receber", params=periodo).status_code == 422
    assert banco.chamadas == []


@pytest.mark.parametrize(
    "metodo, caminho",
    [
        ("get", "/gas-do-povo/a-receber"),
        ("get", "/gas-do-povo/precos"),
        ("post", "/gas-do-povo/precos"),
        ("patch", "/gas-do-povo/precos/1"),
    ],
)
def test_so_o_dono_acessa(api, metodo, caminho):
    app.dependency_overrides[get_current_user] = lambda: ATENDENTE
    banco = usar(BancoFalso())

    resposta = api.request(metodo, caminho, json={"valor": 110, "vigente_desde": "2026-12-01"})

    assert resposta.status_code == 403
    assert banco.chamadas == []


def test_lista_precos_do_mais_recente_para_o_mais_antigo(api):
    banco = usar(
        BancoFalso([PRECO, {**PRECO, "id": 1, "valor": 100, "vigente_desde": "2026-06-01"}])
    )

    resposta = api.get("/gas-do-povo/precos")

    assert resposta.status_code == 200
    assert [p["id"] for p in resposta.json()] == [2, 1]
    ordem = [kwargs for _, metodo, _, kwargs in banco.chamadas if metodo == "order"]
    assert ordem == [{"desc": True}]
    assert banco.argumentos("order") == [("vigente_desde",)]


def test_cadastrar_preco_grava_quem_cadastrou(api, monkeypatch):
    monkeypatch.setattr(
        "app.gas_do_povo.router.agora", lambda: datetime(2026, 12, 2, 10, 0, tzinfo=FUSO)
    )
    banco = usar(BancoFalso([PRECO]))

    resposta = api.post(
        "/gas-do-povo/precos", json={"valor": "110.50", "vigente_desde": "2026-12-03"}
    )

    assert resposta.status_code == 201, resposta.text
    assert resposta.json()["valor"] == 110.5
    assert banco.argumentos("insert") == [
        ({"valor": 110.5, "vigente_desde": "2026-12-03", "usuario_id": DONO["id"]},)
    ]


@pytest.mark.parametrize(
    "corpo",
    [
        pytest.param({"valor": 0, "vigente_desde": "2026-12-03"}, id="zero"),
        pytest.param({"valor": -5, "vigente_desde": "2026-12-03"}, id="negativo"),
        pytest.param({"valor": "110.555", "vigente_desde": "2026-12-03"}, id="tres-casas"),
        pytest.param({"valor": 110}, id="sem-data"),
    ],
)
def test_cadastrar_preco_invalido_da_422(api, corpo):
    banco = usar(BancoFalso())
    assert api.post("/gas-do-povo/precos", json=corpo).status_code == 422
    assert banco.chamadas == []


def test_cadastrar_preco_com_data_repetida_da_409(api, monkeypatch):
    monkeypatch.setattr(
        "app.gas_do_povo.router.agora", lambda: datetime(2026, 12, 2, 10, 0, tzinfo=FUSO)
    )
    usar(BancoFalso(duplicado()))

    resposta = api.post("/gas-do-povo/precos", json={"valor": 120, "vigente_desde": "2026-12-03"})

    assert resposta.status_code == 409
    assert "03/12/2026" in resposta.json()["detail"]


def test_corrigir_preco_grava_so_o_que_mudou(api, monkeypatch):
    monkeypatch.setattr(
        "app.gas_do_povo.router.agora", lambda: datetime(2026, 12, 2, 10, 0, tzinfo=FUSO)
    )
    banco = usar(BancoFalso([PRECO], [{**PRECO, "valor": 112}]))

    resposta = api.patch("/gas-do-povo/precos/2", json={"valor": 112})

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["valor"] == 112
    assert banco.argumentos("update") == [({"valor": 112.0, "usuario_id": DONO["id"]},)]
    assert banco.argumentos("eq") == [("id", 2), ("id", 2)]


def test_corrigir_preco_vigente_e_bloqueado(api, monkeypatch):
    monkeypatch.setattr(
        "app.gas_do_povo.router.agora", lambda: datetime(2026, 12, 2, 10, 0, tzinfo=FUSO)
    )
    banco = usar(
        BancoFalso([{"id": 1, "vigente_desde": "2026-12-01"}])
    )

    resposta = api.patch("/gas-do-povo/precos/1", json={"valor": 112})

    assert resposta.status_code == 422
    assert banco.argumentos("update") == []


def test_corrigir_preco_inexistente_da_404(api):
    usar(BancoFalso([]))
    assert api.patch("/gas-do-povo/precos/99", json={"valor": 112}).status_code == 404


def test_corrigir_preco_sem_campos_da_422(api, monkeypatch):
    monkeypatch.setattr(
        "app.gas_do_povo.router.agora", lambda: datetime(2026, 12, 2, 10, 0, tzinfo=FUSO)
    )
    banco = usar(BancoFalso([PRECO]))
    assert api.patch("/gas-do-povo/precos/2", json={"valor": None}).status_code == 422
    assert banco.argumentos("update") == []


def test_corrigir_para_data_que_ja_tem_preco_da_409(api, monkeypatch):
    monkeypatch.setattr(
        "app.gas_do_povo.router.agora", lambda: datetime(2026, 12, 2, 10, 0, tzinfo=FUSO)
    )
    usar(BancoFalso([PRECO], duplicado()))

    resposta = api.patch("/gas-do-povo/precos/2", json={"vigente_desde": "2026-12-04"})

    assert resposta.status_code == 409
    assert "04/12/2026" in resposta.json()["detail"]


def test_preco_vigente_pode_ser_consultado_por_operador(api, monkeypatch):
    monkeypatch.setattr(
        "app.gas_do_povo.router.agora", lambda: datetime(2026, 12, 4, 10, 0, tzinfo=FUSO)
    )
    app.dependency_overrides[get_current_user] = lambda: ATENDENTE
    usar(BancoFalso([PRECO]))

    resposta = api.get("/gas-do-povo/preco-vigente")

    assert resposta.status_code == 200
    assert resposta.json()["valor"] == 110.5


def test_preco_passado_nao_pode_ser_cadastrado(api, monkeypatch):
    monkeypatch.setattr(
        "app.gas_do_povo.router.agora", lambda: datetime(2026, 12, 2, 10, 0, tzinfo=FUSO)
    )
    banco = usar(BancoFalso())

    resposta = api.post("/gas-do-povo/precos", json={"valor": 120, "vigente_desde": "2026-12-01"})

    assert resposta.status_code == 422
    assert banco.chamadas == []
