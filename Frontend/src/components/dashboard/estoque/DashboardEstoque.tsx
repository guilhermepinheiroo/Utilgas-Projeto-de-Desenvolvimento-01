import { CardDestaque } from "../CardDestaque";
import { GradeDashboard } from "../GradeDashboard";
import { GraficoLinhas } from "../GraficoLinhas";
import { SeletorSegmentado } from "../SeletorSegmentado";
import { UltimasInfos } from "../UltimasInfos";
import { Link } from "react-router-dom";
import { FiltroProduto } from "./FiltroProduto";
import { ItemMovimentacao } from "./ItemMovimentacao";
import { VariacaoMensal } from "./Variacaomensal";

import { opcoesCategoriaGrafico } from "../../../constants/ProdutosEstoque";
import { useEstoqueGrafico } from "../../../hooks/UseEstoqueGrafico";
import { useMovimentacoes } from "../../../hooks/UseMovimentacoes";
import { useResumoEstoque } from "../../../hooks/UseResumoEstoque";

export function DashboardEstoque() {
  const movimentacoes = useMovimentacoes();
  const estoque = useResumoEstoque(movimentacoes.dados[0]?.id);
  const grafico = useEstoqueGrafico();

  return (
    <GradeDashboard
      cartao={
        <CardDestaque titulo="Estoque">
          <div className="flex w-full items-center justify-between gap-4">
            <p className="text-sm">Quantidade em estoque</p>
            <FiltroProduto valor={estoque.filtro} aoAlterar={estoque.setFiltro} />
          </div>

          <p className="text-6xl" aria-live="polite">
            {estoque.carregando
              ? "..."
              : estoque.resumo?.quantidade ?? "—"}
          </p>

          {estoque.erro && (
            <div role="alert" className="text-center text-xs text-red-100">
              <p>Não foi possível carregar o estoque: {estoque.erro}</p>
              <button
                type="button"
                onClick={estoque.recarregar}
                className="mt-1 font-semibold underline underline-offset-2"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {estoque.resumo && estoque.resumo.variacaoMensal !== null && (
            <VariacaoMensal percentual={estoque.resumo.variacaoMensal} />
          )}
        </CardDestaque>
      }
      lista={
        <UltimasInfos
          titulo="Entradas e saídas"
          acao={
            <Link
              to="/estoque"
              className="text-xs font-medium underline underline-offset-2 hover:text-white/80"
            >
              Ver estoque
            </Link>
          }
        >
          {movimentacoes.carregando ? (
            <li role="status" className="px-3 py-4 text-center text-xs text-neutral-500">
              Carregando movimentações...
            </li>
          ) : movimentacoes.erro ? (
            <li role="alert" className="px-3 py-4 text-center text-xs text-red-700">
              <p>Não foi possível carregar as movimentações: {movimentacoes.erro}</p>
              <button
                type="button"
                onClick={movimentacoes.recarregar}
                className="mt-1 font-semibold underline underline-offset-2"
              >
                Tentar novamente
              </button>
            </li>
          ) : movimentacoes.dados.length === 0 ? (
            <li className="px-3 py-4 text-center text-xs text-neutral-500">
              Nenhuma movimentação registrada.
            </li>
          ) : movimentacoes.dados.map((movimentacao) => (
            <ItemMovimentacao key={movimentacao.id} movimentacao={movimentacao} />
          ))}
        </UltimasInfos>
      }
      grafico={
        <GraficoLinhas
          titulo={`Estoque no fim de cada mês: ${grafico.categoria === "agua" ? "água" : "gás"}`}
          dados={grafico.dados}
          chaveEixoX="rotulo"
          series={grafico.series}
          carregando={grafico.carregando}
          erro={grafico.erro}
          aoTentarNovamente={grafico.recarregar}
          controle={
            <SeletorSegmentado
              variante="verde"
              opcoes={opcoesCategoriaGrafico}
              valor={grafico.categoria}
              aoAlterar={grafico.setCategoria}
              rotuloAcessivel="Categoria do gráfico de estoque"
            />
          }
        />
      }
    />
  );
}