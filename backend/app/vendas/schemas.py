from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

Origem = Literal["atendimento", "portaria"]
FormaPagamento = Literal[
    "pix", "dinheiro", "cartao_credito", "cartao_debito", "gas_do_povo"
]
StatusVenda = Literal["pendente", "concluida", "cancelada"]


class ItemVendaIn(BaseModel):
    produto_id: int
    quantidade: int = Field(gt=0)
    desconto: float = Field(0, ge=0, description="Desconto total do item em R$")


class VendaCreate(BaseModel):
    """Corpo do POST /vendas (botão 'Registrar Venda').

    Preço unitário e taxa de entrega NÃO vêm do front: o servidor lê o preço
    do produto e a taxa da região do endereço.
    """

    origem: Origem
    cliente_id: int | None = Field(
        None, description="Obrigatório no atendimento; opcional na portaria"
    )
    endereco_id: int | None = Field(None, description="Obrigatório no atendimento (gera entrega)")
    forma_pagamento: FormaPagamento
    maquininha_id: int | None = Field(
        None, description="Obrigatória no pagamento com cartão; proibida nas outras formas"
    )
    bandeira_id: int | None = Field(
        None, description="Obrigatória no pagamento com cartão; proibida nas outras formas"
    )
    observacao_entregador: str | None = None
    itens: list[ItemVendaIn] = Field(min_length=1)


class ItemVendaOut(BaseModel):
    produto_id: int
    produto_nome: str
    categoria: str | None = None
    quantidade: int
    preco_unitario: float
    desconto: float
    subtotal: float


class FrequenciaRecalculada(BaseModel):
    """Bloco 'Recálculo de frequência' do modal Venda registrada."""

    anterior_dias: int | None = None
    nova_dias: int | None = None
    recompra_prevista_em_dias: int | None = None
    dentro_da_janela_de_contato: bool | None = None


class EntregaCriada(BaseModel):
    """Bloco 'Entrega' do modal Venda registrada."""

    id: int
    status: str
    regiao: str | None = None
    entregador_id: int | None = None


class VendaOut(BaseModel):
    id: int
    criado_em: datetime
    origem: Origem
    cliente_id: int | None = None
    cliente_nome: str | None = None
    cliente_cpf: str | None = None
    cliente_telefone: str | None = None
    forma_pagamento: FormaPagamento
    maquininha_id: int | None = None
    maquininha_nome: str | None = None
    bandeira_id: int | None = None
    bandeira_nome: str | None = None
    subtotal: float
    desconto: float
    taxa_entrega: float
    total: float
    valor_caixa: float | None = None
    status: StatusVenda
    itens: list[ItemVendaOut]
    entrega: EntregaCriada | None = None
    # Preenchido apenas na resposta do POST /vendas:
    frequencia: FrequenciaRecalculada | None = None


class TotaisVendas(BaseModel):
    """Totais do período filtrado. Vendas canceladas não entram."""

    total_vendas: float
    quantidade_vendas: int
    clientes_atendidos: int
    ticket_medio: float


class VendasLista(BaseModel):
    totais: TotaisVendas
    itens: list[VendaOut]
    total: int = Field(description="Quantidade de vendas encontradas (antes da paginação)")
    pagina: int
    tamanho: int
