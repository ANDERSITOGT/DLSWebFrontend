import { Building2 } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { EmpacadorasTab } from "./components/EmpacadorasTab";

type TabId = "empacadoras";
type CatalogoTab = { id: TabId; label: string; to: string };

/**
 * Pestañas de Catálogos de Cosechas. Por ahora solo existe Empacadoras;
 * cuando se agreguen Cultivos o Trabajadores basta con añadirlos aquí y
 * renderizar su componente en el switch de abajo.
 */
const tabs: CatalogoTab[] = [
  { id: "empacadoras", label: "Empacadoras", to: "/cosechas/catalogos/empacadoras" },
];

export function CatalogosCosechaPage() {
  const location = useLocation();
  const activeTab: TabId = location.pathname.endsWith("/empacadoras") ? "empacadoras" : "empacadoras";

  return (
    <div className="animate-in space-y-6 pb-20 fade-in duration-500">
      <header className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-600 p-6 text-white shadow-lg md:flex-row md:items-center">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-extrabold">
            <Building2 size={32} className="text-emerald-200" /> Catálogos
          </h1>
          <p className="mt-1 text-sm text-emerald-100">
            Catálogos de apoyo del módulo de cosechas: empacadoras, cultivos y trabajadores.
          </p>
        </div>
      </header>
      <nav
        className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
        aria-label="Vistas de catálogos de cosechas"
      >
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            to={tab.to}
            className={`whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-bold transition ${
              activeTab === tab.id
                ? "bg-emerald-600 text-white shadow"
                : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      {activeTab === "empacadoras" && <EmpacadorasTab />}
    </div>
  );
}
