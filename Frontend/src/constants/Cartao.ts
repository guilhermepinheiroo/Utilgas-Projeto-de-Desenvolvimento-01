import type { OpcaoSeletor } from "../components/dashboard/SeletorSegmentado";
import type { TipoOpcaoCartao } from "../types/Cartao";
import { normalizar } from "../utils/Texto";
import iconeAmex from "../assets/icon-bandeira-amex.png";
import iconeBanrisul from "../assets/icon-bandeira-banrisul.png";
import iconeElo from "../assets/icon-bandeira-elo.png";
import iconeHipercard from "../assets/icon-bandeira-hiper.png";
import iconeMastercard from "../assets/icon-bandeira-mastercard.png";
import iconeVisa from "../assets/icon-bandeira-visa.png";
import iconeCartao from "../assets/icon-cartao.png";

export const nomesOpcaoCartao: Record<TipoOpcaoCartao, { singular: string; titulo: string }> = {
  maquininhas: { singular: "maquininha", titulo: "Maquininha" },
  bandeiras: { singular: "bandeira", titulo: "Bandeira" },
};

export const opcoesTipoCartao: OpcaoSeletor<TipoOpcaoCartao>[] = [
  { valor: "maquininhas", rotulo: "Maquininhas" },
  { valor: "bandeiras", rotulo: "Bandeiras" },
];

const iconesPorBandeira: Array<[RegExp, string]> = [
  [/master/, iconeMastercard],
  [/visa/, iconeVisa],
  [/^elo\b/, iconeElo],
  [/hiper/, iconeHipercard],
  [/amex|american/, iconeAmex],
  [/banri/, iconeBanrisul],
];

export function iconeDaBandeira(nome: string): string {
  const chave = normalizar(nome.trim());
  return iconesPorBandeira.find(([padrao]) => padrao.test(chave))?.[1] ?? iconeCartao;
}
