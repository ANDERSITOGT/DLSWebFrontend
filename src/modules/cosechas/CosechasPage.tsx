import { Sprout } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { BalanceCosechasTab } from "./components/BalanceCosechasTab";
import { BoletasCosechaTab } from "./components/BoletasCosechaTab";
import { HistorialCosechasTab } from "./components/HistorialCosechasTab";

type Tab = "balance" | "boletas" | "historial";
const tabs: { id: Tab; label: string; to: string }[] = [
  { id: "balance", label: "Balance", to: "/cosechas/balance" },
  { id: "boletas", label: "Boletas de recepción", to: "/cosechas/boletas" },
  { id: "historial", label: "Historial de cosechas", to: "/cosechas/registro" },
];

export function CosechasPage() {
  const location = useLocation();
  const activeTab: Tab = location.pathname.endsWith("/boletas")
    ? "boletas"
    : location.pathname.endsWith("/balance")
      ? "balance"
      : "historial";

  return <div className="animate-in space-y-6 pb-20 fade-in duration-500">
    <header className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-600 p-6 text-white shadow-lg md:flex-row md:items-center">
      <div>
        <h1 className="flex items-center gap-3 text-3xl font-extrabold"><Sprout size={32} className="text-emerald-200" /> Cosechas</h1>
        <p className="mt-1 text-sm text-emerald-100">Boletas de recepción, desgloses por ciclo y balance de producción.</p>
      </div>
      {activeTab === "boletas" && <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">Pilar de entrega</span>}
    </header>
    <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Vistas de cosechas">
      {tabs.map((tab) => <Link key={tab.id} to={tab.to} className={`whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-bold transition ${activeTab === tab.id ? "bg-emerald-600 text-white shadow" : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"}`}>
        {tab.label}
      </Link>)}
    </nav>
    {activeTab === "balance" && <BalanceCosechasTab />}
    {activeTab === "boletas" && <BoletasCosechaTab />}
    {activeTab === "historial" && <HistorialCosechasTab />}
  </div>;
}
