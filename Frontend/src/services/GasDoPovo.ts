import { api, paraCentavos, paraReais } from "./Api";

export interface PrecoGasDoPovo {
  id: string;
  valorCentavos: number;
  vigenteDesde: string;
  criadoEm: string;
}

interface PrecoApi {
  id: number;
  valor: number;
  vigente_desde: string;
  criado_em: string;
}

function precoDeApi(p: PrecoApi): PrecoGasDoPovo {
  return {
    id: String(p.id),
    valorCentavos: paraCentavos(p.valor),
    vigenteDesde: p.vigente_desde,
    criadoEm: p.criado_em,
  };
}

export async function buscarPrecoGasDoPovoVigente(): Promise<PrecoGasDoPovo> {
  return precoDeApi(await api.get<PrecoApi>("/gas-do-povo/preco-vigente"));
}

export async function buscarPrecosGasDoPovo(): Promise<PrecoGasDoPovo[]> {
  const precos = await api.get<PrecoApi[]>("/gas-do-povo/precos");
  return precos.map(precoDeApi);
}

export async function cadastrarPrecoGasDoPovo(
  valorCentavos: number,
  vigenteDesde: string
): Promise<void> {
  await api.post("/gas-do-povo/precos", {
    valor: paraReais(valorCentavos),
    vigente_desde: vigenteDesde,
  });
}
