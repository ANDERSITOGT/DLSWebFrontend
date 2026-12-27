import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, Loader2, RefreshCw } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { cosechasService, type BalanceCiclo, type BalanceFiltros, type BalanceSortBy, type BalanceCosechas, type Cultivo } from "@/services/cosechasService";
import { apiFetch } from "@/services/api";
import { lotesService } from "@/services/lotesService";
import type { CatalogoOption } from "@/services/cosechasService";
import { mensajeDeApiError } from "@/services/apiErrorMessage";

type Finca = { id: string; nombre: string };
type Lote = { id: string; codigo: string };
const inputClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm outline-none focus:border-emerald-500";
const orderOptions: { value: BalanceSortBy; label: string }[] = [
  { value: "fechaSiembra", label: "Fecha siembra" },
  { value: "fechaEstimadaCosecha", label: "Fecha estimada" },
  { value: "finca", label: "Finca" },
  { value: "lote", label: "Lote" },
  { value: "ciclo", label: "Ciclo" },
  { value: "lbTotalEstimado", label: "Lb estimado" },
  { value: "lbCosechado", label: "Lb cosechado" },
  { value: "diferencia", label: "Diferencia" },
  { value: "lbsMetroLineal", label: "Lbs/mt lineal" },
];

const numero = (value: number | null | undefined, digits = 1) =>
  value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("es-GT", { maximumFractionDigits: digits });

export function BalanceCosechasTab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.toString();
  const [fincas, setFincas] = useState<Finca[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [cultivos, setCultivos] = useState<Cultivo[]>([]);
  const [ciclos, setCiclos] = useState<CatalogoOption[]>([]);
  const [data, setData] = useState<BalanceCosechas | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const thisYear = new Date().getFullYear();

  const filtros = useMemo<BalanceFiltros>(() => {
    const params = new URLSearchParams(query);
    const requestedSort = params.get("sortBy") as BalanceSortBy | null;
    const estado = params.get("estado");
    return {
      fincaId: params.get("fincaId") || undefined,
      loteId: params.get("loteId") || undefined,
      cicloLoteId: params.get("cicloLoteId") || undefined,
      cultivoId: params.get("cultivoId") || undefined,
      estado: estado === "ABIERTO" || estado === "CERRADO" ? estado : undefined,
      q: params.get("q") || undefined,
      anio: Number(params.get("anio") || thisYear),
      semanaInicio: params.has("semanaInicio") ? Number(params.get("semanaInicio")) : undefined,
      semanaFin: params.has("semanaFin") ? Number(params.get("semanaFin")) : undefined,
      incluirSinProyeccion: params.get("incluirSinProyeccion") !== "false",
      sortBy: orderOptions.some((item) => item.value === requestedSort) ? requestedSort ?? undefined : undefined,
      sortDir: params.get("sortDir") === "asc" ? "asc" : "desc",
      page: Number(params.get("page") || 1),
      limit: Number(params.get("limit") || 50),
    };
  }, [query, thisYear]);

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

  const limpiarFiltros = () => setSearchParams(new URLSearchParams({
    anio: String(thisYear),
    limit: String(filtros.limit),
    incluirSinProyeccion: "true",
  }));

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch("/api/fincas").then((response) => response.json() as Promise<Finca[]>),
      cosechasService.getCultivos(),
    ]).then(([loadedFincas, loadedCultivos]) => {
      if (!active) return;
      setFincas(loadedFincas);
      setCultivos(loadedCultivos);
    }).catch((loadError: unknown) => {
      if (active) setError(mensajeDeApiError(loadError, null, "No se pudieron cargar los filtros."));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLotes([]);
    if (!filtros.fincaId) return;
    apiFetch(`/api/fincas/${encodeURIComponent(filtros.fincaId)}/lotes`)
      .then((response) => response.json() as Promise<Lote[]>)
      .then((loaded) => { if (active) setLotes(loaded); })
      .catch((loadError: unknown) => { if (active) setError(mensajeDeApiError(loadError, null, "No se pudieron cargar los lotes.")); });
    return () => { active = false; };
  }, [filtros.fincaId]);

  useEffect(() => {
    let active = true;
    setCiclos([]);
    if (!filtros.loteId) return;
    const loteId = filtros.loteId;
    if (!loteId) return;
    lotesService.getCiclos(loteId)
      .then((loaded) => {
        if (active) setCiclos(loaded.map((item) => ({
          id: item.cicloLoteId ?? item.id,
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
      setData(await cosechasService.getBalance(filtros));
    } catch (loadError) {
      setError(mensajeDeApiError(loadError, null, "No se pudo cargar el balance de cosechas."));
    } finally {
      setLoading(false);
    }
  }, [filtros]);
  useEffect(() => { void cargar(); }, [cargar]);

  const exportar = async () => {
    setExporting(true);
    setError(null);
    try {
      await cosechasService.exportarBalance(filtros);
    } catch (exportError) {
      setError(mensajeDeApiError(exportError, null, "No se pudo exportar el CSV."));
    } finally {
      setExporting(false);
    }
  };

  const sortBy = filtros.sortBy ?? "fechaEstimadaCosecha";
  const sortClick = (field: BalanceSortBy) => {
    const next = new URLSearchParams(searchParams);
    next.set("sortBy", field);
    next.set("sortDir", sortBy === field && filtros.sortDir === "desc" ? "asc" : "desc");
    next.delete("page");
    setSearchParams(next);
  };
  const sortHeader = (label: string, field: BalanceSortBy) => <button type="button" onClick={() => sortClick(field)} className="whitespace-nowrap hover:text-emerald-700">{label}{sortBy === field ? (filtros.sortDir === "asc" ? " ↑" : " ↓") : ""}</button>;

  const filas = data?.filas ?? [];
  const semanas = data?.semanas ?? [];
  const resumen = data?.resumen;
  const page = data?.page ?? filtros.page ?? 1;
  const totalPages = data?.totalPages ?? 1;
  const activeFilters = Object.entries(filtros).filter(([key, value]) =>
    !["page", "limit", "anio", "semanaInicio", "semanaFin", "incluirSinProyeccion", "sortBy", "sortDir"].includes(key) && value !== undefined && value !== "",
  );
  const cell = (fila: BalanceCiclo, weekIndex: number, field: "proyectado" | "real") => {
    const rowWeek = fila.semanas?.[weekIndex];
    return rowWeek?.[field] ?? 0;
  };
  const changePage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextPage));
    setSearchParams(next);
  };

  return <section className="space-y-5">
    <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div><h2 className="text-xl font-bold text-slate-800">Balance de Cosechas</h2><p className="text-sm text-slate-500">Proyección y cosecha real por ciclo y semana productiva.</p></div>
      <button type="button" onClick={() => void exportar()} disabled={exporting || loading} className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50">
        {exporting ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />} Exportar CSV
      </button>
    </header>

    <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-xs font-semibold text-slate-500">Buscar finca, lote, ciclo o cultivo<input className={inputClass} value={searchParams.get("q") ?? ""} onChange={(event) => changeParam("q", event.target.value)} placeholder="Buscar..." /></label>
      <label className="text-xs font-semibold text-slate-500">Finca<select className={inputClass} value={filtros.fincaId ?? ""} onChange={(event) => changeParam("fincaId", event.target.value)}><option value="">Todas</option>{fincas.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Lote<select className={inputClass} value={filtros.loteId ?? ""} disabled={!filtros.fincaId} onChange={(event) => changeParam("loteId", event.target.value)}><option value="">Todos</option>{lotes.map((item) => <option key={item.id} value={item.id}>{item.codigo}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Ciclo<select className={inputClass} value={filtros.cicloLoteId ?? ""} disabled={!filtros.loteId} onChange={(event) => changeParam("cicloLoteId", event.target.value)}><option value="">Todos</option>{ciclos.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Cultivo<select className={inputClass} value={filtros.cultivoId ?? ""} onChange={(event) => changeParam("cultivoId", event.target.value)}><option value="">Todos</option>{cultivos.map((item) => <option key={item.id} value={item.id}>{item.nombre}{item.variedad ? ` · ${item.variedad}` : ""}</option>)}</select></label>
      <label className="text-xs font-semibold text-slate-500">Estado del ciclo<select className={inputClass} value={filtros.estado ?? ""} onChange={(event) => changeParam("estado", event.target.value)}><option value="">Todos</option><option value="ABIERTO">Abierto</option><option value="CERRADO">Cerrado</option></select></label>
      <label className="text-xs font-semibold text-slate-500">Año<input type="number" min="2000" max="2200" className={inputClass} value={filtros.anio} onChange={(event) => changeParam("anio", event.target.value)} /></label>
      <label className="text-xs font-semibold text-slate-500">Semana inicio<input type="number" min="1" max="53" className={inputClass} value={searchParams.get("semanaInicio") ?? ""} onChange={(event) => changeParam("semanaInicio", event.target.value)} placeholder="Desde" /></label>
      <label className="text-xs font-semibold text-slate-500">Semana fin<input type="number" min="1" max="53" className={inputClass} value={searchParams.get("semanaFin") ?? ""} onChange={(event) => changeParam("semanaFin", event.target.value)} placeholder="Hasta" /></label>
      <label className="flex items-center gap-2 self-end rounded-xl bg-slate-50 px-3 py-3 text-sm font-medium text-slate-700"><input type="checkbox" checked={filtros.incluirSinProyeccion} onChange={(event) => changeParam("incluirSinProyeccion", event.target.checked ? "true" : "false")} /> Incluir ciclos sin proyección</label>
      <button type="button" onClick={limpiarFiltros} className="self-end rounded-lg px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">Limpiar filtros</button>
    </div>
    {activeFilters.length > 0 && <div className="flex flex-wrap gap-2">{activeFilters.map(([key, value]) => <button type="button" key={key} onClick={() => changeParam(key, "")} className="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-800">{key}: {String(value)} ×</button>)}</div>}

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <article className="rounded-2xl border border-sky-100 bg-sky-50 p-4"><p className="text-xs font-bold uppercase text-sky-700">Total estimado</p><p className="mt-1 text-2xl font-extrabold text-sky-950">{numero(resumen?.totalEstimado)} lb</p></article>
      <article className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4"><p className="text-xs font-bold uppercase text-emerald-700">Total cosechado</p><p className="mt-1 text-2xl font-extrabold text-emerald-950">{numero(resumen?.totalCosechado)} lb</p></article>
      <article className={`rounded-2xl border p-4 ${(resumen?.diferenciaTotal ?? 0) >= 0 ? "border-emerald-100 bg-emerald-50" : "border-rose-100 bg-rose-50"}`}><p className="text-xs font-bold uppercase">Diferencia total</p><p className="mt-1 text-2xl font-extrabold">{numero(resumen?.diferenciaTotal)} lb</p></article>
      <Link to="/cosechas/boletas?soloPendientes=true" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 transition hover:bg-amber-100"><p className="text-xs font-bold uppercase text-amber-800">Boletas pendientes / sin asignar</p><p className="mt-1 text-xl font-extrabold text-amber-950">{numero(resumen?.boletasPendientesCount, 0)} boletas</p><p className="text-sm font-semibold text-amber-800">{numero(resumen?.librasPendientesAsignar)} lb sin asignar · Ver pendientes →</p></Link>
    </div>
    {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertTriangle size={17} className="mt-0.5 shrink-0" />{error}</div>}

    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto scroll-smooth">
        <table className="w-full min-w-max border-separate border-spacing-0 text-left text-xs">
          <thead className="sticky top-0 z-30 bg-slate-100 text-[10px] font-bold uppercase tracking-wide text-slate-600">
            <tr>
              <th className="sticky left-0 z-40 min-w-32 border-b border-r bg-slate-100 px-3 py-3">{sortHeader("Finca / Lote", "finca")}</th>
              <th className="sticky left-32 z-40 min-w-36 border-b border-r bg-slate-100 px-3 py-3">{sortHeader("Ciclo / Cultivo", "ciclo")}</th>
              <th className="border-b px-3 py-3">{sortHeader("Fecha siembra", "fechaSiembra")}</th><th className="border-b px-3 py-3">Días atraso</th>
              <th className="border-b px-3 py-3">{sortHeader("Fecha estimada", "fechaEstimadaCosecha")}</th><th className="border-b px-3 py-3">Sem. prod. 1</th><th className="border-b px-3 py-3">Sem. prod. 2</th><th className="border-b px-3 py-3">Mt lineales</th><th className="border-b px-3 py-3">Área Mz</th><th className="border-b px-3 py-3">Lbs/Mz estimados</th>
              <th className="border-b px-3 py-3">{sortHeader("Lb total estimado", "lbTotalEstimado")}</th><th className="border-b px-3 py-3">{sortHeader("Lb cosechado", "lbCosechado")}</th><th className="border-b px-3 py-3">{sortHeader("Diferencia", "diferencia")}</th><th className="border-b px-3 py-3">{sortHeader("Lbs/mt lineal", "lbsMetroLineal")}</th>
              {semanas.map((week) => <th key={week.key} colSpan={2} className="border-b border-l border-slate-300 px-3 py-2 text-center">{week.label}<span className="mt-1 flex justify-around font-medium normal-case"><span>Proyectado</span><span>Real</span></span></th>)}
            </tr>
          </thead>
          <tbody>
            {filas.map((fila) => {
              const difference = fila.diferencia ?? (fila.totalCosechado ?? 0) - (fila.totalEstimado ?? 0);
              return <tr key={fila.cicloLoteId} className="hover:bg-emerald-50/40">
                <td className="sticky left-0 z-10 border-b border-r border-slate-100 bg-white px-3 py-2 font-semibold">{fila.finca?.nombre ?? "—"}<span className="block text-slate-500">{fila.lote?.codigo ?? "—"}</span></td>
                <td className="sticky left-32 z-10 border-b border-r border-slate-100 bg-white px-3 py-2 font-semibold"><Link to={`/cosechas/ciclos/${fila.cicloLoteId}`} className="text-sky-700 hover:underline">{fila.cicloCodigo}</Link><span className="block font-normal text-slate-500">{fila.cultivo?.nombre ?? "—"} · {fila.cicloEstado}</span></td>
                <td className="whitespace-nowrap border-b px-3 py-2">{fila.fechasiembra?.slice(0, 10) ?? "—"}</td><td className="border-b px-3 py-2">{numero(fila.diasAtraso ?? fila.dias_atraso, 0)}</td>
                <td className="whitespace-nowrap border-b px-3 py-2">{(fila.fechaEstimadaCosecha ?? fila.fecha_estimada_cosecha)?.slice(0, 10) ?? "—"}</td><td className="border-b px-3 py-2 text-center">{numero(fila.semanaProduccion1, 0)}</td><td className="border-b px-3 py-2 text-center">{numero(fila.semanaProduccion2, 0)}</td>
                <td className="border-b px-3 py-2 text-right">{numero(fila.areametroslineales, 0)}</td><td className="border-b px-3 py-2 text-right">{numero(fila.areamanzanas, 2)}</td><td className="border-b px-3 py-2 text-right">{numero(fila.lbsMzEstimado ?? fila.lbs_mz_estimado, 0)}</td>
                <td className="border-b px-3 py-2 text-right">{numero(fila.totalEstimado, 0)}</td><td className="border-b px-3 py-2 text-right">{numero(fila.totalCosechado, 0)}</td><td className={`border-b px-3 py-2 text-right font-bold ${difference >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{numero(fila.diferencia ?? difference, 0)}</td><td className="border-b px-3 py-2 text-right">{numero(fila.librasPorMetroLineal, 2)}</td>
                {semanas.flatMap((_, index) => [
                  <td key={`projected-${index}`} className="border-b border-l border-sky-100 bg-sky-50/50 px-3 py-2 text-right text-sky-800">{numero(cell(fila, index, "proyectado"), 0)}</td>,
                  <td key={`real-${index}`} className="border-b border-emerald-100 bg-emerald-50/40 px-3 py-2 text-right text-emerald-800">{numero(cell(fila, index, "real"), 0)}</td>,
                ])}
              </tr>;
            })}
            {filas.length > 0 && <tr className="sticky bottom-0 z-20 bg-slate-100 font-bold text-slate-800">
              <td className="sticky left-0 z-30 border-r px-3 py-3">Totales</td><td className="sticky left-32 z-30 border-r px-3 py-3">—</td>
              <td colSpan={8} className="px-3 py-3 text-right">Proyectado {numero(resumen?.totalEstimado, 0)} lb · Real {numero(resumen?.totalCosechado, 0)} lb</td>
              <td className="px-3 py-3 text-right">{numero(resumen?.totalEstimado, 0)}</td><td className="px-3 py-3 text-right">{numero(resumen?.totalCosechado, 0)}</td><td className="px-3 py-3 text-right">{numero(resumen?.diferenciaTotal, 0)}</td><td />
              {semanas.map((week) => <td key={week.key} colSpan={2} className="border-l border-slate-300 px-3 py-3 text-center">{numero(week.totalProyectado, 0)} / {numero(week.totalReal, 0)}</td>)}
            </tr>}
          </tbody>
        </table>
      </div>
      {loading && <div className="flex justify-center p-10"><Loader2 className="animate-spin text-emerald-600" /></div>}
      {!loading && !error && !filas.length && <div className="p-12 text-center"><RefreshCw className="mx-auto mb-2 text-slate-300" /><p className="font-semibold text-slate-600">No hay ciclos para los filtros seleccionados.</p><p className="text-sm text-slate-400">Prueba otro periodo o incluye ciclos sin proyección.</p></div>}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-slate-600">
        <span>{data?.total ?? 0} ciclos · Página {page} de {totalPages}</span>
        <div className="flex items-center gap-2">
          <select aria-label="Tamaño de página" className="rounded-lg border px-2 py-1" value={filtros.limit} onChange={(event) => changeParam("limit", event.target.value)}>{[10, 20, 50, 100].map((size) => <option key={size}>{size}</option>)}</select>
          <button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Anterior</button>
          <button type="button" disabled={page >= totalPages} onClick={() => changePage(page + 1)} className="rounded-lg border px-3 py-1 disabled:opacity-40">Siguiente</button>
        </div>
      </footer>
    </div>
    {semanas.length > 0 && <p className="text-xs text-slate-500">Cada semana muestra libras proyectadas / libras reales. El contrato agrupa semanas de domingo a sábado (America/Guatemala).</p>}
  </section>;
}
