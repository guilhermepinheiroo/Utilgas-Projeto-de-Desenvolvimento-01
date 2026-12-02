import { useRef, type KeyboardEvent } from "react";

export type AbaDashboard = "vendas" | "estoque";

interface AbasDashboardProps {
  abaAtiva: AbaDashboard;
  aoMudar: (aba: AbaDashboard) => void;
}

const abas: { valor: AbaDashboard; rotulo: string }[] = [
  { valor: "vendas", rotulo: "Vendas" },
  { valor: "estoque", rotulo: "Estoque" },
];

export function AbasDashboard({ abaAtiva, aoMudar }: AbasDashboardProps) {
  const botoes = useRef<Array<HTMLButtonElement | null>>([]);

  function navegarPorTeclado(evento: KeyboardEvent<HTMLButtonElement>, indice: number) {
    let proximo: number;

    switch (evento.key) {
      case "ArrowRight":
        proximo = (indice + 1) % abas.length;
        break;
      case "ArrowLeft":
        proximo = (indice - 1 + abas.length) % abas.length;
        break;
      case "Home":
        proximo = 0;
        break;
      case "End":
        proximo = abas.length - 1;
        break;
      default:
        return;
    }

    evento.preventDefault();
    const aba = abas[proximo];
    aoMudar(aba.valor);
    botoes.current[proximo]?.focus();
  }

  return (
    <div role="tablist" aria-label="Seções do dashboard" className="flex gap-6">
      {abas.map((aba, indice) => {
        const ativa = aba.valor === abaAtiva;

        return (
          <button
            key={aba.valor}
            ref={(elemento) => {
              botoes.current[indice] = elemento;
            }}
            type="button"
            role="tab"
            id={`aba-dashboard-${aba.valor}`}
            aria-controls="painel-dashboard"
            aria-selected={ativa}
            tabIndex={ativa ? 0 : -1}
            onClick={() => aoMudar(aba.valor)}
            onKeyDown={(evento) => navegarPorTeclado(evento, indice)}
            className={`cursor-pointer rounded-md px-10 py-3 text-lg font-medium transition-colors ${
              ativa
                ? "bg-verde-painel text-white"
                : "bg-menta text-verde-painel hover:bg-menta/70"
            }`}
          >
            {aba.rotulo}
          </button>
        );
      })}
    </div>
  );
}