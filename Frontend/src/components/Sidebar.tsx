import { LogOut } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

import iconeAtendimento from "../assets/icon-atendimento-sidebar.png";
import iconeDashboard from "../assets/icon-dashboard-sidebar.png";
import iconeClientes from "../assets/icon-clientes-sidebar.png";
import iconeVendas from "../assets/icon-vendar-sidebar.png";
import iconeEntregas from "../assets/icon-entregar-sidebar.png";
import iconeEstoque from "../assets/icon-estoque-sidebar.png";
import iconePerfil from "../assets/icon-portaria-sidebar.png";

interface ItemMenuProps {
  rotulo: string;
  caminho: string;
  icone: string;
}

const itensMenu: ItemMenuProps[] = [
  { rotulo: "Atendimento", caminho: "/atendimento", icone: iconeAtendimento },
  { rotulo: "Dashboard", caminho: "/dashboard", icone: iconeDashboard },
  { rotulo: "Clientes", caminho: "/clientes", icone: iconeClientes },
  { rotulo: "Vendas", caminho: "/vendas", icone: iconeVendas },
  { rotulo: "Portaria", caminho: "/portaria", icone: iconePerfil },
  { rotulo: "Entregas", caminho: "/entregas", icone: iconeEntregas },
  { rotulo: "Estoque", caminho: "/estoque", icone: iconeEstoque },
];

function ItemMenu({ rotulo, caminho, icone }: ItemMenuProps) {
  return (
    <NavLink
      to={caminho}
      className={({ isActive }) =>
        `relative flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-xs text-white transition-colors ${
          isActive
            ? "bg-sidebar-ativo"
            : "opacity-80 hover:bg-sidebar-ativo/50 hover:opacity-100"
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute -left-2 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded bg-destaque" />
          )}
          <img src={icone} alt="" className="size-4 object-contain" />
          {rotulo}
        </>
      )}
    </NavLink>
  );
}

function PerfilUsuario() {
  const { usuario, sair } = useAuth();
  if (!usuario) return null;

  return (
    <div className="flex items-center gap-3 rounded-md bg-sidebar-ativo px-3 py-2">
      <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10">
        <img src={iconePerfil} alt="" className="size-3.5 object-contain" />
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <p title={usuario.nome} className="truncate text-[11px] font-semibold text-white">
          {usuario.nome}
        </p>
        {usuario.papel === "admin" ? (
          <NavLink
            to="/admin"
            className="text-[10px] text-white/70 underline-offset-2 hover:text-white hover:underline"
          >
            Administrador
          </NavLink>
        ) : (
          <p className="text-[10px] text-white/60">Operador</p>
        )}
      </div>
      <button
        type="button"
        onClick={sair}
        aria-label="Sair do sistema"
        title="Sair"
        className="rounded p-1 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
      >
        <LogOut size={16} />
      </button>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="flex h-full w-56 shrink-0 flex-col bg-sidebar p-3">
      <img src="/images/logo.png" alt="UtilGás" className="mx-2 my-4 h-10 w-auto self-start" />
 
      <nav aria-label="Navegação principal" className="mt-10 flex flex-col gap-1 pl-2">
        {itensMenu.map((item) => (
          <ItemMenu key={item.caminho} {...item} />
        ))}
      </nav>

      <div className="mt-auto">
        <PerfilUsuario />
      </div>
    </aside>
  );
}