import { FileText } from "lucide-react";
import { BoletasCosechaTab } from "./components/BoletasCosechaTab";

export function BoletasCosechaPage() {
  return (
    <div className="animate-in space-y-6 pb-20 fade-in duration-500">
      <header className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-gradient-to-r from-emerald-700 to-teal-600 p-6 text-white shadow-lg md:flex-row md:items-center">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-extrabold">
            <FileText size={32} className="text-emerald-200" /> Boletas de recepción
          </h1>
          <p className="mt-1 text-sm text-emerald-100">
            Registro de boletas, saldo pendiente y desgloses por ciclo.
          </p>
        </div>
        <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
          Pilar de entrega
        </span>
      </header>
      <BoletasCosechaTab />
    </div>
  );
}
