import { api, paraCentavos, paraReais } from "./Api";

export interface SolicitacaoAcesso {
  id: string;
  nome: string;
  email: string | null;
  status: "pendente" | "aprovado" | "recusado";
  criadoEm: string;
}

interface SolicitacaoApi {
  id: string;
  nome: string;
  email: string | null;
  status_acesso: SolicitacaoAcesso["status"];
  criado_em: string;
}

export interface RegiaoAdministrativa {
  id: string;
  nome: string;
  taxaEntregaCentavos: number;
  ativo: boolean;
}

interface RegiaoApi {
  id: number;
  nome: string;
  taxa_entrega: number;
  ativo: boolean;
}

function solicitacaoDeApi(s: SolicitacaoApi): SolicitacaoAcesso {
  return {
    id: s.id,
    nome: s.nome,
    email: s.email,
    status: s.status_acesso,
    criadoEm: s.criado_em,
  };
}

function regiaoDeApi(r: RegiaoApi): RegiaoAdministrativa {
  return {
    id: String(r.id),
    nome: r.nome,
    taxaEntregaCentavos: paraCentavos(r.taxa_entrega),
    ativo: r.ativo,
  };
}

export async function buscarSolicitacoes(
  status: "pendente" | "recusado"
): Promise<SolicitacaoAcesso[]> {
  const dados = await api.get<SolicitacaoApi[]>("/admin/solicitacoes", {
    status_acesso: status,
  });
  return dados.map(solicitacaoDeApi);
}

export async function aprovarSolicitacao(id: string): Promise<void> {
  await api.post(`/admin/solicitacoes/${encodeURIComponent(id)}/aprovar`);
}

export async function recusarSolicitacao(id: string): Promise<void> {
  await api.post(`/admin/solicitacoes/${encodeURIComponent(id)}/recusar`);
}

export async function reabrirSolicitacao(id: string): Promise<void> {
  await api.post(`/admin/solicitacoes/${encodeURIComponent(id)}/reabrir`);
}

export async function buscarRegioesAdmin(): Promise<RegiaoAdministrativa[]> {
  const regioes = await api.get<RegiaoApi[]>("/admin/regioes");
  return regioes.map(regiaoDeApi);
}

export async function criarRegiao(nome: string, taxaCentavos: number): Promise<void> {
  await api.post("/admin/regioes", {
    nome,
    taxa_entrega: paraReais(taxaCentavos),
  });
}

export async function atualizarRegiao(
  id: string,
  campos: Partial<{ nome: string; taxaEntregaCentavos: number; ativo: boolean }>
): Promise<void> {
  await api.patch(`/admin/regioes/${encodeURIComponent(id)}`, {
    ...(campos.nome !== undefined ? { nome: campos.nome } : {}),
    ...(campos.taxaEntregaCentavos !== undefined
      ? { taxa_entrega: paraReais(campos.taxaEntregaCentavos) }
      : {}),
    ...(campos.ativo !== undefined ? { ativo: campos.ativo } : {}),
  });
}
