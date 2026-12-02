import type { ReactNode } from "react";

interface UltimasInfosProps {
  titulo: string;
  children: ReactNode;
  acao?: ReactNode;
}

export function UltimasInfos({ titulo, children, acao }: UltimasInfosProps) {
  return (
    <section className="overflow-hidden border border-neutral-400 bg-white">
      <header className="flex items-center justify-between gap-3 bg-verde-painel px-3 py-2 text-white">
        <h2 className="text-base font-semibold">{titulo}</h2>
        {acao}
      </header>
      <ul className="max-h-72 divide-y divide-neutral-300 overflow-y-auto">{children}</ul>
    </section>
  );
}