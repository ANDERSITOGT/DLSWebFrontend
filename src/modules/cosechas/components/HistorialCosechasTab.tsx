import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Loader2, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { StatCard } from "@/components/ui/StatCard";
import { useDebounce } from "@/hooks/useDebounce";
import { apiFetch } from "@/services/api";
import { lotesService } from "@/services/lotesService";
import {
  cosechasService,
  type Cosecha,
  type CosechaFiltros,
  type CosechaSortBy,
  type CosechasPaginadas,
  type Cultivo,
} from "@/services/cosechasService";
import type { CatalogoOption } from "@/services/cosechasService";
import { mensajeDeApiError } from "@/services/apiErrorMessage";

type Finca = { id: string; nombre: string };
type Lote = { id: string; codigo: string };
const sortOptions: { value: CosechaSortBy; label: string }[] = [
  { value: "fecha", label: "Fecha de corte" },
  { value: "librasCampo", label: "Libras campo" },
  { value: "librasVendidas", label: "Libras vendidas" },
  { value: "librasRechazo", label: "Libras rechazo" },
  { value: "fechaEnvio", label: "Fecha envío" },
  { value: "numeroBoleta", label: "Número boleta" },
  { value: "empacadora", label: "Empacadora" },
  { value: "finca", label: "Finca" },
  { value: "lote", label: "Lote" },
  { value: "ciclo", label: "Ciclo" },
  { value: "cultivo", label: "Cultivo" },
  { value: "estadoBoleta", label: "Estado boleta" },
  { value: "createdat", label: "Creación" },
];
const boletaStates = ["PENDIENTE", "DESGLOSADA", "LIQUIDADA", "ANULADA"] as const;
const inputClass = "mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm";
const numeric = (value: number | null | undefined) =>
  value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("es-GT", { maximumFractionDigits: 2 });
const percentage = (value: number | null | undefined) =>
  value === null || value === undefined ? "—" : `${numeric(value)}%`;

export function HistorialCosechasTab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.toString();
  const [data, setData] = useState<CosechasPaginadas | null>(null);
  const [fincas, setFincas] = useState<Finca[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [ciclos, setCiclos] = useState<CatalogoOption[]>([]);
  const [cultivos, setCultivos] = useState<Cultivo[]>([]);
  const [empacadoras, setEmpacadoras] = useState<CatalogoOption[]>([]);
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const debouncedQ = useDebounce(q);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtros = useMemo<CosechaFiltros>(() => {
    const params = new URLSearchParams(query);
    const sort = params.get("sortBy") as CosechaSortBy | null;
    const estadoBoleta = params.get("estadoBoleta");
    const estadoCiclo = params.get("estadoCiclo");
    return {
      q: params.get("q") || undefined,
      fechaInicio: params.get("fechaInicio") || undefined,
      fechaFin: params.get("fechaFin") || undefined,
      fechaEnvioInicio: params.get("fechaEnvioInicio") || undefined,
      fechaEnvioFin: params.get("fechaEnvioFin") || undefined,
      fincaId: params.get("fincaId") || undefined,
      loteId: params.get("loteId") || undefined,
      cicloLoteId: params.get("cicloLoteId") || undefined,
      cultivoId: params.get("cultivoId") || undefined,
      empacadoraId: params.get("empacadoraId") || undefined,
      estadoBoleta: boletaStates.find((value) => value === estadoBoleta),
      estadoCiclo: estadoCiclo === "ABIERTO" || estadoCiclo === "CERRADO" ? estadoCiclo : undefined,
      conRechazo: params.has("conRechazo") ? params.get("conRechazo") === "true" : undefined,
      lbsMin: params.has("lbsMin") ? Number(params.get("lbsMin")) : undefined,
      lbsMax: params.has("lbsMax") ? Number(params.get("lbsMax")) : undefined,
      page: Number(params.get("page") || 1),
      limit: Number(params.get("limit") || 20),
      sortBy: sortOptions.some((item) => item.value === sort) ? sort ?? undefined : undefined,
      sortDir: params.get("sortDir") === "asc" ? "asc" : "desc",
    };
  }, [query]);

  const changeParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    if (key === "fincaId") {
      next.delete("loteId");
      next.delete("cicloLoteId");
    }
    if (key === "loteId") next.delete("cicloLoteId");
    setSearchParams(next);
  };

  const clearFilters = () => {
    setQ("");
    setSearchParams(new URLSearchParams({ limit: searchParams.get("limit") || "20" }));
  };

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    const nextQ = debouncedQ.trim();
    if ((searchParams.get("q") ?? "") === nextQ) return;
    if (nextQ) next.set("q", nextQ);
    else next.delete("q");
    next.delete("page");
    if (next.toString() !== searchParams.toString()) setSearchParams(next);
  }, [debouncedQ, searchParams, setSearchParams]);

  useEffect(() => { setQ(searchParams.get("q") ?? ""); }, [searchParams]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch("/api/fincas").then((response) => response.json() as Promise<Finca[]>),
      cosechasService.getCultivos(),
      cosechasService.getEmpacadoras(),
    ]).then(([loadedFincas, loadedCultivos, loadedEmpacadoras]) => {
      if (!active) return;
      setFincas(loadedFincas);
      setCultivos(loadedCultivos);
      setEmpacadoras(loadedEmpacadoras);
    }).catch((loadError: unknown) => {
      if (active) setError(mensajeDeApiError(loadError, null, "No se pudieron cargar los catálogos."));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const fincaId = filtros.fincaId;
    let active = true;
    setLotes([]);
    if (!fincaId) return;
    apiFetch(`/api/fincas/${encodeURIComponent(fincaId)}/lotes`)
      .then((response) => response.json() as Promise<Lote[]>)
      .then((loaded) => { if (active) setLotes(loaded); })
      .catch((loadError: unknown) => { if (active) setError(mensajeDeApiError(loadError, null, "No se pudieron cargar los lotes.")); });
    return () => { active = false; };
  }, [filtros.fincaId]);

  useEffect(() => {
    const loteId = filtros.loteId;
    let active = true;
    setCiclos([]);
    if (!loteId) return;
    lotesService.getCiclos(loteId)
      .then((loaded) => {
        if (active) setCiclos(loaded.map((item) => ({
          id: item.cicloLoteId ?? item.id,
          codigo: item.cicloCodigo ?? item.codigo,
          nombre: `${item.cicloCodigo ?? item.codigo} · ${item.cicloEstado ?? item.estado}`,
        })));
      })
      .catch((loadError: unknown) => { if (active) setError(mensajeDeApiError(loadError, null, "No se pudieron cargar los ciclos.")); });
    return () => { active = false; };
  }, [filtros.loteId]);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await cosechasService.getAll(filtros));
    } catch (loadError) {
      setError(mensajeDeApiError(loadError, null, "No se pudo cargar el historial de cosechas."));
    } finally {
      setLoading(false);
    }
  }, [filtros]);
  useEffect(() => { void cargar(); }, [cargar]);

  const exportar = async () => {
    setExporting(true);
    setError(null);
    try {
      await cosechasService.exportarHistorial(filtros);
    } catch (exportError) {
      setError(mensajeDeApiError(exportError, null, "No se pudo exportar el historial."));
    } finally {
      setExporting(false);
    }
  };

  const sortBy = filtros.sortBy ?? "fecha";
  const sortClick = (field: CosechaSortBy) => {
    const next = new URLSearchParams(searchParams);
    next.set("sortBy", field);
    next.set("sortDir", sortBy === field && filtros.sortDir === "desc" ? "asc" : "desc");
    next.delete("page");
    setSearchParams(next);
  };
  const filterLabels: Record<string, string> = {
    q: "Búsqueda", fechaInicio: "Corte desde", fechaFin: "Corte hasta",
    fechaEnvioInicio: "Envío desde", fechaEnvioFin: "Envío hasta", fincaId: "Finca",
    loteId: "Lote", cicloLoteId: "Ciclo", cultivoId: "Cultivo", empacadoraId: "Empacadora",
    estadoBoleta: "Estado boleta", estadoCiclo: "Estado ciclo", conRechazo: "Rechazo",
    lbsMin: "Lbs mín.", lbsMax: "Lbs máx.",
  };
  const activeFilters = Object.entries(filtros).filter(([key, value]) =>
    !["page", "limit", "sortBy", "sortDir"].includes(key) && value !== undefined && value !== "",
  );

  const header = (label: string, key: CosechaSortBy) => <button type="button" onClick={() => sortClick(key)} className="whitespace-nowrap font-bold hover:text-emerald-700">
    {label}{sortBy === key ? (filtros.sortDir === "asc" ? " ↑" : " ↓") : ""}
  </button>;

  return <section className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-xl font-bold text-slate-800">Historial de cosechas</h2><p className="text-sm text-slate-500">Desgloses vinculados a su boleta, ciclo, lote y cultivo.</p></div>
      <button type="button" onClick={() => void exportar()} disabled={exporting || loading} className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 px-4 py-2 text-sm font-bold text-emerald-800 disabled:opacity-50">
        {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Exportar CSV
      </button>
    </header>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <StatCard label="Registros" value={data?.resumen.totalRegistros ?? 0} description="Cortes filtrados" variant="blue" />
      <StatCard label="Libras campo" value={`${numeric(data?.resumen.totalLibrasCampo)} lb`} description="Total global filtrado" variant="green" />
      <StatCard label="Libras vendidas" value={`${numeric(data?.resumen.totalLibrasVendidas)} lb`} description="Total global filtrado" variant="blue" />
      <StatCard label="Libras rechazo" value={`${numeric(data?.resumen.totalLibrasRechazo)} lb`} description={`${percentage(data?.resumen.porcentajeRechazo)} del campo`} variant="orange" />
      <StatCard label="Boletas únicas" value={data?.resumen.boletasUnicas ?? 0} description="En el resultado filtrado" variant="purple" />
    </div>

    <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
      <label className="relative text-xs font-semibold text-slate-500">Buscar<Search size={15} className="absolute left-2 top-8 text-slate-400" /><input className={`${inputClass} pl-7`} value={q} onChange={(event) => setQ(event.target.value)} placeholder="Boleta, finca, lote, cultivo..." /></label>
      <label className="text-xs font-semibold text-slate-500">Corte desde<input type="date" className={inputClass} value={searchParams.get("fechaInicio") ?? ""} onChange={(event) => changeParam("fechaInicio", event.target.value)} /></label>
      <label className="text-xs font-semibold text-slate-500">Corte hasta<input type="date" className={inputClass} value={searchParams.get("fechaFin") ?? ""} onChange={(event) => changeParam("fechaFin", event.target.value)} /></label>
      <label className="text-xs font-semibold text-slate-500">Envío desde<input type="date" className={inputClass} value={searchParams.get("fechaEnvioInicio") ?? ""} onChange={(event) => changeParam("fechaEnvioInicio", event.target.value)} /></label>
      <label className="text-xs font-semibold text-slate-500">Envío hasta<input type="date" className={inputClass} value={searchParams.get("fechaEnvioFin") ?? ""} onChange={(event) => changeParam("fechaEnvioFin", event.target.value)} /></label>
      <label className="text-xs font-semibold text-slate-500">Finca<select className={inputClass} value={searchParams.get("fincaId") ?? ""} onChange={(event) => changeParam("fincaId", event.target.value)}><option value="">Todas</option>{fincas.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Lote<select className={inputClass} value={searchParams.get("loteId") ?? ""} disabled={!filtros.fincaId} onChange={(event) => changeParam("loteId", event.target.value)}><option value="">Todos</option>{lotes.map((item) => <option key={item.id} value={item.id}>{item.codigo}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Ciclo<select className={inputClass} value={searchParams.get("cicloLoteId") ?? ""} disabled={!filtros.loteId} onChange={(event) => changeParam("cicloLoteId", event.target.value)}><option value="">Todos</option>{ciclos.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Cultivo<select className={inputClass} value={searchParams.get("cultivoId") ?? ""} onChange={(event) => changeParam("cultivoId", event.target.value)}><option value="">Todos</option>{cultivos.map((item) => <option key={item.id} value={item.id}>{item.nombre}{item.variedad ? ` · ${item.variedad}` : ""}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Empacadora<select className={inputClass} value={searchParams.get("empacadoraId") ?? ""} onChange={(event) => changeParam("empacadoraId", event.target.value)}><option value="">Todas</option>{empacadoras.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Estado boleta<select className={inputClass} value={searchParams.get("estadoBoleta") ?? ""} onChange={(event) => changeParam("estadoBoleta", event.target.value)}><option value="">Todos</option>{["PENDIENTE", "DESGLOSADA", "LIQUIDADA", "ANULADA"].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Estado ciclo<select className={inputClass} value={searchParams.get("estadoCiclo") ?? ""} onChange={(event) => changeParam("estadoCiclo", event.target.value)}><option value="">Todos</option><option value="ABIERTO">Abierto</option><option value="CERRADO">Cerrado</option></select></label>
      <label className="text-xs font-semibold text-slate-500">Rechazo<select className={inputClass} value={searchParams.get("conRechazo") ?? ""} onChange={(event) => changeParam("conRechazo", event.target.value)}><option value="">Todos</option><option value="true">Con rechazo</option><option value="false">Sin rechazo</option></select></label>
      <label className="text-xs font-semibold text-slate-500">Lbs mín.<input type="number" min="0" className={inputClass} value={searchParams.get("lbsMin") ?? ""} onChange={(event) => changeParam("lbsMin", event.target.value)} /></label>
      <label className="text-xs font-semibold text-slate-500">Lbs máx.<input type="number" min="0" className={inputClass} value={searchParams.get("lbsMax") ?? ""} onChange={(event) => changeParam("lbsMax", event.target.value)} /></label>
      <button type="button" onClick={clearFilters} className="self-end rounded-lg px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">Limpiar filtros</button>
    </div>
    {activeFilters.length > 0 && <div className="flex flex-wrap gap-2">{activeFilters.map(([key, value]) => <button type="button" key={key} onClick={() => changeParam(key, "")} className="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-800">
      {filterLabels[key] ?? key}: {String(value)} ×
    </button>)}</div>}
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1050px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
            <th className="px-3 py-3">{header("Fecha", "fecha")}</th><th className="px-3 py-3">{header("Boleta / envío", "numeroBoleta")}</th><th className="px-3 py-3">{header("Empacadora", "empacadora")}</th><th className="px-3 py-3">{header("Estado boleta", "estadoBoleta")}</th><th className="px-3 py-3">{header("Finca", "finca")}</th><th className="px-3 py-3">{header("Lote / ciclo", "ciclo")}</th><th className="px-3 py-3">{header("Cultivo", "cultivo")}</th><th className="px-3 py-3 text-right">{header("Campo", "librasCampo")}</th><th className="px-3 py-3 text-right">{header("Vendidas", "librasVendidas")}</th><th className="px-3 py-3 text-right">{header("Rechazo", "librasRechazo")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">{data?.cosechas.map((item: Cosecha) => {
            const boleta = item.boleta_cosecha;
            const cicloId = item.cicloLoteId ?? item.ciclo_lote?.id;
            return <tr key={item.id} className="hover:bg-slate-50">
              <td className="whitespace-nowrap px-3 py-3">{item.fecha?.slice(0, 10) ?? "—"}</td>
              <td className="px-3 py-3"><Link to={`/cosechas/boletas?q=${encodeURIComponent(boleta?.numero_boleta ?? boleta?.numero_envio ?? "")}`} className="font-semibold text-emerald-700 hover:underline">{boleta?.numero_boleta ?? "Sin folio"}</Link><span className="block text-xs text-slate-500">{boleta?.numero_envio ?? "—"}</span></td>
              <td className="px-3 py-3">{boleta?.empacadora?.nombre ?? "—"}</td>
              <td className="px-3 py-3"><Badge>{boleta?.estado ?? "—"}</Badge></td>
              <td className="px-3 py-3">{item.ciclo_lote?.lote?.finca?.nombre ?? "—"}</td>
              <td className="px-3 py-3">{cicloId ? <Link to={`/cosechas/ciclos/${cicloId}`} className="font-semibold text-sky-700 hover:underline">{item.ciclo_lote?.lote?.codigo ?? "—"} · {item.cicloCodigo ?? item.ciclo_lote?.codigo ?? "—"}</Link> : "—"}</td>
              <td className="px-3 py-3">{item.ciclo_lote?.cultivo?.nombre ?? item.cultivo?.nombre ?? "—"}{(item.ciclo_lote?.cultivo?.variedad ?? item.cultivo?.variedad) && <span className="block text-xs text-slate-500">{item.ciclo_lote?.cultivo?.variedad ?? item.cultivo?.variedad}</span>}</td>
              <td className="px-3 py-3 text-right">{numeric(item.libras_campo)} lb</td><td className="px-3 py-3 text-right">{numeric(item.libras_vendidas)} lb</td><td className="px-3 py-3 text-right">{numeric(item.libras_rechazo)} lb</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {loading && <div className="flex justify-center p-8"><Loader2 className="animate-spin text-emerald-600" /></div>}
      {!loading && !data?.cosechas.length && <p className="p-10 text-center text-sm text-slate-500">No hay cosechas que coincidan con los filtros.</p>}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-slate-600">
        <span>{data?.total ?? 0} registros · Página {data?.page ?? filtros.page} de {data?.totalPages ?? 1}</span>
        <div className="flex items-center gap-2">
          <select aria-label="Tamaño de página" className="rounded-lg border px-2 py-1" value={filtros.limit} onChange={(event) => changeParam("limit", event.target.value)}>{[10, 20, 50, 100].map((size) => <option key={size}>{size}</option>)}</select>
          <button type="button" disabled={(data?.page ?? 1) <= 1} onClick={() => changeParam("page", String((data?.page ?? 1) - 1))} className="rounded-lg border px-3 py-1 disabled:opacity-40">Anterior</button>
          <button type="button" disabled={(data?.page ?? 1) >= (data?.totalPages ?? 1)} onClick={() => changeParam("page", String((data?.page ?? 1) + 1))} className="rounded-lg border px-3 py-1 disabled:opacity-40">Siguiente</button>
        </div>
      </footer>
    </div>
  </section>;
}
