import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/Badge";
import { cosechasService, type AnalisisCiclo } from "@/services/cosechasService";
import { ApiError } from "@/services/apiError";
import { mensajeDeApiError } from "@/services/apiErrorMessage";

const inputClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white p-2 text-sm";
const orderOptions = [
  ["fecha", "Fecha"],
  ["librasCampo", "Libras campo"],
  ["librasVendidas", "Libras vendidas"],
  ["librasRechazo", "Libras rechazo"],
  ["numeroBoleta", "Número boleta"],
  ["empacadora", "Empacadora"],
] as const;

function numero(value: number | null | undefined, digits = 1) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("es-GT", { maximumFractionDigits: digits });
}

function porcentaje(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : `${numero(value)}%`;
}

function fecha(value: string | null | undefined) {
  if (!value) return "—";
  let day = value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Guatemala",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }
  const match = day.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "—";
}

function Stat({ label, value, detail, tone = "slate" }: {
  label: string;
  value: string;
  detail?: string;
  tone?: "slate" | "green" | "red" | "blue" | "amber";
}) {
  const colors = {
    slate: "border-slate-200 bg-white text-slate-900",
    green: "border-emerald-200 bg-emerald-50 text-emerald-900",
    red: "border-rose-200 bg-rose-50 text-rose-900",
    blue: "border-sky-200 bg-sky-50 text-sky-900",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
  };
  return <article className={`rounded-xl border p-4 ${colors[tone]}`}>
    <p className="text-xs font-bold uppercase opacity-70">{label}</p>
    <p className="mt-1 text-xl font-extrabold">{value}</p>
    {detail && <p className="mt-1 text-xs opacity-70">{detail}</p>}
  </article>;
}

export function CicloAnalisisPage() {
  const { cicloLoteId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<AnalisisCiclo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const query = searchParams.toString();
  const filtros = useMemo(() => {
    const params = new URLSearchParams(query);
    const sortBy = params.get("sortBy");
    const validSort = orderOptions.some(([key]) => key === sortBy);
    return {
      fechaInicio: params.get("fechaInicio") || undefined,
      fechaFin: params.get("fechaFin") || undefined,
      empacadoraId: params.get("empacadoraId") || undefined,
      page: Number(params.get("page") || 1),
      limit: Number(params.get("limit") || 20),
      sortBy: validSort ? sortBy as typeof orderOptions[number][0] : undefined,
      sortDir: params.get("sortDir") === "asc" ? "asc" as const : "desc" as const,
    };
  }, [query]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return null;
      setLoading(true);
      setError(null);
      return cosechasService.getAnalisisCiclo(cicloLoteId, filtros);
    }).then((result) => {
      if (!result) return;
      if (active) setData(result);
    }).catch((loadError: unknown) => {
      if (!active) return;
      setData(null);
      setError(loadError instanceof ApiError && loadError.businessCode === "CICLO_NO_ENCONTRADO"
        ? "No se encontró el ciclo solicitado."
        : mensajeDeApiError(loadError, null, "No se pudo cargar el análisis del ciclo."));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [cicloLoteId, filtros]);

  const changeParam = (key: string, value: string, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (resetPage && key !== "page") next.delete("page");
    setSearchParams(next);
  };
  const sortEntrega = (field: typeof orderOptions[number][0]) => {
    const next = new URLSearchParams(searchParams);
    next.set("sortBy", field);
    next.set("sortDir", entregaSortBy === field && filtros.sortDir === "desc" ? "asc" : "desc");
    next.delete("page");
    setSearchParams(next);
  };
  const sortLabel = (label: string, field: typeof orderOptions[number][0]) => <button type="button" onClick={() => sortEntrega(field)} className="hover:text-emerald-700">
    {label}{entregaSortBy === field ? (filtros.sortDir === "asc" ? " ↑" : " ↓") : ""}
  </button>;

  const cycle = data?.ciclo;
  const kpis = data?.kpis;
  const entregas = data?.entregas;
  const entregaSortBy = filtros.sortBy ?? "fecha";
  const estimated = kpis?.lbTotalEstimado;
  const actualYield = kpis?.lbsPorMzReal;
  const estimatedYield = cycle?.lbsMzEstimado;
  const currentPage = entregas?.page ?? filtros.page;
  const pageCount = entregas?.totalPages ?? 1;

  return <main className="space-y-6 pb-12">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button type="button" onClick={() => navigate(-1)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
        <ArrowLeft size={16} /> Volver
      </button>
      {cycle && <Badge variant="outline" className={cycle.estado === "ABIERTO" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-300"}>
        {cycle.estado}
      </Badge>}
    </div>
    {loading && <div className="flex justify-center py-20"><Loader2 className="animate-spin text-emerald-600" size={36} /></div>}
    {error && !loading && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
      <p className="font-bold">No se pudo abrir el análisis</p><p className="mt-1">{error}</p>
      <Link to="/cosechas/balance" className="mt-3 inline-block font-bold underline">Volver al balance</Link>
    </div>}
    {!loading && !error && data && cycle && kpis && <>
      <header className="rounded-2xl bg-gradient-to-r from-emerald-800 to-teal-600 p-6 text-white shadow">
        <p className="text-sm text-emerald-100">{cycle.fincaNombre} · Lote {cycle.loteCodigo} · Ciclo {cycle.codigo}</p>
        <h1 className="mt-1 text-2xl font-extrabold">{cycle.cultivoNombre}{cycle.cultivoVariedad ? ` · ${cycle.cultivoVariedad}` : ""}</h1>
        <div className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <p>Siembra: <strong>{fecha(cycle.fechaSiembra)}</strong></p>
          <p>Fecha estimada: <strong>{fecha(cycle.fechaEstimadaCosecha)}</strong></p>
          <p>Cierre: <strong>{fecha(cycle.fechaCierre)}</strong></p>
          <p>Días atraso: <strong>{numero(cycle.diasAtraso, 0)}</strong></p>
          <p>ML: <strong>{numero(cycle.areametroslineales, 0)}</strong></p>
          <p>Mz: <strong>{numero(cycle.areamanzanas, 2)}</strong></p>
          <p>Ha: <strong>{numero(cycle.areahectareas, 2)}</strong></p>
          <p>Lbs/Mz estimado: <strong>{numero(cycle.lbsMzEstimado, 0)}</strong></p>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total estimado" value={`${numero(estimated)} lb`} tone="blue" />
        <Stat label="Total cosechado" value={`${numero(kpis.lbCosechado)} lb`} tone="green" />
        <Stat label="Vendidas" value={`${numero(kpis.lbVendidas)} lb`} />
        <Stat label="Rechazo" value={`${numero(kpis.lbRechazo)} lb`} detail={`${porcentaje(kpis.porcentajeRechazo)} rechazo`} tone="amber" />
        <Stat label="Diferencia" value={`${numero(kpis.diferencia)} lb`} tone={kpis.diferencia === null ? "slate" : kpis.diferencia >= 0 ? "green" : "red"} />
        <Stat label="Cumplimiento" value={porcentaje(kpis.porcentajeCumplimiento)} />
        <Stat label="Lbs/Mz real" value={numero(actualYield)} detail={`Estimado: ${numero(estimatedYield)} lbs/Mz`} />
        <Stat label="Lbs/mt lineal" value={numero(kpis.lbsPorMetroLineal, 2)} />
        <Stat label="Cortes / boletas únicas" value={`${numero(kpis.totalCortes, 0)} / ${numero(kpis.totalBoletasUnicas, 0)}`} />
        <Stat label="Primer corte" value={fecha(kpis.primerCorteFecha)} />
        <Stat label="Último corte" value={fecha(kpis.ultimoCorteFecha)} />
      </section>

      {kpis.totalCortes === 0 && <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">Este ciclo todavía no tiene cortes registrados.</div>}
      <section className="grid gap-5 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-1 text-lg font-bold text-slate-800">Comparativa semanal</h2>
            <p className="mb-3 text-xs text-slate-500">Semanas de domingo a sábado (America/Guatemala).</p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.serieSemanal}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="proyectado" name="Proyectado" fill="#0ea5e9" />
                  <Bar dataKey="real" name="Real" fill="#059669" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500"><tr>
                  <th className="px-2 py-2">Semana</th><th className="px-2 py-2">Proyectado</th><th className="px-2 py-2">Real</th><th className="px-2 py-2">Rechazo</th><th className="px-2 py-2">Vendidas</th><th className="px-2 py-2">Acum. proyectado</th><th className="px-2 py-2">Acum. real</th>
                </tr></thead>
                <tbody className="divide-y">{data.serieSemanal.map((week) => <tr key={week.key}>
                  <td className="whitespace-nowrap px-2 py-2">{week.label}<span className="block text-[10px] text-slate-400">{fecha(week.inicio)} – {fecha(week.fin)}</span></td>
                  <td className="px-2 py-2">{numero(week.proyectado)}</td><td className="px-2 py-2">{numero(week.real)}</td><td className="px-2 py-2">{numero(week.rechazo)}</td><td className="px-2 py-2">{numero(week.vendidas)}</td><td className="px-2 py-2">{numero(week.acumuladoProyectado)}</td><td className="px-2 py-2">{numero(week.acumuladoReal)}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <h2 className="px-4 pt-4 text-lg font-bold text-slate-800">Desglose por empacadora</h2>
            <table className="mt-2 w-full min-w-[700px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
                <th className="px-3 py-2">Empacadora</th><th className="px-3 py-2 text-right">Boletas</th><th className="px-3 py-2 text-right">Cortes</th><th className="px-3 py-2 text-right">Lbs campo</th><th className="px-3 py-2 text-right">Vendidas</th><th className="px-3 py-2 text-right">Rechazo</th><th className="px-3 py-2 text-right">% rechazo</th>
              </tr></thead>
              <tbody className="divide-y">{data.porEmpacadora.map((row) => <tr key={row.empacadoraId}>
                <td className="px-3 py-2 font-medium">{row.empacadoraNombre}</td><td className="px-3 py-2 text-right">{numero(row.totalBoletas, 0)}</td><td className="px-3 py-2 text-right">{numero(row.totalCortes, 0)}</td><td className="px-3 py-2 text-right">{numero(row.librasCampo)}</td><td className="px-3 py-2 text-right">{numero(row.librasVendidas)}</td><td className="px-3 py-2 text-right">{numero(row.librasRechazo)}</td><td className="px-3 py-2 text-right">{porcentaje(row.porcentajeRechazo)}</td>
              </tr>)}</tbody>
            </table>
          </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-800">Entregas del ciclo</h2>
          <div className="flex flex-wrap gap-2">
            <label className="text-xs text-slate-500">Desde<input type="date" className={inputClass} value={searchParams.get("fechaInicio") ?? ""} onChange={(event) => changeParam("fechaInicio", event.target.value)} /></label>
            <label className="text-xs text-slate-500">Hasta<input type="date" className={inputClass} value={searchParams.get("fechaFin") ?? ""} onChange={(event) => changeParam("fechaFin", event.target.value)} /></label>
            <label className="text-xs text-slate-500">Empacadora<select className={inputClass} value={searchParams.get("empacadoraId") ?? ""} onChange={(event) => changeParam("empacadoraId", event.target.value)}><option value="">Todas</option>{data.porEmpacadora.map((option) => <option key={option.empacadoraId} value={option.empacadoraId}>{option.empacadoraNombre}</option>)}</select></label>
            <label className="text-xs text-slate-500">Ordenar por<select className={inputClass} value={filtros.sortBy ?? "fecha"} onChange={(event) => changeParam("sortBy", event.target.value)}>{orderOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            <button type="button" className="self-end rounded-lg border px-3 py-2 text-sm" onClick={() => changeParam("sortDir", filtros.sortDir === "desc" ? "asc" : "desc")}>Orden {filtros.sortDir === "desc" ? "↓" : "↑"}</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
              <th className="px-3 py-2">{sortLabel("Fecha", "fecha")}</th><th className="px-3 py-2">{sortLabel("Boleta", "numeroBoleta")}</th><th className="px-3 py-2">{sortLabel("Empacadora", "empacadora")}</th><th className="px-3 py-2 text-right">{sortLabel("Campo", "librasCampo")}</th><th className="px-3 py-2 text-right">{sortLabel("Vendidas", "librasVendidas")}</th><th className="px-3 py-2 text-right">{sortLabel("Rechazo", "librasRechazo")}</th><th className="px-3 py-2">Estado</th>
            </tr></thead>
            <tbody className="divide-y">{entregas?.items.map((item) => <tr key={item.id}>
              <td className="px-3 py-2">{fecha(item.fecha)}</td>
              <td className="px-3 py-2"><Link className="font-semibold text-emerald-700 hover:underline" to={`/cosechas/boletas?q=${encodeURIComponent(item.boleta.numeroBoleta ?? item.boleta.numeroEnvio ?? "")}`}>{item.boleta.numeroBoleta ?? item.boleta.numeroEnvio ?? "Ver boleta"}</Link></td>
              <td className="px-3 py-2">{item.boleta.empacadoraNombre}</td><td className="px-3 py-2 text-right">{numero(item.librasCampo)}</td><td className="px-3 py-2 text-right">{numero(item.librasVendidas)}</td><td className="px-3 py-2 text-right">{numero(item.librasRechazo)}</td><td className="px-3 py-2">{item.boleta.estado}</td>
            </tr>)}</tbody>
          </table>
        </div>
        {!entregas?.items.length && <p className="py-5 text-center text-sm text-slate-500">No hay entregas para estos filtros.</p>}
        <footer className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
          <span>{entregas?.total ?? 0} entregas · Página {currentPage} de {pageCount}</span>
          <div className="flex items-center gap-2">
            <select aria-label="Tamaño de página" className="rounded-lg border px-2 py-1" value={filtros.limit} onChange={(event) => changeParam("limit", event.target.value)}>
              {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size} por página</option>)}
            </select>
            <button type="button" disabled={currentPage <= 1} className="rounded-lg border px-3 py-1 disabled:opacity-40" onClick={() => changeParam("page", String(currentPage - 1), false)}>Anterior</button>
            <button type="button" disabled={currentPage >= pageCount} className="rounded-lg border px-3 py-1 disabled:opacity-40" onClick={() => changeParam("page", String(currentPage + 1), false)}>Siguiente</button>
          </div>
        </footer>
      </section>
    </>}
  </main>;
}
