import { Sprout } from "lucide-react";
import { HistorialCosechasTab } from "./components/HistorialCosechasTab";

export function HistorialCosechasPage() {
  return (
    <div className="animate-in space-y-6 pb-20 fade-in duration-500">
      <header className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-600 p-6 text-white shadow-lg md:flex-row md:items-center">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-extrabold">
            <Sprout size={32} className="text-emerald-200" /> Historial de cosechas
          </h1>
          <p className="mt-1 text-sm text-emerald-100">
            Registro de cortes y entregas asociadas a boletas.
          </p>
        </div>
      </header>
      <HistorialCosechasTab />
    </div>
  );
}
