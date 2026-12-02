import { useEffect, useRef, useState } from "react";
import { CampoBusca } from "../components/CampoBusca";
import { CardResumo } from "../components/CardResumos";
import { Filtro } from "../components/clientes/Filtro";
import { FiltroCard } from "../components/FiltroCard";
import { ModalSelecionarCliente } from "../components/ModalSelecionarCliente";
import { Paginacao } from "../components/clientes/Paginacao";
import { CartaoVenda } from "../components/vendas/CartaoVenda";
import { FiltroClienteCard } from "../components/vendas/FiltroClienteCard";
import { ModalDetalheVenda } from "../components/vendas/ModalDetalheVenda";
import {
  opcoesOrdenacao,
  opcoesPagamento,
  opcoesPeriodoVendas,
  opcoesStatusVenda,
  rotulosPagamento,
  rotulosStatusVenda,
} from "../constants/Vendas";
import { useVendas } from "../hooks/UseVendas";
import type { Cliente } from "../types/clientes";
import type { FiltrosVendas, RegistroVenda } from "../types/Vendas";
import { buscarTodasVendas } from "../services/Vendas";
import { mensagemDeErro } from "../services/Api";
import { dataParaIso, formatarDataHora } from "../utils/FormataData";
import { formatarCentavos } from "../utils/FormatacaoMoeda";
import { formatarNumero } from "../utils/FormataNumero";

import iconeCalendario from "../assets/telavendas/icon-calendario.png";
import iconeDinheiro from "../assets/telavendas/icon-dinheiro-vivo.png";
import iconePerfil from "../assets/telavendas/icon-perfil.png";
import iconeSetaBaixo from "../assets/telaclientes/icon-filtro-seta-baixo.png";

type PeriodoRelatorio = "1dia" | "7dias" | "1mes" | "6meses" | "1ano";

const opcoesPeriodoRelatorio: { valor: PeriodoRelatorio; rotulo: string }[] = [
  { valor: "1dia", rotulo: "1 dia" },
  { valor: "7dias", rotulo: "7 dias" },
  { valor: "1mes", rotulo: "1 mês" },
  { valor: "6meses", rotulo: "6 meses" },
  { valor: "1ano", rotulo: "1 ano" },
];

function calcularIntervaloRelatorio(periodo: PeriodoRelatorio) {
  const hoje = new Date();
  const fim = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const inicio = new Date(fim);

  if (periodo === "7dias") inicio.setDate(inicio.getDate() - 6);
  const meses =
    periodo === "1mes" ? 1 : periodo === "6meses" ? 6 : periodo === "1ano" ? 12 : 0;
  if (meses > 0) {
    const dia = inicio.getDate();
    inicio.setDate(1);
    inicio.setMonth(inicio.getMonth() - meses);
    const ultimoDia = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0).getDate();
    inicio.setDate(Math.min(dia, ultimoDia));
  }

  return { dataInicio: dataParaIso(inicio), dataFim: dataParaIso(fim) };
}

function escaparHtml(valor: string) {
  return valor.replace(/[&<>"']/g, (caractere) => `&#${caractere.charCodeAt(0)};`);
}

function gerarHtmlRelatorio(
  vendas: RegistroVenda[],
  filtros: FiltrosVendas,
  nomeCliente: string | null,
  periodo: PeriodoRelatorio
) {
  const grupos = [
    {
      titulo: "Vendas — Gás do Povo",
      vendas: vendas.filter((venda) => venda.pagamento === "gas_do_povo"),
    },
    {
      titulo: "Vendas — demais formas de pagamento",
      vendas: vendas.filter((venda) => venda.pagamento !== "gas_do_povo"),
    },
  ];

  const totalGeral = vendas
    .filter((venda) => venda.status !== "cancelado")
    .reduce((soma, venda) => soma + venda.totalCentavos, 0);

  const linhasGrupo = (itens: RegistroVenda[]) =>
    itens.length
      ? itens
          .map((venda) => {
            const dataHora = formatarDataHora(venda.dataHora);
            const produtos = venda.itens
              .map(
                (item) =>
                  `${escaparHtml(item.produtoNome)} × ${item.quantidade}`
              )
              .join("<br>");

            return `<tr>
              <td>#${venda.numero}</td>
              <td>${dataHora.data} ${dataHora.hora}</td>
              <td>${escaparHtml(venda.cliente?.nome ?? "Cliente Indefinido")}</td>
              <td>${produtos}</td>
              <td>${escaparHtml(rotulosPagamento[venda.pagamento])}</td>
              <td>${escaparHtml(rotulosStatusVenda[venda.status])}</td>
              <td class="valor">${formatarCentavos(venda.totalCentavos)}</td>
            </tr>`;
          })
          .join("")
      : '<tr><td class="vazio" colspan="7">Nenhuma venda neste grupo.</td></tr>';

  const conteudoGrupos = grupos
    .map((grupo) => {
      const vendasValidas = grupo.vendas.filter((venda) => venda.status !== "cancelado");
      const total = vendasValidas.reduce((soma, venda) => soma + venda.totalCentavos, 0);
      return `<section>
        <h2>${grupo.titulo}</h2>
        <p class="resumo">${vendasValidas.length} venda(s) válida(s) · Total: ${formatarCentavos(total)}</p>
        <table>
          <thead><tr>
            <th>Pedido</th><th>Data e hora</th><th>Cliente</th><th>Itens</th>
            <th>Pagamento</th><th>Status</th><th class="valor">Total</th>
          </tr></thead>
          <tbody>${linhasGrupo(grupo.vendas)}</tbody>
        </table>
      </section>`;
    })
    .join("");

  const rotuloPeriodo =
    opcoesPeriodoRelatorio.find((opcao) => opcao.valor === periodo)?.rotulo ?? periodo;
  const cliente = filtros.clienteId
    ? escaparHtml(nomeCliente ?? "Cliente selecionado")
    : "Todos os clientes";
  const status = filtros.status === "todos" ? "Todos os status" : rotulosStatusVenda[filtros.status];
  const busca = filtros.busca.trim() ? ` · Busca: ${escaparHtml(filtros.busca.trim())}` : "";

  return `<!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="UTF-8" />
        <title>Relatório de Vendas</title>
        <style>
          @page { size: landscape; margin: 14mm; }
          body { font-family: Arial, sans-serif; color: #17231d; padding: 8px; }
          h1 { margin: 0 0 6px; }
          h2 { margin: 28px 0 4px; color: #245c39; }
          p { color: #66736b; margin: 0 0 14px; }
          .resumo { margin-bottom: 10px; }
          .total-geral { margin: 14px 0 24px; font-size: 16px; font-weight: bold; color: #17231d; }
          table { border-collapse: collapse; width: 100%; margin-top: 10px; font-size: 11px; }
          th, td { border: 1px solid #d5ddd8; padding: 7px; text-align: left; vertical-align: top; }
          th { background: #eaf1ed; }
          .valor { text-align: right; white-space: nowrap; }
          .vazio { text-align: center; color: #66736b; padding: 14px; }
          section { break-inside: avoid; }
          @media print { body { padding: 0; } }
        </style>
      </head>
      <body>
        <h1>Relatório de Vendas</h1>
        <p>Período: ${rotuloPeriodo} · ${cliente} · ${status} · Todas as formas de pagamento${busca}</p>
        <p>Emitido em ${new Date().toLocaleString("pt-BR")}. Vendas canceladas aparecem na lista, mas não entram nos totais.</p>
        <p class="total-geral">Total geral válido: ${formatarCentavos(totalGeral)}</p>
        ${conteudoGrupos}
        <script>window.addEventListener("load", () => window.print());</script>
      </body>
    </html>`;
}

export function Vendas() {
  const historico = useVendas();
  const [selecionandoCliente, setSelecionandoCliente] = useState(false);
  const [clienteFiltrado, setClienteFiltrado] = useState<Cliente | null>(null);
  const [vendaAberta, setVendaAberta] = useState<RegistroVenda | null>(null);
  const [gerandoRelatorio, setGerandoRelatorio] = useState(false);
  const [erroRelatorio, setErroRelatorio] = useState<string | null>(null);
  const menuRelatorioRef = useRef<HTMLDetailsElement>(null);

  const { resumo } = historico;

  useEffect(() => {
    function fecharAoClicarFora(evento: PointerEvent) {
      const menu = menuRelatorioRef.current;
      if (menu?.open && evento.target instanceof Node && !menu.contains(evento.target)) {
        menu.open = false;
      }
    }

    function fecharAoPressionarEsc(evento: KeyboardEvent) {
      const menu = menuRelatorioRef.current;
      if (evento.key === "Escape" && menu?.open) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    }

    document.addEventListener("pointerdown", fecharAoClicarFora);
    document.addEventListener("keydown", fecharAoPressionarEsc);

    return () => {
      document.removeEventListener("pointerdown", fecharAoClicarFora);
      document.removeEventListener("keydown", fecharAoPressionarEsc);
    };
  }, []);

  async function gerarRelatorio(periodo: PeriodoRelatorio) {
    setErroRelatorio(null);
    const janela = window.open("", "_blank");
    if (!janela) {
      setErroRelatorio("Permita pop-ups para abrir o relatório de vendas.");
      return;
    }

    janela.document.write(
      "<!doctype html><html lang='pt-BR'><head><meta charset='UTF-8'><title>Relatório de Vendas</title></head><body><p>Preparando relatório...</p></body></html>"
    );
    setGerandoRelatorio(true);

    try {
      const intervalo = calcularIntervaloRelatorio(periodo);
      const filtros = {
        ...historico.filtros,
        pagamento: "todos" as const,
        busca: historico.filtros.busca.trim(),
        ordenacao: "recentes" as const,
        ...intervalo,
      };
      const vendas = await buscarTodasVendas(filtros);
      janela.document.open();
      janela.document.write(
        gerarHtmlRelatorio(vendas, filtros, clienteFiltrado?.nome ?? null, periodo)
      );
      janela.document.close();
      janela.focus();
    } catch (erro) {
      janela.close();
      setErroRelatorio(mensagemDeErro(erro));
    } finally {
      setGerandoRelatorio(false);
    }
  }

  function filtrarPorCliente(cliente: Cliente) {
    setClienteFiltrado(cliente);
    historico.alterarFiltro("clienteId", cliente.id);
    setSelecionandoCliente(false);
  }

  function limparCliente() {
    setClienteFiltrado(null);
    historico.alterarFiltro("clienteId", null);
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-neutral-900">Histórico de Vendas</h1>
        <details ref={menuRelatorioRef} className="relative">
          <summary
            title="Escolher o período do relatório"
            className="flex cursor-pointer list-none items-center gap-2 rounded-md bg-sidebar px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sidebar-ativo focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar"
          >
            {gerandoRelatorio ? "Gerando relatório..." : "Gerar relatório"}
            <img src={iconeSetaBaixo} alt="" className="size-3 object-contain brightness-0 invert" />
          </summary>
          <div
            role="menu"
            aria-label="Período do relatório"
            className="absolute right-0 z-20 mt-2 min-w-40 overflow-hidden rounded-md border border-neutral-200 bg-white py-1 shadow-lg"
          >
            {opcoesPeriodoRelatorio.map((opcao) => (
              <button
                key={opcao.valor}
                type="button"
                role="menuitem"
                disabled={gerandoRelatorio}
                onClick={() => {
                  if (menuRelatorioRef.current) menuRelatorioRef.current.open = false;
                  void gerarRelatorio(opcao.valor);
                }}
                className="block w-full px-4 py-2 text-left text-sm text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
              >
                {opcao.rotulo}
              </button>
            ))}
          </div>
        </details>
      </header>

      {erroRelatorio && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {erroRelatorio}
        </p>
      )}

      <section
        aria-label="Filtros"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <FiltroCard
          rotulo="Período"
          icone={iconeCalendario}
          opcoes={opcoesPeriodoVendas}
          valor={historico.filtros.periodo}
          aoAlterar={(valor) => historico.alterarFiltro("periodo", valor)}
        />

        <FiltroClienteCard
          icone={iconePerfil}
          nomeSelecionado={clienteFiltrado?.nome ?? null}
          aoAbrir={() => setSelecionandoCliente(true)}
          aoLimpar={limparCliente}
        />

        <FiltroCard
          rotulo="Forma de pagamento"
          icone={iconeDinheiro}
          opcoes={opcoesPagamento}
          valor={historico.filtros.pagamento}
          aoAlterar={(valor) => historico.alterarFiltro("pagamento", valor)}
        />

        {/* Quando tiver o ícone de status, passe: icone={iconeStatus} */}
        <FiltroCard
          rotulo="Status"
          opcoes={opcoesStatusVenda}
          valor={historico.filtros.status}
          aoAlterar={(valor) => historico.alterarFiltro("status", valor)}
        />
      </section>

      <CampoBusca
        larguraTotal
        valor={historico.filtros.busca}
        aoAlterar={(valor) => historico.alterarFiltro("busca", valor)}
        placeholder="Buscar por cliente, produto, CPF ou nº do pedido..."
        rotuloAcessivel="Buscar vendas"
      />

      <section
        aria-label="Resumo das vendas"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <CardResumo
          titulo="Total em Vendas"
          valor={resumo ? formatarCentavos(resumo.totalCentavos) : "—"}
        />
        <CardResumo
          titulo="Qtd. de Vendas"
          valor={resumo ? formatarNumero(resumo.quantidade) : "—"}
        />
        <CardResumo
          titulo="Clientes Atendidos"
          valor={resumo ? formatarNumero(resumo.clientesAtendidos) : "—"}
        />
        <CardResumo
          titulo="Ticket Médio"
          valor={resumo ? formatarCentavos(resumo.ticketMedioCentavos) : "—"}
        />
      </section>

      <div className="flex items-center justify-end gap-2 text-sm text-neutral-800">
        <span aria-hidden>Ordenar por:</span>
        <Filtro
          opcoes={opcoesOrdenacao}
          valor={historico.ordenacao}
          aoAlterar={historico.alterarOrdenacao}
          rotuloAcessivel="Ordenar vendas"
          iconeSeta={iconeSetaBaixo}
        />
      </div>

      {historico.erro && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{historico.erro}</span>
          <button
            type="button"
            onClick={historico.recarregar}
            className="rounded-md border border-red-300 px-3 py-1 text-xs font-medium hover:bg-red-100"
          >
            Tentar de novo
          </button>
        </div>
      )}

      <section aria-label="Lista de vendas" className="flex flex-col gap-4">
        <ul
          className={`flex flex-col gap-3 transition-opacity ${
            historico.carregando ? "opacity-50" : ""
          }`}
        >
          {historico.lista.map((venda) => (
            <CartaoVenda key={venda.id} venda={venda} aoVerDetalhes={setVendaAberta} />
          ))}
        </ul>

        {!historico.carregando && historico.lista.length === 0 && (
          <p className="py-10 text-center text-sm text-neutral-500">
            Nenhuma venda encontrada para esses filtros.
          </p>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-neutral-500">
            Mostrando <strong className="text-neutral-900">{historico.lista.length}</strong> de{" "}
            <strong className="text-neutral-900">{formatarNumero(historico.total)}</strong> vendas
          </p>

          <Paginacao
            paginaAtual={historico.pagina}
            totalPaginas={historico.totalPaginas}
            aoMudar={historico.setPagina}
          />
        </footer>
      </section>

      <ModalSelecionarCliente
        aberto={selecionandoCliente}
        titulo="Filtrar vendas: selecione o cliente"
        aoSelecionar={filtrarPorCliente}
        aoFechar={() => setSelecionandoCliente(false)}
      />

      <ModalDetalheVenda
        venda={vendaAberta}
        aoFechar={() => setVendaAberta(null)}
        aoAtualizar={(venda) => {
          setVendaAberta(venda);
          historico.recarregar();
        }}
      />
    </div>
  );
}