import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ClipboardList, Loader2, Sprout } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { StatCard } from "@/components/ui/StatCard";
import { BalanceCosechasTab } from "./components/BalanceCosechasTab";
import { BoletasCosechaTab } from "./components/BoletasCosechaTab";
import { cosechasService, type Cosecha } from "@/services/cosechasService";
import { formatFecha } from "@/modules/movimientos/utils/format";
import { mensajeDeApiError } from "@/services/apiErrorMessage";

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
  const [cosechas, setCosechas] = useState<Cosecha[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [filtro, setFiltro] = useState("");

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setCosechas(await cosechasService.getAll({
        fechaInicio: fechaInicio || undefined,
        fechaFin: fechaFin || undefined,
      }));
    } catch (loadError) {
      setError(mensajeDeApiError(loadError, null, "No se pudieron cargar las cosechas."));
    } finally {
      setLoading(false);
    }
  }, [fechaInicio, fechaFin]);

  useEffect(() => {
    if (activeTab === "historial") void cargar();
  }, [activeTab, cargar]);

  const visibles = useMemo(() => {
    const termino = filtro.trim().toLocaleLowerCase();
    if (!termino) return cosechas;
    return cosechas.filter((item) => {
      const ciclo = item.ciclo_lote;
      const search = [
        item.boleta_cosecha?.numero_boleta,
        item.boleta_cosecha?.numero_envio,
        item.boleta_cosecha?.empacadora?.nombre,
        ciclo?.lote?.finca?.nombre,
        ciclo?.lote?.codigo,
        ciclo?.codigo,
        ciclo?.cultivo?.nombre,
        ciclo?.cultivo?.variedad,
      ].filter(Boolean).join(" ").toLocaleLowerCase();
      return search.includes(termino);
    });
  }, [cosechas, filtro]);

  const totales = useMemo(() => ({
    campo: cosechas.reduce((sum, item) => sum + Number(item.libras_campo || 0), 0),
    vendidas: cosechas.reduce((sum, item) => sum + Number(item.libras_vendidas || 0), 0),
    rechazo: cosechas.reduce((sum, item) => sum + Number(item.libras_rechazo || 0), 0),
  }), [cosechas]);

  return (
    <div className="animate-in space-y-6 pb-20 fade-in duration-500">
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
      {activeTab === "historial" && <>
        <SectionTitle title="Historial de cosechas" subtitle="Desgloses vinculados a su boleta, ciclo, lote y cultivo." rightSlot={<span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">{cosechas.length}</span>} />
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Total Cosechado" value={loading ? "Cargando..." : `${totales.campo.toLocaleString("es-GT")} lb`} description="Libras de campo" variant="green" icon={<Sprout size={20} />} />
          <StatCard label="Total Vendido" value={loading ? "Cargando..." : `${totales.vendidas.toLocaleString("es-GT")} lb`} description="Libras vendidas" variant="blue" icon={<ClipboardList size={20} />} />
          <StatCard label="Merma / Rechazo" value={loading ? "Cargando..." : `${totales.rechazo.toLocaleString("es-GT")} lb`} description="Libras rechazadas" variant="orange" icon={<AlertTriangle size={20} />} />
        </div>
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-3">
          <label className="text-xs font-semibold text-slate-500">Desde<input type="date" className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm" value={fechaInicio} onChange={(event) => setFechaInicio(event.target.value)} /></label>
          <label className="text-xs font-semibold text-slate-500">Hasta<input type="date" className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm" value={fechaFin} onChange={(event) => setFechaFin(event.target.value)} /></label>
          <label className="text-xs font-semibold text-slate-500">Buscar boleta, finca, lote, ciclo o cultivo<input className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-sm" value={filtro} onChange={(event) => setFiltro(event.target.value)} placeholder="Buscar..." /></label>
        </div>
        {error && <div role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-600">{error}</div>}
        {loading && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-emerald-600" size={40} /></div>}
        {!loading && !error && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500"><tr>
              <th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Boleta / envío</th><th className="px-4 py-3">Empacadora</th><th className="px-4 py-3">Estado boleta</th><th className="px-4 py-3">Finca</th><th className="px-4 py-3">Lote / ciclo</th><th className="px-4 py-3">Cultivo</th><th className="px-4 py-3 text-right">Campo</th><th className="px-4 py-3 text-right">Vendidas</th><th className="px-4 py-3 text-right">Rechazo</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">{visibles.map((item) => {
              const boleta = item.boleta_cosecha;
              const ciclo = item.ciclo_lote;
              const status = boleta?.estado ?? "—";
              return <tr key={item.id} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">{item.fecha ? formatFecha(item.fecha) : "Sin fecha"}</td>
                <td className="px-4 py-3 font-semibold text-slate-800">{boleta?.numero_boleta || "Sin folio"}<span className="block text-xs font-normal text-slate-500">{boleta?.numero_envio || "—"}</span></td>
                <td className="px-4 py-3 text-slate-600">{boleta?.empacadora?.nombre ?? "—"}</td>
                <td className="px-4 py-3"><Badge variant={status === "LIQUIDADA" ? "success" : status === "PENDIENTE" ? "warning" : "outline"}>{status}</Badge></td>
                <td className="px-4 py-3">{ciclo?.lote?.finca?.nombre ?? "—"}</td>
                <td className="px-4 py-3 font-semibold">{ciclo?.lote?.codigo ?? "—"}<span className="block text-xs font-normal text-slate-500">{ciclo?.codigo ?? "—"} · {ciclo?.estado ?? "—"}</span></td>
                <td className="px-4 py-3">{ciclo?.cultivo?.nombre ?? "—"}{ciclo?.cultivo?.variedad ? <span className="block text-xs text-slate-500">{ciclo.cultivo.variedad}</span> : null}</td>
                <td className="px-4 py-3 text-right font-semibold">{Number(item.libras_campo).toLocaleString("es-GT")} lb</td><td className="px-4 py-3 text-right">{Number(item.libras_vendidas).toLocaleString("es-GT")} lb</td><td className="px-4 py-3 text-right">{Number(item.libras_rechazo).toLocaleString("es-GT")} lb</td>
              </tr>;
            })}</tbody>
          </table></div>
          {!visibles.length && <p className="p-10 text-center text-sm text-slate-400">No hay cosechas para los filtros seleccionados.</p>}
        </div>}
        <div className="flex items-center gap-2 text-xs text-slate-500"><CalendarDays size={14} />Para registrar una cosecha, crea o abre una boleta y agrega el desglose desde su detalle.</div>
      </>}
    </div>
  );
}
