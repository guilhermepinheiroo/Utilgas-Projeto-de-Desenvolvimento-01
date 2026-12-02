import { CardDestaque } from "../CardDestaque";
import { GradeDashboard } from "../GradeDashboard";
import { GraficoLinhas, type SerieGrafico } from "../GraficoLinhas";
import { UltimasInfos } from "../UltimasInfos";
import { SeletorSegmentado } from "../SeletorSegmentado";
import { ItemVenda } from "./ItensVenda";

import { opcoesPeriodo } from "../../../constants/Periodos";
import { useFaturamento } from "../../../hooks/UseFaturamento";
import { useUltimasVendas } from "../../../hooks/UseUltimasVendas";
import { useVendasGrafico } from "../../../hooks/UseVendasGrafico";
import { formatarMoeda } from "../../../utils/FormatacaoMoeda";

const series: SerieGrafico[] = [
  { chave: "botijao", nome: "Botijão", cor: "#1a8f0a" },
  { chave: "agua", nome: "Água", cor: "#0b5394" },
];

export function DashboardVendas() {
  const faturamento = useFaturamento();
  const vendas = useUltimasVendas();
  const grafico = useVendasGrafico();

  return (
    <GradeDashboard
      cartao={
        <CardDestaque titulo="Faturamento">
          <SeletorSegmentado
            variante="verde"
            opcoes={opcoesPeriodo}
            valor={faturamento.periodo}
            aoAlterar={faturamento.setPeriodo}
            rotuloAcessivel="Período do faturamento"
          />
          <p className="text-4xl" aria-live="polite">
            {faturamento.carregando
              ? "Carregando..."
              : faturamento.valor !== null
                ? formatarMoeda(faturamento.valor)
                : "—"}
          </p>
          {faturamento.erro && (
            <div role="alert" className="text-center text-xs text-red-100">
              <p>Não foi possível carregar o faturamento: {faturamento.erro}</p>
              <button
                type="button"
                onClick={faturamento.recarregar}
                className="mt-1 font-semibold underline underline-offset-2"
              >
                Tentar novamente
              </button>
            </div>
          )}
        </CardDestaque>
      }
      lista={
        <UltimasInfos titulo="Últimas vendas">
          {vendas.carregando ? (
            <li role="status" className="px-3 py-4 text-center text-xs text-neutral-500">
              Carregando vendas...
            </li>
          ) : vendas.erro ? (
            <li role="alert" className="px-3 py-4 text-center text-xs text-red-700">
              <p>Não foi possível carregar as vendas: {vendas.erro}</p>
              <button
                type="button"
                onClick={vendas.recarregar}
                className="mt-1 font-semibold underline underline-offset-2"
              >
                Tentar novamente
              </button>
            </li>
          ) : vendas.dados.length === 0 ? (
            <li className="px-3 py-4 text-center text-xs text-neutral-500">
              Nenhuma venda hoje ainda.
            </li>
          ) : vendas.dados.map((venda) => (
            <ItemVenda key={venda.id} venda={venda} />
          ))}
        </UltimasInfos>
      }
      grafico={
        <GraficoLinhas
          titulo="Unidades vendidas: água e botijão"
          dados={grafico.dados}
          chaveEixoX="rotulo"
          series={series}
          carregando={grafico.carregando}
          erro={grafico.erro}
          aoTentarNovamente={grafico.recarregar}
          controle={
            <SeletorSegmentado
              variante="verde"
              opcoes={opcoesPeriodo}
              valor={grafico.periodo}
              aoAlterar={grafico.setPeriodo}
              rotuloAcessivel="Período do gráfico de vendas"
            />
          }
        />
      }
    />
  );
}