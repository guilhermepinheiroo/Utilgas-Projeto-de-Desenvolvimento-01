import { useState, type FormEvent } from "react";
import { useConsulta } from "../hooks/UseConsulta";
import { useAcao } from "../hooks/UsenAcao";
import {
  aprovarSolicitacao,
  atualizarRegiao,
  buscarRegioesAdmin,
  buscarSolicitacoes,
  criarRegiao,
  recusarSolicitacao,
  reabrirSolicitacao,
  type RegiaoAdministrativa,
} from "../services/Admin";
import {
  buscarPrecosGasDoPovo,
  cadastrarPrecoGasDoPovo,
} from "../services/GasDoPovo";
import { formatarCentavos } from "../utils/FormatacaoMoeda";

type Secao = "cadastros" | "gas-do-povo" | "regioes";
type FilaAcesso = "pendente" | "recusado";

const classeCampo =
  "rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-verde-painel";
const classeBotao =
  "rounded-md bg-sidebar px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-sidebar-ativo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-painel disabled:cursor-not-allowed disabled:opacity-50";
const classeBotaoSecundario =
  "rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-painel disabled:opacity-50";

function dataLocalHoje() {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(
    hoje.getDate()
  ).padStart(2, "0")}`;
}

function dataExibida(valor: string) {
  return new Date(`${valor}T00:00:00`).toLocaleDateString("pt-BR");
}

function textoDataHora(valor: string) {
  return new Date(valor).toLocaleString("pt-BR");
}

function centavosDoCampo(valor: string) {
  const numero = Number(valor.replace(",", "."));
  return Number.isFinite(numero) ? Math.round(numero * 100) : -1;
}

function Aviso({
  children,
  tipo = "erro",
}: {
  children: string | null;
  tipo?: "erro" | "sucesso" | "info";
}) {
  if (!children) return null;
  const estilo =
    tipo === "erro"
      ? "border-red-200 bg-red-50 text-red-700"
      : tipo === "sucesso"
        ? "border-green-200 bg-green-50 text-green-800"
        : "border-[#c8d8ce] bg-[#edf4ef] text-sidebar";
  return (
    <p role={tipo === "erro" ? "alert" : "status"} className={`rounded-md border px-3 py-2 text-sm ${estilo}`}>
      {children}
    </p>
  );
}

export function Admin() {
  const [secao, setSecao] = useState<Secao>("cadastros");
  const [fila, setFila] = useState<FilaAcesso>("pendente");
  const [versao, setVersao] = useState(0);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const acao = useAcao();

  const pendentes = useConsulta(
    () => buscarSolicitacoes("pendente"),
    `admin-solicitacoes-pendentes-${versao}`
  );
  const recusados = useConsulta(
    () => buscarSolicitacoes("recusado"),
    `admin-solicitacoes-recusadas-${versao}`
  );
  const regioes = useConsulta(buscarRegioesAdmin, `admin-regioes-${versao}`);
  const precos = useConsulta(buscarPrecosGasDoPovo, `admin-precos-gas-${versao}`);

  async function concluir(operacao: () => Promise<void>, texto: string): Promise<boolean> {
    setMensagem(null);
    if (await acao.executar(operacao)) {
      setMensagem(texto);
      setVersao((atual) => atual + 1);
      return true;
    }
    return false;
  }

  async function decidirAcesso(
    id: string,
    decisao: "aprovar" | "recusar" | "reabrir"
  ) {
    const operacoes = {
      aprovar: () => aprovarSolicitacao(id),
      recusar: () => recusarSolicitacao(id),
      reabrir: () => reabrirSolicitacao(id),
    };
    const textos = {
      aprovar: "Acesso aprovado. O usuário já pode entrar como operador.",
      recusar: "Solicitação recusada. O usuário não recebeu acesso.",
      reabrir: "Solicitação reaberta para análise.",
    };
    await concluir(operacoes[decisao], textos[decisao]);
  }

  return (
    <div className="min-h-full bg-[#f3f6f4] p-4 text-neutral-800 sm:p-6 lg:p-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-neutral-900">Administração</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Gerencie acessos, o valor pago pela Caixa e as taxas das regiões.
        </p>
      </header>

      <nav
        role="tablist"
        aria-label="Seções administrativas"
        className="mb-5 flex flex-wrap gap-2"
      >
        {(
          [
            ["cadastros", "Aprovações"],
            ["gas-do-povo", "Gás do Povo"],
            ["regioes", "Taxas de entrega"],
          ] as const
        ).map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            id={`tab-${id}`}
            role="tab"
            aria-selected={secao === id}
            aria-controls="admin-panel"
            onClick={() => {
              setSecao(id);
              setMensagem(null);
              acao.limparErro();
            }}
            className={`rounded-md border px-4 py-2 text-sm font-semibold transition-colors ${
              secao === id
                ? "border-sidebar bg-sidebar text-white"
                : "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50"
            } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-painel`}
          >
            {rotulo}
          </button>
        ))}
      </nav>

      <Aviso tipo="sucesso">{mensagem}</Aviso>
      <Aviso>{acao.erro}</Aviso>

      <div
        id="admin-panel"
        role="tabpanel"
        aria-labelledby={`tab-${secao}`}
        className="mt-4"
      >
        {secao === "cadastros" && (
          <section className="rounded-lg border border-neutral-200 bg-white p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-neutral-900">Solicitações de acesso</h2>
                <p className="mt-1 text-sm text-neutral-600">
                  Cadastros aprovados recebem o perfil de operador. Recusados podem ser reabertos.
                </p>
              </div>
              <div className="flex rounded-md border border-neutral-200 p-1">
                {(
                  [
                    ["pendente", "Pendentes"],
                    ["recusado", "Recusados"],
                  ] as const
                ).map(([id, rotulo]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={fila === id}
                    onClick={() => setFila(id)}
                    className={`rounded px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verde-painel ${
                      fila === id ? "bg-[#dce7df] text-sidebar" : "text-neutral-600"
                    }`}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
            </div>

            <Aviso>{fila === "pendente" ? pendentes.erro : recusados.erro}</Aviso>
            {(fila === "pendente" ? pendentes.carregando : recusados.carregando) && (
              <p role="status" className="py-8 text-center text-sm text-neutral-500">
                Carregando solicitações...
              </p>
            )}
            {!(fila === "pendente" ? pendentes.carregando : recusados.carregando) &&
              (fila === "pendente" ? pendentes.dados : recusados.dados)?.length === 0 && (
                <p className="py-8 text-center text-sm text-neutral-500">
                  {fila === "pendente"
                    ? "Não há solicitações aguardando análise."
                    : "Não há solicitações recusadas."}
                </p>
              )}

            <ul className="mt-4 divide-y divide-neutral-200">
              {(fila === "pendente" ? pendentes.dados : recusados.dados)?.map((solicitacao) => (
                <li
                  key={solicitacao.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-neutral-900">{solicitacao.nome}</p>
                    <p className="break-all text-sm text-neutral-600">
                      {solicitacao.email ?? "E-mail não informado"}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      Cadastro em {textoDataHora(solicitacao.criadoEm)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {fila === "pendente" ? (
                      <>
                        <button
                          type="button"
                          disabled={acao.executando}
                          onClick={() => void decidirAcesso(solicitacao.id, "aprovar")}
                          className={classeBotao}
                        >
                          Aprovar
                        </button>
                        <button
                          type="button"
                          disabled={acao.executando}
                          onClick={() => void decidirAcesso(solicitacao.id, "recusar")}
                          className={classeBotaoSecundario}
                        >
                          Recusar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={acao.executando}
                        onClick={() => void decidirAcesso(solicitacao.id, "reabrir")}
                        className={classeBotaoSecundario}
                      >
                        Reabrir solicitação
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {secao === "gas-do-povo" && (
          <SecaoGasDoPovo
            precos={precos.dados ?? []}
            carregando={precos.carregando}
            erro={precos.erro}
            enviando={acao.executando}
            aoCadastrar={(valor, vigencia) =>
              concluir(
                () => cadastrarPrecoGasDoPovo(valor, vigencia),
                "Novo valor da Caixa cadastrado."
              )
            }
          />
        )}

        {secao === "regioes" && (
          <SecaoRegioes
            regioes={regioes.dados ?? []}
            carregando={regioes.carregando}
            erro={regioes.erro}
            enviando={acao.executando}
            aoCriar={(nome, taxa) =>
              concluir(() => criarRegiao(nome, taxa), "Região adicionada.")
            }
            aoAtualizar={(id, campos) =>
              concluir(() => atualizarRegiao(id, campos), "Região atualizada.")
            }
          />
        )}
      </div>
    </div>
  );
}

function SecaoGasDoPovo({
  precos,
  carregando,
  erro,
  enviando,
  aoCadastrar,
}: {
  precos: Awaited<ReturnType<typeof buscarPrecosGasDoPovo>>;
  carregando: boolean;
  erro: string | null;
  enviando: boolean;
  aoCadastrar: (valorCentavos: number, vigenteDesde: string) => Promise<boolean>;
}) {
  const hoje = dataLocalHoje();
  const [valor, setValor] = useState("");
  const [vigencia, setVigencia] = useState(hoje);
  const atual = precos.find((preco) => preco.vigenteDesde <= hoje);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const centavos = centavosDoCampo(valor);
    if (centavos <= 0 || !vigencia) return;
    if (await aoCadastrar(centavos, vigencia)) {
      setValor("");
      setVigencia(hoje);
    }
  }

  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-bold text-neutral-900">Preço de referência da Caixa</h2>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">
          Este valor é separado do preço de venda e do total devido pelo cliente. É usado para
          registrar quanto a Caixa deve pagar por cada P13 elegível.
        </p>
      </div>

      {atual ? (
        <div className="mt-5 rounded-md bg-[#edf4ef] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-sidebar">
            Valor vigente desde {dataExibida(atual.vigenteDesde)}
          </p>
          <p className="mt-1 text-2xl font-bold text-neutral-900">
            {formatarCentavos(atual.valorCentavos)} por P13
          </p>
        </div>
      ) : (
        <Aviso tipo="info">
          {carregando
            ? "Carregando valor vigente..."
            : "Ainda não há um valor vigente cadastrado. Cadastre um valor para habilitar novas vendas do Gás do Povo."}
        </Aviso>
      )}
      <Aviso>{erro}</Aviso>

      <form onSubmit={enviar} className="mt-5 grid gap-3 rounded-md border border-neutral-200 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Valor pago pela Caixa (R$)
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            value={valor}
            onChange={(evento) => setValor(evento.target.value)}
            className={classeCampo}
            placeholder="Ex.: 100,00"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Vigente a partir de
          <input
            required
            type="date"
            min={hoje}
            value={vigencia}
            onChange={(evento) => setVigencia(evento.target.value)}
            className={classeCampo}
          />
        </label>
        <button type="submit" disabled={enviando} className={classeBotao}>
          {enviando ? "Salvando..." : "Adicionar valor"}
        </button>
      </form>

      <div className="mt-6">
        <h3 className="mb-2 text-sm font-bold text-neutral-900">Histórico e vigências futuras</h3>
        {carregando ? (
          <p role="status" className="py-4 text-sm text-neutral-500">Carregando preços...</p>
        ) : precos.length === 0 ? (
          <p className="py-4 text-sm text-neutral-500">Nenhum valor cadastrado.</p>
        ) : (
          <ul className="divide-y divide-neutral-200">
            {precos.map((preco) => (
              <li key={preco.id} className="flex justify-between gap-3 py-3 text-sm">
                <span>
                  {dataExibida(preco.vigenteDesde)}
                  {preco.vigenteDesde > hoje && (
                    <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">
                      Agendado
                    </span>
                  )}
                </span>
                <strong>{formatarCentavos(preco.valorCentavos)}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function SecaoRegioes({
  regioes,
  carregando,
  erro,
  enviando,
  aoCriar,
  aoAtualizar,
}: {
  regioes: RegiaoAdministrativa[];
  carregando: boolean;
  erro: string | null;
  enviando: boolean;
  aoCriar: (nome: string, taxaCentavos: number) => Promise<boolean>;
  aoAtualizar: (
    id: string,
    campos: Partial<{ nome: string; taxaEntregaCentavos: number; ativo: boolean }>
  ) => Promise<boolean>;
}) {
  const [nomeNovo, setNomeNovo] = useState("");
  const [taxaNova, setTaxaNova] = useState("");
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [nomeEditado, setNomeEditado] = useState("");
  const [taxaEditada, setTaxaEditada] = useState("");

  async function criar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const centavos = centavosDoCampo(taxaNova);
    if (!nomeNovo.trim() || centavos < 0) return;
    if (await aoCriar(nomeNovo.trim(), centavos)) {
      setNomeNovo("");
      setTaxaNova("");
    }
  }

  function iniciarEdicao(regiao: RegiaoAdministrativa) {
    setEditandoId(regiao.id);
    setNomeEditado(regiao.nome);
    setTaxaEditada((regiao.taxaEntregaCentavos / 100).toFixed(2));
  }

  async function salvarEdicao(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!editandoId) return;
    const centavos = centavosDoCampo(taxaEditada);
    if (!nomeEditado.trim() || centavos < 0) return;
    if (
      await aoAtualizar(editandoId, {
        nome: nomeEditado.trim(),
        taxaEntregaCentavos: centavos,
      })
    ) {
      setEditandoId(null);
    }
  }

  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-bold text-neutral-900">Regiões e taxas de entrega</h2>
        <p className="mt-1 max-w-3xl text-sm text-neutral-600">
          A taxa vigente é copiada para cada venda no momento do registro.
        </p>
      </div>

      <Aviso>{erro}</Aviso>
      <Aviso tipo="info">
        Desativar uma região bloqueia novas vendas para endereços vinculados a ela. Para continuar
        atendendo esses clientes, atualize a região do endereço na área Clientes.
      </Aviso>

      <form onSubmit={criar} className="mt-5 grid gap-3 rounded-md border border-neutral-200 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Nome da região
          <input
            required
            maxLength={100}
            value={nomeNovo}
            onChange={(evento) => setNomeNovo(evento.target.value)}
            className={classeCampo}
            placeholder="Ex.: Centro"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Taxa de entrega (R$)
          <input
            required
            type="number"
            min="0"
            step="0.01"
            value={taxaNova}
            onChange={(evento) => setTaxaNova(evento.target.value)}
            className={classeCampo}
            placeholder="Ex.: 8,00"
          />
        </label>
        <button type="submit" disabled={enviando} className={classeBotao}>
          Adicionar região
        </button>
      </form>

      <div className="mt-6">
        {carregando ? (
          <p role="status" className="py-4 text-sm text-neutral-500">Carregando regiões...</p>
        ) : regioes.length === 0 ? (
          <p className="py-4 text-sm text-neutral-500">Nenhuma região cadastrada.</p>
        ) : (
          <ul className="divide-y divide-neutral-200">
            {regioes.map((regiao) => (
              <li key={regiao.id} className="py-4">
                {editandoId === regiao.id ? (
                  <form onSubmit={salvarEdicao} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
                    <label className="flex flex-col gap-1 text-xs font-medium">
                      Região
                      <input
                        required
                        value={nomeEditado}
                        onChange={(evento) => setNomeEditado(evento.target.value)}
                        className={classeCampo}
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-medium">
                      Taxa (R$)
                      <input
                        required
                        type="number"
                        min="0"
                        step="0.01"
                        value={taxaEditada}
                        onChange={(evento) => setTaxaEditada(evento.target.value)}
                        className={classeCampo}
                      />
                    </label>
                    <button type="submit" disabled={enviando} className={classeBotao}>
                      Salvar
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditandoId(null)}
                      className={classeBotaoSecundario}
                    >
                      Cancelar
                    </button>
                  </form>
                ) : (
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold text-neutral-900">{regiao.nome}</span>
                      <strong>{formatarCentavos(regiao.taxaEntregaCentavos)}</strong>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          regiao.ativo ? "bg-green-50 text-green-700" : "bg-neutral-100 text-neutral-600"
                        }`}
                      >
                        {regiao.ativo ? "Ativa" : "Inativa"}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={enviando}
                        onClick={() => iniciarEdicao(regiao)}
                        className={classeBotaoSecundario}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={enviando}
                        onClick={() =>
                          void aoAtualizar(regiao.id, { ativo: !regiao.ativo })
                        }
                        className={classeBotaoSecundario}
                      >
                        {regiao.ativo ? "Desativar" : "Ativar"}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
