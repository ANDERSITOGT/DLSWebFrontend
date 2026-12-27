import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, Loader2, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { boletasCosechaService } from "@/services/boletasCosechaService";
import { cosechasService, type BalanceCiclo, type BalanceFiltros, type BalanceSemana, type Cultivo } from "@/services/cosechasService";
import { apiFetch } from "@/services/api";

type Finca = { id: string; nombre: string };
const inputClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm outline-none focus:border-emerald-500";
const numero = (value: unknown) => Number(value ?? 0);
const textoNumero = (value: unknown, digits = 1) => numero(value).toLocaleString("es-GT", { maximumFractionDigits: digits });
const texto = (value: unknown) => value === undefined || value === null || value === "" ? "—" : String(value);

function valor(row: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null) return row[key];
  }
  return undefined;
}

function totalResumen(resumen: Record<string, unknown>, ...keys: string[]) {
  return numero(valor(resumen, ...keys));
}

function semanal(row: BalanceCiclo, semana: number, tipo: "proyectado" | "real") {
  const rowData = row as Record<string, unknown>;
  const semanas = Array.isArray(rowData.semanas) ? rowData.semanas as Array<Record<string, unknown>> : [];
  const linea = semanas.find((item) => numero(valor(item, "semana", "numero", "week")) === semana);
  if (linea) return numero(valor(linea, tipo, tipo === "proyectado" ? "proyeccion" : "cosechado", tipo === "proyectado" ? "estimado" : "libras"));
  const weekKey = `semana${semana}`;
  const value = valor(rowData, `${weekKey}${tipo === "proyectado" ? "Proyectado" : "Real"}`, `${tipo}${semana}`, `${tipo}_${semana}`);
  return numero(value);
}

export function BalanceCosechasTab() {
  const thisYear = new Date().getFullYear();
  const [fincas, setFincas] = useState<Finca[]>([]);
  const [cultivos, setCultivos] = useState<Cultivo[]>([]);
  const [fincaId, setFincaId] = useState("");
  const [cultivoId, setCultivoId] = useState("");
  const [estado, setEstado] = useState("");
  const [anio, setAnio] = useState(thisYear);
  const [semanaInicio, setSemanaInicio] = useState("");
  const [semanaFin, setSemanaFin] = useState("");
  const [incluirSinProyeccion, setIncluirSinProyeccion] = useState(true);
  const [data, setData] = useState<{ filas: BalanceCiclo[]; semanas: BalanceSemana[]; resumen: Record<string, unknown> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendientes, setPendientes] = useState({ cantidad: 0, libras: 0 });

  const filtros = useMemo<BalanceFiltros>(() => ({
    fincaId: fincaId || undefined,
    cultivoId: cultivoId || undefined,
    estado: estado ? estado as "ABIERTO" | "CERRADO" : undefined,
    anio,
    semanaInicio: semanaInicio ? Number(semanaInicio) : undefined,
    semanaFin: semanaFin ? Number(semanaFin) : undefined,
    incluirSinProyeccion,
  }), [fincaId, cultivoId, estado, anio, semanaInicio, semanaFin, incluirSinProyeccion]);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resultado = await cosechasService.getBalance(filtros);
      setData({ filas: resultado.filas ?? [], semanas: resultado.semanas ?? [], resumen: resultado.resumen ?? {} });
      const resumen = resultado.resumen as Record<string, unknown>;
      const hayCantidadPendiente = valor(resumen, "boletasPendientes", "boletas_pendientes", "totalBoletasPendientes") !== undefined;
      const hayLibrasPendientes = valor(resumen, "librasSinAsignar", "libras_sin_asignar", "lbsSinAsignar", "lbs_sin_asignar", "librasPendientes", "libras_pendientes") !== undefined;
      if (!hayCantidadPendiente || !hayLibrasPendientes) {
        try {
          const primeraPagina = await boletasCosechaService.listar({ page: 1, limit: 100, soloPendientes: true });
          const paginasRestantes = await Promise.all(
            Array.from({ length: Math.max(0, primeraPagina.totalPages - 1) }, (_, index) =>
              boletasCosechaService.listar({ page: index + 2, limit: 100, soloPendientes: true }),
            ),
          );
          const boletas = [primeraPagina, ...paginasRestantes].flatMap((pagina) => pagina.boletas);
          setPendientes({
            cantidad: primeraPagina.total,
            libras: boletas.reduce((sum, boleta) => sum + Number(boleta.librasPendientes ?? 0), 0),
          });
        } catch (pendingError) {
          setError(pendingError instanceof Error ? pendingError.message : "No se pudieron cargar las boletas pendientes.");
        }
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el balance de cosechas.");
    } finally {
      setLoading(false);
    }
  }, [filtros]);

  useEffect(() => {
    void Promise.all([
      apiFetch("/api/fincas").then((response) => response.json() as Promise<Finca[]>),
      cosechasService.getCultivos(),
    ]).then(([loadedFincas, loadedCultivos]) => {
      setFincas(loadedFincas);
      setCultivos(loadedCultivos);
    }).catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los filtros."));
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const exportar = async () => {
    setExporting(true);
    setError(null);
    try {
      await cosechasService.exportarBalance(filtros);
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : "No se pudo exportar el CSV.");
    } finally {
      setExporting(false);
    }
  };

  const filas = data?.filas ?? [];
  const semanas = data?.semanas ?? [];
  const resumen = data?.resumen ?? {};
  const estimadoResumen = valor(resumen, "totalEstimado", "total_estimado", "totalProyectado", "total_proyectado", "lbsEstimadas", "lbs_estimadas");
  const cosechadoResumen = valor(resumen, "totalCosechado", "total_cosechado", "totalReal", "total_real", "lbsCosechadas", "lbs_cosechadas");
  const estimadoTotal = estimadoResumen === undefined
    ? filas.reduce((sum, fila) => sum + numero(valor(fila, "totalEstimado", "total_estimado", "lbsEstimadas", "lbs_estimadas")), 0)
    : numero(estimadoResumen);
  const cosechadoTotal = cosechadoResumen === undefined
    ? filas.reduce((sum, fila) => sum + numero(valor(fila, "totalCosechado", "total_cosechado", "librasCosechadas", "libras_cosechadas")), 0)
    : numero(cosechadoResumen);
  const diferenciaResumen = valor(resumen, "diferenciaTotal", "diferencia_total", "totalDiferencia", "total_diferencia", "diferencia");
  const diferenciaTotal = diferenciaResumen === undefined ? cosechadoTotal - estimadoTotal : numero(diferenciaResumen);
  const boletasPendientes = valor(resumen, "boletasPendientes", "boletas_pendientes", "totalBoletasPendientes") === undefined
    ? pendientes.cantidad
    : totalResumen(resumen, "boletasPendientes", "boletas_pendientes", "totalBoletasPendientes");
  const lbsSinAsignar = valor(resumen, "librasSinAsignar", "libras_sin_asignar", "lbsSinAsignar", "lbs_sin_asignar", "librasPendientes", "libras_pendientes") === undefined
    ? pendientes.libras
    : totalResumen(resumen, "librasSinAsignar", "libras_sin_asignar", "lbsSinAsignar", "lbs_sin_asignar", "librasPendientes", "libras_pendientes");

  return (
    <section className="space-y-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><h2 className="text-xl font-bold text-slate-800">Balance de Cosechas</h2><p className="text-sm text-slate-500">Proyección y cosecha real por ciclo y semana productiva.</p></div>
        <button onClick={() => void exportar()} disabled={exporting || loading} className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50">
          {exporting ? <Loader2 className="animate-spin" size={16} /> : <Download size={16} />} Exportar CSV
        </button>
      </header>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold text-slate-500">Finca<select className={inputClass} value={fincaId} onChange={(event) => setFincaId(event.target.value)}><option value="">Todas</option>{fincas.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-500">Cultivo<select className={inputClass} value={cultivoId} onChange={(event) => setCultivoId(event.target.value)}><option value="">Todos</option>{cultivos.map((item) => <option key={item.id} value={item.id}>{item.nombre}{item.variedad ? ` · ${item.variedad}` : ""}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-500">Estado del ciclo<select className={inputClass} value={estado} onChange={(event) => setEstado(event.target.value)}><option value="">Todos</option><option value="ABIERTO">Abierto</option><option value="CERRADO">Cerrado</option></select></label>
        <label className="text-xs font-semibold text-slate-500">Año<input type="number" min="2000" max="2200" className={inputClass} value={anio} onChange={(event) => setAnio(Number(event.target.value))} /></label>
        <label className="text-xs font-semibold text-slate-500">Semana inicio<input type="number" min="1" max="53" className={inputClass} value={semanaInicio} onChange={(event) => setSemanaInicio(event.target.value)} placeholder="Desde" /></label>
        <label className="text-xs font-semibold text-slate-500">Semana fin<input type="number" min="1" max="53" className={inputClass} value={semanaFin} onChange={(event) => setSemanaFin(event.target.value)} placeholder="Hasta" /></label>
        <label className="flex items-center gap-2 self-end rounded-xl bg-slate-50 px-3 py-3 text-sm font-medium text-slate-700 sm:col-span-2"><input type="checkbox" checked={incluirSinProyeccion} onChange={(event) => setIncluirSinProyeccion(event.target.checked)} /> Incluir ciclos sin proyección</label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-sky-100 bg-sky-50 p-4"><p className="text-xs font-bold uppercase text-sky-700">Total estimado</p><p className="mt-1 text-2xl font-extrabold text-sky-950">{textoNumero(estimadoTotal)} lb</p></article>
        <article className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4"><p className="text-xs font-bold uppercase text-emerald-700">Total cosechado</p><p className="mt-1 text-2xl font-extrabold text-emerald-950">{textoNumero(cosechadoTotal)} lb</p></article>
        <article className={`rounded-2xl border p-4 ${diferenciaTotal >= 0 ? "border-emerald-100 bg-emerald-50" : "border-rose-100 bg-rose-50"}`}><p className={`text-xs font-bold uppercase ${diferenciaTotal >= 0 ? "text-emerald-700" : "text-rose-700"}`}>Diferencia total</p><p className={`mt-1 text-2xl font-extrabold ${diferenciaTotal >= 0 ? "text-emerald-950" : "text-rose-950"}`}>{textoNumero(diferenciaTotal)} lb</p></article>
        <Link to="/cosechas/boletas?soloPendientes=true" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 transition hover:bg-amber-100"><p className="text-xs font-bold uppercase text-amber-800">Boletas pendientes / sin asignar</p><p className="mt-1 text-xl font-extrabold text-amber-950">{boletasPendientes.toLocaleString("es-GT")} boletas</p><p className="text-sm font-semibold text-amber-800">{textoNumero(lbsSinAsignar)} lb sin asignar · Ver pendientes →</p></Link>
      </div>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"><AlertTriangle size={17} className="mt-0.5 shrink-0" />{error}</div>}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto scroll-smooth">
          <table className="w-full min-w-max border-separate border-spacing-0 text-left text-xs">
            <thead className="sticky top-0 z-30 bg-slate-100 text-[10px] font-bold uppercase tracking-wide text-slate-600">
              <tr><th className="sticky left-0 z-40 min-w-32 border-b border-r bg-slate-100 px-3 py-3">Finca / Lote</th><th className="sticky left-32 z-40 min-w-36 border-b border-r bg-slate-100 px-3 py-3">Ciclo / Cultivo</th>
                <th className="border-b px-3 py-3">Fecha siembra</th><th className="border-b px-3 py-3">Días atraso</th><th className="border-b px-3 py-3">Fecha estimada</th><th className="border-b px-3 py-3">Sem. prod. 1</th><th className="border-b px-3 py-3">Sem. prod. 2</th><th className="border-b px-3 py-3">Mt lineales</th><th className="border-b px-3 py-3">Área Mz</th><th className="border-b px-3 py-3">Lbs/Mz estimados</th><th className="border-b px-3 py-3">Lb total estimado</th><th className="border-b px-3 py-3">Lb cosechado</th><th className="border-b px-3 py-3">Diferencia</th><th className="border-b px-3 py-3">Lbs/mt lineal</th>
                {semanas.map((item) => <th key={item.semana} colSpan={2} className="border-b border-l border-slate-300 px-3 py-2 text-center">Sem. {item.semana}{item.etiqueta ? ` · ${item.etiqueta}` : ""}<span className="mt-1 flex justify-around font-medium normal-case"><span>Proyectado</span><span>Real</span></span></th>)}
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => {
                const row = fila as Record<string, unknown>;
                const finca = fila.finca?.nombre ?? String(valor(row, "fincaNombre", "finca_nombre") ?? "—");
                const lote = fila.lote?.codigo ?? String(valor(row, "loteCodigo", "lote_codigo") ?? "—");
                const ciclo = fila.cicloCodigo ?? String(valor(row, "codigo", "ciclo_codigo") ?? "—");
                const cultivo = fila.cultivo?.nombre ?? String(valor(row, "cultivoNombre", "cultivo_nombre") ?? "—");
                const cosechado = numero(valor(row, "totalCosechado", "total_cosechado", "librasCosechadas", "libras_cosechadas"));
                const estimado = numero(valor(row, "totalEstimado", "total_estimado", "lbsEstimadas", "lbs_estimadas"));
                const diferenciaValor = valor(row, "diferencia", "diferenciaTotal", "diferencia_total");
                const diferencia = diferenciaValor === undefined ? cosechado - estimado : numero(diferenciaValor);
                return <tr key={fila.cicloLoteId} className="hover:bg-emerald-50/40">
                  <td className="sticky left-0 z-10 border-b border-r border-slate-100 bg-white px-3 py-2 font-semibold">{finca}<span className="block text-slate-500">{lote}</span></td>
                  <td className="sticky left-32 z-10 border-b border-r border-slate-100 bg-white px-3 py-2 font-semibold">{ciclo}<span className="block font-normal text-slate-500">{cultivo} · {fila.cicloEstado}</span></td>
                  <td className="whitespace-nowrap border-b px-3 py-2">{String(valor(row, "fechasiembra", "fechaSiembra") ?? "—").slice(0, 10)}</td>
                  <td className="border-b px-3 py-2">{texto(valor(row, "diasAtraso", "dias_atraso"))}</td>
                  <td className="whitespace-nowrap border-b px-3 py-2">{String(valor(row, "fechaEstimadaCosecha", "fecha_estimada_cosecha") ?? "—").slice(0, 10)}</td>
                  <td className="border-b px-3 py-2 text-center">{texto(valor(row, "semanaProduccion1", "semana_produccion_1", "semanaProd1"))}</td><td className="border-b px-3 py-2 text-center">{texto(valor(row, "semanaProduccion2", "semana_produccion_2", "semanaProd2"))}</td>
                  <td className="border-b px-3 py-2 text-right">{textoNumero(valor(row, "areametroslineales", "areaMetrosLineales", "metrosLineales"), 0)}</td><td className="border-b px-3 py-2 text-right">{textoNumero(valor(row, "areamanzanas", "areaManzanas"), 2)}</td>
                  <td className="border-b px-3 py-2 text-right">{textoNumero(valor(row, "lbsMzEstimado", "lbs_mz_estimado"), 0)}</td><td className="border-b px-3 py-2 text-right">{textoNumero(estimado, 0)}</td><td className="border-b px-3 py-2 text-right">{textoNumero(cosechado, 0)}</td>
                  <td className={`border-b px-3 py-2 text-right font-bold ${diferencia >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{textoNumero(diferencia, 0)}</td><td className="border-b px-3 py-2 text-right">{textoNumero(valor(row, "librasPorMetroLineal", "libras_por_metro_lineal", "lbsPorMetro"), 2)}</td>
                  {semanas.map((semana) => <FragmentSemana key={semana.semana} semana={semana} fila={fila} />)}
                </tr>;
              })}
              {filas.length > 0 && <tr className="sticky bottom-0 z-20 bg-slate-100 font-bold text-slate-800">
                <td className="sticky left-0 z-30 border-r px-3 py-3">Totales</td><td className="sticky left-32 z-30 border-r px-3 py-3">—</td>
                <td colSpan={8} className="px-3 py-3 text-right">Proyectado {textoNumero(estimadoTotal, 0)} lb · Real {textoNumero(cosechadoTotal, 0)} lb</td><td className="px-3 py-3">{textoNumero(estimadoTotal, 0)}</td><td className="px-3 py-3">{textoNumero(cosechadoTotal, 0)}</td><td className={`px-3 py-3 ${diferenciaTotal < 0 ? "text-rose-700" : "text-emerald-700"}`}>{textoNumero(diferenciaTotal, 0)}</td><td />
                {semanas.map((semana) => <td key={semana.semana} colSpan={2} className="border-l border-slate-300 px-3 py-3 text-center">{textoNumero(semana.totalProyectado, 0)} / {textoNumero(semana.totalReal, 0)}</td>)}
              </tr>}
            </tbody>
          </table>
        </div>
        {loading && <div className="flex justify-center p-10"><Loader2 className="animate-spin text-emerald-600" /></div>}
        {!loading && !error && !filas.length && <div className="p-12 text-center"><RefreshCw className="mx-auto mb-2 text-slate-300" /><p className="font-semibold text-slate-600">No hay ciclos para los filtros seleccionados.</p><p className="text-sm text-slate-400">Prueba otro periodo o incluye ciclos sin proyección.</p></div>}
      </div>
      {semanas.length > 0 && <p className="text-xs text-slate-500">Cada semana muestra libras proyectadas / libras reales. El contrato agrupa semanas de domingo a sábado (America/Guatemala).</p>}
    </section>
  );
}

function FragmentSemana({ semana, fila }: { semana: BalanceSemana; fila: BalanceCiclo }) {
  const row = fila as Record<string, unknown>;
  const semanaRow = Array.isArray(row.semanas)
    ? (row.semanas as Array<Record<string, unknown>>).find((item) => numero(valor(item, "semana", "numero", "week")) === semana.semana)
    : undefined;
  const proyectado = semanaRow ? numero(valor(semanaRow, "proyectado", "proyeccion", "estimado")) : semanal(fila, semana.semana, "proyectado");
  const real = semanaRow ? numero(valor(semanaRow, "real", "cosechado", "libras")) : semanal(fila, semana.semana, "real");
  return <><td className="border-b border-l border-sky-100 bg-sky-50/50 px-3 py-2 text-right text-sky-800">{textoNumero(proyectado, 0)}</td><td className="border-b border-emerald-100 bg-emerald-50/40 px-3 py-2 text-right text-emerald-800">{textoNumero(real, 0)}</td></>;
}
