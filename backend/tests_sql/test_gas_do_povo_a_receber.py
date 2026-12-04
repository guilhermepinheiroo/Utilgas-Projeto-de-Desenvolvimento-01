"""
Testes da tabela precos_gas_do_povo e da função gas_do_povo_a_receber,
contra um Postgres/Supabase LOCAL.

Mesmo setup de test_funcoes_venda.py (leia o topo daquele arquivo).
NUNCA aponte para o banco dev ou de produção.
"""

import os
import uuid
from datetime import date

import pytest

try:
    import psycopg
    from psycopg import errors
    from psycopg.types.json import Jsonb
except ImportError:
    pytest.skip('instale: pip install "psycopg[binary]"', allow_module_level=True)

DB_URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not DB_URL, reason="defina TEST_DATABASE_URL (banco LOCAL)")

ANTES_DA_MUDANCA = date(2091, 2, 27)
MUDANCA_DE_PRECO = date(2091, 3, 1)
DEPOIS_DA_MUDANCA = date(2091, 3, 2)
SEM_PRECO_CADASTRADO = date(1991, 5, 10)


@pytest.fixture
def con():
    with psycopg.connect(DB_URL, autocommit=True) as c:
        yield c


@pytest.fixture
def loja(con):
    tag = uuid.uuid4().hex[:8]

    def um(sql, *params):
        return con.execute(sql, params).fetchone()[0]

    ids = {
        "p13": um(
            "insert into public.produtos (nome, categoria, preco, estoque_atual, controla_vazio)"
            " values (%s, 'gas', 115.00, 50, true) returning id",
            f"Botijão P13 {tag}",
        ),
        "p45": um(
            "insert into public.produtos (nome, categoria, preco, estoque_atual, controla_vazio)"
            " values (%s, 'gas', 420.00, 50, true) returning id",
            f"Botijão P45 {tag}",
        ),
        "agua": um(
            "insert into public.produtos (nome, categoria, preco, estoque_atual)"
            " values (%s, 'agua', 18.00, 50) returning id",
            f"Água 20L {tag}",
        ),
    }
    precos = [
        um(
            "insert into public.precos_gas_do_povo (valor, vigente_desde)"
            " values (%s, %s) returning id",
            valor,
            vigente_desde,
        )
        for valor, vigente_desde in ((100.00, date(2091, 1, 1)), (110.50, MUDANCA_DE_PRECO))
    ]
    preco_atual = um(
        "insert into public.precos_gas_do_povo (valor, vigente_desde)"
        " values (125.25, current_date) returning id"
    )

    yield ids, preco_atual

    produtos = list(ids.values())
    con.execute("delete from public.movimentacoes_estoque where produto_id = any(%s)", (produtos,))
    con.execute(
        "delete from public.vendas where id in"
        " (select venda_id from public.itens_venda where produto_id = any(%s))",
        (produtos,),
    )
    con.execute("delete from public.produtos where id = any(%s)", (produtos,))
    con.execute(
        "delete from public.precos_gas_do_povo where id = any(%s)",
        (precos + [preco_atual],),
    )


def vender(con, dia, itens, forma="gas_do_povo", snapshot=False):
    resultado = con.execute(
        "select public.registrar_venda(%s, null)",
        (
            Jsonb(
                {
                    "origem": "portaria",
                    "forma_pagamento": forma,
                    "itens": [
                        {"produto_id": produto, "quantidade": quantidade}
                        for produto, quantidade in itens
                    ],
                }
            ),
        ),
    ).fetchone()[0]
    venda_id = resultado["venda"]["id"]
    con.execute(
        "update public.vendas set criado_em = (%s::date + time '15:00')"
        " at time zone 'America/Sao_Paulo' where id = %s",
        (dia, venda_id),
    )
    if not snapshot:
        con.execute("update public.vendas set valor_caixa = null where id = %s", (venda_id,))
    return venda_id


def a_receber(con, inicio, fim):
    return [
        (dia, recargas, sem_preco, float(valor))
        for dia, recargas, sem_preco, valor in con.execute(
            "select * from public.gas_do_povo_a_receber(%s, %s)", (inicio, fim)
        ).fetchall()
    ]


def test_cada_recarga_usa_o_preco_vigente_no_dia_da_venda(con, loja):
    loja, _ = loja
    vender(con, ANTES_DA_MUDANCA, [(loja["p13"], 2)])
    vender(con, MUDANCA_DE_PRECO, [(loja["p13"], 1)])
    vender(con, DEPOIS_DA_MUDANCA, [(loja["p13"], 1)])

    assert a_receber(con, ANTES_DA_MUDANCA, DEPOIS_DA_MUDANCA) == [
        (ANTES_DA_MUDANCA, 2, 0, 200.0),
        (MUDANCA_DE_PRECO, 1, 0, 110.5),
        (DEPOIS_DA_MUDANCA, 1, 0, 110.5),
    ]


def test_so_conta_p13_de_venda_gas_do_povo(con, loja):
    loja, _ = loja
    vender(con, DEPOIS_DA_MUDANCA, [(loja["p13"], 1), (loja["p45"], 1), (loja["agua"], 2)])
    vender(con, DEPOIS_DA_MUDANCA, [(loja["p13"], 3)], forma="pix")

    assert a_receber(con, DEPOIS_DA_MUDANCA, DEPOIS_DA_MUDANCA) == [
        (DEPOIS_DA_MUDANCA, 1, 0, 110.5)
    ]


def test_venda_cancelada_nao_entra(con, loja):
    loja, _ = loja
    cancelada = vender(con, DEPOIS_DA_MUDANCA, [(loja["p13"], 1)])
    con.execute("select public.cancelar_venda(%s, null)", (cancelada,))

    assert a_receber(con, DEPOIS_DA_MUDANCA, DEPOIS_DA_MUDANCA) == []


def test_recarga_sem_preco_cadastrado_fica_fora_do_valor(con, loja):
    loja, _ = loja
    vender(con, SEM_PRECO_CADASTRADO, [(loja["p13"], 2)])

    assert a_receber(con, SEM_PRECO_CADASTRADO, SEM_PRECO_CADASTRADO) == [
        (SEM_PRECO_CADASTRADO, 2, 2, 0.0)
    ]


def test_periodo_respeita_o_dia_de_brasilia(con, loja):
    loja, _ = loja
    venda_id = vender(con, DEPOIS_DA_MUDANCA, [(loja["p13"], 1)])
    con.execute(
        "update public.vendas set criado_em = (%s::date + time '23:30')"
        " at time zone 'America/Sao_Paulo' where id = %s",
        (DEPOIS_DA_MUDANCA, venda_id),
    )

    assert a_receber(con, DEPOIS_DA_MUDANCA, DEPOIS_DA_MUDANCA) == [
        (DEPOIS_DA_MUDANCA, 1, 0, 110.5)
    ]
    assert a_receber(con, date(2091, 3, 3), date(2091, 3, 3)) == []


def test_relatorio_usa_snapshot_da_venda(con, loja):
    loja, _ = loja
    vender(con, DEPOIS_DA_MUDANCA, [(loja["p13"], 2)], snapshot=True)

    assert a_receber(con, DEPOIS_DA_MUDANCA, DEPOIS_DA_MUDANCA) == [
        (DEPOIS_DA_MUDANCA, 2, 0, 250.5)
    ]


def test_preco_precisa_ser_positivo(con):
    with pytest.raises(errors.CheckViolation):
        con.execute(
            "insert into public.precos_gas_do_povo (valor, vigente_desde) values (0, %s)",
            (date(2092, 1, 1),),
        )


def test_so_um_preco_por_data_de_inicio(con, loja):
    with pytest.raises(errors.UniqueViolation):
        con.execute(
            "insert into public.precos_gas_do_povo (valor, vigente_desde) values (120, %s)",
            (MUDANCA_DE_PRECO,),
        )
