import type { CartaoEscolhido } from "../types/Cartao";
import type { FormaPagamento } from "../types/Vendas";

export function pagaComCartao(forma: FormaPagamento): forma is "credito" | "debito" {
  return forma === "credito" || forma === "debito";
}

export function instrucaoDaMaquininha({ maquininha, bandeira }: CartaoEscolhido): string {
  return `Levar maquininha ${maquininha.nome} para cartão ${bandeira.nome}`;
}
