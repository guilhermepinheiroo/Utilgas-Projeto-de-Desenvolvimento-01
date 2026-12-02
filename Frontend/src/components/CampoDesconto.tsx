import { useState } from "react";

interface CampoDescontoProps {
  valorCentavos: number;
  maximoCentavos: number;
  aoAlterar: (centavos: number) => void;
  rotulo: string;
  desabilitado?: boolean;
}

export function CampoDesconto({
  valorCentavos,
  maximoCentavos,
  aoAlterar,
  rotulo,
  desabilitado = false,
}: CampoDescontoProps) {
  const [texto, setTexto] = useState(valorCentavos ? String(valorCentavos / 100) : "");

  return (
    <input
      type="number"
      min="0"
      step="0.01"
      inputMode="decimal"
      disabled={desabilitado}
      value={texto}
      aria-label={rotulo}
      placeholder="0,00"
      onChange={(e) => {
        setTexto(e.target.value);
        const centavos = Math.round(Number(e.target.value.replace(",", ".")) * 100) || 0;
        aoAlterar(Math.min(Math.max(0, centavos), maximoCentavos));
      }}
      className="w-20 rounded border border-neutral-300 px-1.5 py-1 text-xs text-[#16a765] disabled:bg-neutral-100 disabled:text-neutral-400"
    />
  );
}
