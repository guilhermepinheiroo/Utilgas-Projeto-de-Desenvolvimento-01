export type TipoOpcaoCartao = "maquininhas" | "bandeiras";

export interface OpcaoCartao {
  id: string;
  nome: string;
  ativo: boolean;
}

export interface CartaoEscolhido {
  maquininha: OpcaoCartao;
  bandeira: OpcaoCartao;
}

export interface CartaoUsado {
  maquininha: string | null;
  bandeira: string | null;
}
