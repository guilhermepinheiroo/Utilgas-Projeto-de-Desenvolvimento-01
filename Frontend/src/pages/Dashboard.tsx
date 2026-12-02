import { useState } from "react";
import { AbasDashboard, type AbaDashboard } from "../components/dashboard/AbasDashboard";
import { DashboardEstoque } from "../components/dashboard/estoque/DashboardEstoque";
import { DashboardVendas } from "../components/dashboard/vendas/DashboardVendas";

export function Dashboard() {
  const [aba, setAba] = useState<AbaDashboard>("vendas");

  return (
    <div className="flex flex-col gap-8 p-8">
      <AbasDashboard abaAtiva={aba} aoMudar={setAba} />

      <section
        role="tabpanel"
        id="painel-dashboard"
        aria-labelledby={`aba-dashboard-${aba}`}
        tabIndex={0}
        className="outline-none focus-visible:ring-2 focus-visible:ring-sidebar"
      >
        {aba === "vendas" ? <DashboardVendas /> : <DashboardEstoque />}
      </section>
    </div>
  );
}