import { useState } from "react";
import { ArrowRight, Check, X } from "lucide-react";
import { Dialogo } from "../Dialogo";
import { iconeDaBandeira, nomesOpcaoCartao } from "../../constants/Cartao";
import { useConsulta } from "../../hooks/UseConsulta";
import { listarOpcoesCartao } from "../../services/OpcoesCartao";
import type { CartaoEscolhido, OpcaoCartao, TipoOpcaoCartao } from "../../types/Cartao";
import { ModalOpcoesCartao } from "./ModalOpcoesCartao";
import iconeCartao from "../../assets/icon-cartao.png";

interface Textos {
  titulo: string;
  dicaBandeira: string;
  perguntaMaquininha: string;
  dicaMaquininha: string;
}

const textosNaEntrega: Textos = {
  titulo: "Maquininha na entrega",
  dicaBandeira: "Selecione a bandeira para enviarmos a maquininha",
  perguntaMaquininha: "Qual maquininha o entregador leva?",
  dicaMaquininha: "O entregador sai com esta maquininha",
};

const textosNoBalcao: Textos = {
  titulo: "Pagamento com cartão",
  dicaBandeira: "Selecione a bandeira do cartão do cliente",
  perguntaMaquininha: "Em qual maquininha?",
  dicaMaquininha: "A maquininha em que o cartão vai ser passado",
};

interface GrupoOpcoesProps {
  tipo: TipoOpcaoCartao;
  pergunta: string;
  dica: string;
  opcoes: OpcaoCartao[] | undefined;
  erro: string | null;
  selecionada: string | null;
  aoSelecionar: (id: string) => void;
  iconeDa: (opcao: OpcaoCartao) => string;
}

function GrupoOpcoes({
  tipo,
  pergunta,
  dica,
  opcoes,
  erro,
  selecionada,
  aoSelecionar,
  iconeDa,
}: GrupoOpcoesProps) {
  const nomes = nomesOpcaoCartao[tipo];

  return (
    <section className="mt-5">
      <h3 className="text-lg font-bold sm:text-xl">{pergunta}</h3>
      <p className="mt-1 text-xs text-[#aeb9b6] sm:text-sm">{dica}</p>

      {erro ? (
        <p role="alert" className="mt-4 rounded-xl bg-red-950/50 px-3 py-2 text-sm text-red-100">
          {erro}
        </p>
      ) : opcoes === undefined ? (
        <p className="mt-4 text-sm text-[#aeb9b6]">Carregando...</p>
      ) : opcoes.length === 0 ? (
        <p className="mt-4 rounded-xl bg-[#252732] px-3 py-3 text-sm text-[#aeb9b6]">
          Nenhuma {nomes.singular} ativa. Cadastre em "Gerenciar maquininhas e bandeiras".
        </p>
      ) : (
        <fieldset className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <legend className="sr-only">{nomes.titulo}</legend>
          {opcoes.map((opcao) => {
            const ativa = selecionada === opcao.id;
            return (
              <label
                key={opcao.id}
                className={`flex min-h-12 cursor-pointer items-center justify-between gap-1 rounded-xl border-2 px-2 text-left transition-colors focus-within:ring-2 focus-within:ring-emerald-400 sm:gap-2 sm:px-3 ${
                  ativa
                    ? "border-emerald-500 bg-[#252732]"
                    : "border-transparent bg-[#252732] hover:border-white/30"
                }`}
              >
                <input
                  type="radio"
                  name={`opcao-cartao-${tipo}`}
                  value={opcao.id}
                  checked={ativa}
                  onChange={() => aoSelecionar(opcao.id)}
                  className="sr-only"
                />
                <span className="flex min-w-0 items-center gap-1 sm:gap-2">
                  <img
                    src={iconeDa(opcao)}
                    alt=""
                    className="h-5 w-8 shrink-0 object-contain sm:h-6 sm:w-9"
                  />
                  <span className="truncate text-[10px] font-semibold sm:text-sm">
                    {opcao.nome}
                  </span>
                </span>
                <span
                  className={`flex size-4 shrink-0 items-center justify-center rounded-full border sm:size-5 ${
                    ativa
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-slate-500 text-transparent"
                  }`}
                >
                  {ativa && <Check className="size-3 sm:size-3.5" aria-hidden />}
                </span>
              </label>
            );
          })}
        </fieldset>
      )}
    </section>
  );
}

interface ConteudoProps {
  textos: Textos;
  inicial: CartaoEscolhido | null;
  aoFechar: () => void;
  aoConfirmar: (cartao: CartaoEscolhido) => void;
}

function Conteudo({ textos, inicial, aoFechar, aoConfirmar }: ConteudoProps) {
  const consultas = {
    bandeiras: useConsulta(() => listarOpcoesCartao("bandeiras"), "cartao-bandeiras"),
    maquininhas: useConsulta(() => listarOpcoesCartao("maquininhas"), "cartao-maquininhas"),
  };
  const [escolhidas, setEscolhidas] = useState<Record<TipoOpcaoCartao, string | null>>({
    bandeiras: inicial?.bandeira.id ?? null,
    maquininhas: inicial?.maquininha.id ?? null,
  });
  const [gerenciando, setGerenciando] = useState(false);

  const escolhidaDe = (tipo: TipoOpcaoCartao) =>
    consultas[tipo].dados?.find((opcao) => opcao.id === escolhidas[tipo]) ?? null;
  const bandeira = escolhidaDe("bandeiras");
  const maquininha = escolhidaDe("maquininhas");

  function escolher(tipo: TipoOpcaoCartao, id: string) {
    setEscolhidas((atuais) => ({ ...atuais, [tipo]: id }));
  }

  function confirmar() {
    if (bandeira && maquininha) aoConfirmar({ bandeira, maquininha });
  }

  return (
    <section className="relative max-h-[calc(100dvh-32px)] min-h-[min(480px,calc(100dvh-32px))] overflow-y-auto rounded-2xl bg-[#214532] px-4 py-7 text-white sm:px-7 sm:py-8">
      <button
        type="button"
        onClick={aoFechar}
        aria-label="Fechar escolha do cartão"
        className="absolute right-4 top-3 rounded p-1 text-neutral-300 transition-colors hover:text-white sm:right-5 sm:top-4"
      >
        <X size={21} aria-hidden />
      </button>

      <h2 className="border-b border-[#1b3d2c] pb-2 text-center text-2xl font-semibold sm:text-3xl">
        {textos.titulo}
      </h2>

      <GrupoOpcoes
        tipo="bandeiras"
        pergunta="Qual a bandeira do cartão?"
        dica={textos.dicaBandeira}
        opcoes={consultas.bandeiras.dados}
        erro={consultas.bandeiras.erro}
        selecionada={bandeira?.id ?? null}
        aoSelecionar={(id) => escolher("bandeiras", id)}
        iconeDa={(opcao) => iconeDaBandeira(opcao.nome)}
      />

      <GrupoOpcoes
        tipo="maquininhas"
        pergunta={textos.perguntaMaquininha}
        dica={textos.dicaMaquininha}
        opcoes={consultas.maquininhas.dados}
        erro={consultas.maquininhas.erro}
        selecionada={maquininha?.id ?? null}
        aoSelecionar={(id) => escolher("maquininhas", id)}
        iconeDa={() => iconeCartao}
      />

      <button
        type="button"
        onClick={() => setGerenciando(true)}
        className="mt-5 text-xs font-medium text-[#aeb9b6] underline hover:text-white sm:text-sm"
      >
        Gerenciar maquininhas e bandeiras
      </button>

      <button
        type="button"
        onClick={confirmar}
        disabled={!bandeira || !maquininha}
        className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#08b987] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#06a779] disabled:cursor-not-allowed disabled:opacity-50 sm:text-base"
      >
        Confirmar cartão
        <ArrowRight size={19} aria-hidden />
      </button>

      <ModalOpcoesCartao
        aberto={gerenciando}
        aoFechar={() => setGerenciando(false)}
        aoAlterar={(tipo) => consultas[tipo].recarregar()}
      />
    </section>
  );
}

interface ModalCartaoProps {
  aberto: boolean;
  naEntrega: boolean;
  inicial: CartaoEscolhido | null;
  aoFechar: () => void;
  aoConfirmar: (cartao: CartaoEscolhido) => void;
}

export function ModalCartao({ aberto, naEntrega, inicial, aoFechar, aoConfirmar }: ModalCartaoProps) {
  const textos = naEntrega ? textosNaEntrega : textosNoBalcao;

  return (
    <Dialogo
      aberto={aberto}
      titulo={textos.titulo}
      aoFechar={aoFechar}
      semCabecalho
      classeLargura="max-w-[640px]"
      classeBackdrop="backdrop:bg-black/70"
      classePainel="rounded-2xl bg-transparent shadow-2xl"
    >
      <Conteudo textos={textos} inicial={inicial} aoFechar={aoFechar} aoConfirmar={aoConfirmar} />
    </Dialogo>
  );
}
