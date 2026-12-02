import { buscarResumoClientes } from "../services/Clientes";
import { useConsulta } from "./UseConsulta";

export function useResumoClientes() {
  const consulta = useConsulta(buscarResumoClientes, "resumo");
  return {
    resumo: consulta.dados ?? null,
    carregando: consulta.carregando,
    erro: consulta.erro,
    recarregar: consulta.recarregar,
  };
}
