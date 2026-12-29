import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Download, FileText, Loader2, Plus, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { BuscadorSelect, type BuscadorSelectOption } from "@/components/ui/BuscadorSelect";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { apiFetch } from "@/services/api";
import { boletasCosechaService, type BoletaCosecha, type BoletaCosechaFila, type BoletaCosechaPayload, type BoletasFiltros, type BoletasResumen, type EstadoBoleta } from "@/services/boletasCosechaService";
import { cosechasService, type CatalogoOption } from "@/services/cosechasService";
import { lotesService, type CicloLote } from "@/services/lotesService";
import { mensajeDeApiError } from "@/services/apiErrorMessage";
import { fechaDiaAISO } from "@/modules/movimientos/utils/format";

type Finca = { id: string; nombre: string };
type Lote = { id: string; codigo: string; cultivo?: { nombre: string } };
type FormBoleta = {
  empacadoraId: string;
  numeroBoleta: string;
  numeroEnvio: string;
  fechaEnvio: string;
  libras: string;
  librasRechazo: string;
  librasVendidas: string;
  codigoTrazabilidad: string;
  observaciones: string;
};

const emptyForm = (): FormBoleta => ({
  empacadoraId: "", numeroBoleta: "", numeroEnvio: "", fechaEnvio: new Date().toLocaleDateString("en-CA"),
  libras: "", librasRechazo: "", librasVendidas: "", codigoTrazabilidad: "", observaciones: "",
});

const statusClass: Record<string, string> = {
  PENDIENTE: "bg-amber-100 text-amber-800",
  DESGLOSADA: "bg-sky-100 text-sky-800",
  LIQUIDADA: "bg-emerald-100 text-emerald-800",
  ANULADA: "bg-rose-100 text-rose-800",
};
const sortFields: NonNullable<BoletasFiltros["sortBy"]>[] = [
  "fechaEnvio", "numeroBoleta", "empacadora", "estado", "libras", "librasRechazo", "librasVendidas", "createdat",
];
const boletaStates: EstadoBoleta[] = ["PENDIENTE", "DESGLOSADA", "LIQUIDADA", "ANULADA"];

const libras = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString("es-GT", { maximumFractionDigits: 2 })} lb`;
const inputClass = "mt-1 w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-sm outline-none focus:border-emerald-500 focus:bg-white";

export function BoletasCosechaTab() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [boletas, setBoletas] = useState<BoletaCosechaFila[]>([]);
  const [resumen, setResumen] = useState<BoletasResumen | null>(null);
  const [empacadoras, setEmpacadoras] = useState<CatalogoOption[]>([]);
  const [fincas, setFincas] = useState<Finca[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [cultivos, setCultivos] = useState<CatalogoOption[]>([]);
  const [filtroLotes, setFiltroLotes] = useState<Lote[]>([]);
  const [filtroCiclos, setFiltroCiclos] = useState<CicloLote[]>([]);
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<"crear" | "editar" | null>(null);
  const [editando, setEditando] = useState<BoletaCosecha | null>(null);
  const [form, setForm] = useState<FormBoleta>(emptyForm);
  const [guardando, setGuardando] = useState(false);
  const [seleccionada, setSeleccionada] = useState<BoletaCosecha | null>(null);
  const [detalle, setDetalle] = useState<BoletaCosecha | null>(null);
  const [loadingDetalle, setLoadingDetalle] = useState(false);
  const [fincaId, setFincaId] = useState("");
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [loteId, setLoteId] = useState("");
  const [ciclos, setCiclos] = useState<CicloLote[]>([]);
  const [cicloLoteId, setCicloLoteId] = useState("");
  const [fechaDesglose, setFechaDesglose] = useState("");
  const [librasCampo, setLibrasCampo] = useState("");
  const [librasRechazo, setLibrasRechazo] = useState("");
  const [librasVendidas, setLibrasVendidas] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [motivoAnulacion, setMotivoAnulacion] = useState("");
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [desglosePorEliminar, setDesglosePorEliminar] = useState<string | null>(null);
  // Empacadora desactivada, usada por una boleta antigua: se mantiene visible al editar.
  const [empacadoraInactiva, setEmpacadoraInactiva] = useState<{ id: string; nombre: string } | null>(null);

  const page = Number(searchParams.get("page") || 1);
  const limit = Number(searchParams.get("limit") || 20);
  const requestedEstado = searchParams.get("estado");
  const estado = boletaStates.find((value) => value === requestedEstado) ?? "";
  const empacadoraId = searchParams.get("empacadoraId") ?? "";
  const fechaInicio = searchParams.get("fechaInicio") ?? "";
  const fechaFin = searchParams.get("fechaFin") ?? "";
  const soloPendientes = searchParams.get("soloPendientes") === "true";
  const q = searchParams.get("q") ?? "";
  const filterFincaId = searchParams.get("fincaId") ?? "";
  const filterLoteId = searchParams.get("loteId") ?? "";
  const filterCicloId = searchParams.get("cicloLoteId") ?? "";
  const cultivoId = searchParams.get("cultivoId") ?? "";
  const requestedEstadoCiclo = searchParams.get("estadoCiclo");
  const estadoCiclo = requestedEstadoCiclo === "ABIERTO" || requestedEstadoCiclo === "CERRADO" ? requestedEstadoCiclo : "";
  const conRechazo = searchParams.get("conRechazo") ?? "";
  const lbsMin = searchParams.get("lbsMin") ?? "";
  const lbsMax = searchParams.get("lbsMax") ?? "";
  const requestedSort = searchParams.get("sortBy");
  const sortBy = sortFields.find((field) => field === requestedSort) ?? "fechaEnvio";
  const sortDir = searchParams.get("sortDir") === "asc" ? "asc" : "desc";
  const filtros = useMemo<BoletasFiltros>(() => ({
    page, limit, estado: estado || undefined, empacadoraId: empacadoraId || undefined,
    fincaId: filterFincaId || undefined, loteId: filterLoteId || undefined,
    cicloLoteId: filterCicloId || undefined, cultivoId: cultivoId || undefined,
    estadoCiclo: estadoCiclo || undefined,
    fechaInicio: fechaInicio || undefined, fechaFin: fechaFin || undefined,
    soloPendientes: soloPendientes || undefined,
    conRechazo: conRechazo === "" ? undefined : conRechazo === "true",
    lbsMin: lbsMin === "" ? undefined : Number(lbsMin),
    lbsMax: lbsMax === "" ? undefined : Number(lbsMax),
    q: q.trim() || undefined,
    sortBy: sortBy as BoletasFiltros["sortBy"],
    sortDir,
  }), [page, limit, estado, empacadoraId, filterFincaId, filterLoteId, filterCicloId, cultivoId, estadoCiclo, fechaInicio, fechaFin, soloPendientes, conRechazo, lbsMin, lbsMax, q, sortBy, sortDir]);

  const changeParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    if (key === "fincaId") { next.delete("loteId"); next.delete("cicloLoteId"); }
    if (key === "loteId") next.delete("cicloLoteId");
    setSearchParams(next);
  };

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resultado = await boletasCosechaService.listar(filtros);
      setBoletas(resultado.boletas);
      setResumen(resultado.resumen);
      setTotal(resultado.total);
      setTotalPages(resultado.totalPages);
    } catch (loadError) {
      setError(mensajeDeApiError(loadError, null, "No se pudieron cargar las boletas."));
    } finally {
      setLoading(false);
    }
  }, [filtros]);

    useEffect(() => { void cargar(); }, [cargar]);

  useEffect(() => {
    Promise.all([
      cosechasService.getEmpacadoras(),
      apiFetch("/api/fincas").then((response) => response.json() as Promise<Finca[]>),
      cosechasService.getCultivos(),
    ]).then(([loadedEmpacadoras, loadedFincas, loadedCultivos]) => {
      setEmpacadoras(loadedEmpacadoras);
      setFincas(loadedFincas);
      setCultivos(loadedCultivos);
    }).catch((loadError: unknown) => setError(mensajeDeApiError(loadError, null, "No se pudieron cargar los catálogos.")));
  }, []);

  useEffect(() => {
    let active = true;
    setFiltroLotes([]);
    if (!filterFincaId) return;
    apiFetch(`/api/fincas/${encodeURIComponent(filterFincaId)}/lotes`)
      .then((response) => response.json() as Promise<Lote[]>)
      .then((loaded) => { if (active) setFiltroLotes(loaded); })
      .catch((loadError: unknown) => { if (active) setError(mensajeDeApiError(loadError, null, "No se pudieron cargar los lotes.")); });
    return () => { active = false; };
  }, [filterFincaId]);
  useEffect(() => {
    let active = true;
    setFiltroCiclos([]);
    if (!filterLoteId) return;
    lotesService.getCiclos(filterLoteId).then((loaded) => { if (active) setFiltroCiclos(loaded); })
      .catch((loadError: unknown) => { if (active) setError(mensajeDeApiError(loadError, null, "No se pudieron cargar los ciclos.")); });
    return () => { active = false; };
  }, [filterLoteId]);

  const saldoActual = Number(detalle?.librasPendientes ?? (
    Number(detalle?.libras ?? 0) - Number(detalle?.librasAsignadas ?? 0)
  ));
  const estadoNoEditable = detalle?.estado === "LIQUIDADA" || detalle?.estado === "ANULADA";
  const desgloseRows = detalle?.cosecha ?? detalle?.cosechas ?? [];
  const fincaOptions: BuscadorSelectOption[] = fincas.map((item) => ({
    value: item.id,
    label: item.nombre,
  }));
  const loteOptions: BuscadorSelectOption[] = lotes.map((item) => ({
    value: item.id,
    label: item.codigo,
    description: item.cultivo?.nombre,
  }));
  const cicloOptions: BuscadorSelectOption[] = ciclos.map((item) => ({
    value: item.cicloLoteId ?? item.id,
    label: item.cicloCodigo ?? item.codigo,
    description: `Estado: ${item.cicloEstado ?? item.estado}${item.cultivo?.nombre ? ` · ${item.cultivo.nombre}` : ""}`,
  }));
    const abrirFormulario = (boleta?: BoletaCosecha) => {
    setError(null);
    setEmpacadoraInactiva(null);
    if (boleta) {
      const actualId = boleta.empacadoraId ?? boleta.empacadoraid ?? "";
      const nombre = boleta.empacadoraNombre ?? boleta.empacadora?.nombre ?? "";
      if (actualId && !empacadoras.some((item) => item.id === actualId)) {
        setEmpacadoraInactiva({ id: actualId, nombre: nombre || "Empacadora inactiva" });
      }
    }
    setEditando(boleta ?? null);
    setForm(boleta ? {
      empacadoraId: boleta.empacadoraId ?? boleta.empacadoraid ?? "",
      numeroBoleta: boleta.numero_boleta ?? "",
      numeroEnvio: boleta.numero_envio ?? "",
      fechaEnvio: boleta.fecha_envio?.slice(0, 10) ?? "",
      libras: String(boleta.libras ?? ""),
      librasRechazo: String(boleta.libras_rechazo ?? ""),
      librasVendidas: String(boleta.libras_vendidas ?? ""),
      codigoTrazabilidad: boleta.codigo_trazabilidad ?? "",
      observaciones: boleta.observaciones ?? "",
    } : emptyForm());
        setModal(boleta ? "editar" : "crear");
  };

  /**
   * Soporte para enlaces externos (p. ej. Acciones rápidas): `?accion=nueva`
   * abre el Sheet de Nueva boleta. El parámetro se limpia con `replace: true`
   * para que no vuelva a abrir el Sheet al recargar la página.
   */
  useEffect(() => {
    if (searchParams.get("accion") !== "nueva") return;
    abrirFormulario();
    const next = new URLSearchParams(searchParams);
    next.delete("accion");
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);


  const guardarBoleta = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.empacadoraId || !form.fechaEnvio || Number(form.libras) <= 0) {
      setError("Selecciona una empacadora, indica la fecha y registra libras totales mayores que cero.");
      return;
    }
    setGuardando(true);
    setError(null);
    const payload: BoletaCosechaPayload = {
      empacadoraId: form.empacadoraId,
      numeroBoleta: form.numeroBoleta.trim() || undefined,
      numeroEnvio: form.numeroEnvio.trim() || undefined,
      fechaEnvio: fechaDiaAISO(form.fechaEnvio),
      libras: Number(form.libras),
      librasRechazo: Number(form.librasRechazo) || 0,
      librasVendidas: Number(form.librasVendidas) || 0,
      codigoTrazabilidad: form.codigoTrazabilidad.trim() || undefined,
      observaciones: form.observaciones.trim() || undefined,
    };
    try {
      if (editando) await boletasCosechaService.editar(editando.id, payload);
      else await boletasCosechaService.crear(payload);
      setModal(null);
      await cargar();
    } catch (saveError) {
      setError(mensajeDeApiError(saveError, null, "No se pudo guardar la boleta."));
    } finally {
      setGuardando(false);
    }
  };

  const abrirDetalle = async (boleta: BoletaCosecha) => {
    setSeleccionada(boleta);
    setDetalle(null);
    setDetailError(null);
    setFincaId("");
    setLotes([]);
    setCiclos([]);
    setFechaDesglose("");
    setLoteId("");
    setCicloLoteId("");
    setLibrasCampo("");
    setLibrasRechazo("");
    setLibrasVendidas("");
    setObservaciones("");
    setMotivoAnulacion("");
    setLoadingDetalle(true);
    try {
      setDetalle(await boletasCosechaService.obtener(boleta.id));
    } catch (loadError) {
      setDetailError(mensajeDeApiError(loadError, null, "No se pudo cargar el detalle de la boleta."));
    } finally {
      setLoadingDetalle(false);
    }
  };

  const seleccionarFinca = async (value: string) => {
    setFincaId(value);
    setLoteId("");
    setCicloLoteId("");
    setCiclos([]);
    if (!value) return setLotes([]);
    try {
      const response = await apiFetch(`/api/fincas/${encodeURIComponent(value)}/lotes`);
      setLotes(await response.json() as Lote[]);
    } catch (loadError) {
      setDetailError(mensajeDeApiError(loadError, null, "No se pudieron cargar los lotes de la finca."));
    }
  };

  const seleccionarLote = async (value: string) => {
    setLoteId(value);
    setCicloLoteId("");
    if (!value) return setCiclos([]);
    try {
      const loaded = await lotesService.getCiclos(value);
      setCiclos(loaded);
    } catch (loadError) {
      setDetailError(mensajeDeApiError(loadError, null, "No se pudieron cargar los ciclos del lote."));
    }
  };

  const agregarDesglose = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!seleccionada || !cicloLoteId || Number(librasCampo) <= 0) {
      setDetailError("Selecciona un ciclo e indica libras de campo mayores que cero.");
      return;
    }
    setDetailBusy(true);
    setDetailError(null);
    try {
      await boletasCosechaService.agregarDesglose(seleccionada.id, {
        cicloLoteId,
        fecha: fechaDesglose ? fechaDiaAISO(fechaDesglose) : undefined,
        librasCampo: Number(librasCampo),
        librasRechazo: Number(librasRechazo) || 0,
        librasVendidas: Number(librasVendidas) || 0,
        observaciones: observaciones.trim() || undefined,
      });
      setLibrasCampo("");
      setLibrasRechazo("");
      setLibrasVendidas("");
      setObservaciones("");
      setFincaId("");
      setLoteId("");
      setCicloLoteId("");
      setDetalle(await boletasCosechaService.obtener(seleccionada.id));
      await cargar();
    } catch (saveError) {
      setDetailError(mensajeDeApiError(saveError, null, "No se pudo agregar el desglose."));
    } finally {
      setDetailBusy(false);
    }
  };

  const eliminarDesglose = async (cosechaId: string) => {
    if (!seleccionada) return;
    setDetailBusy(true);
    setDetailError(null);
    try {
      await boletasCosechaService.eliminarDesglose(seleccionada.id, cosechaId);
      setDetalle(await boletasCosechaService.obtener(seleccionada.id));
      await cargar();
    } catch (removeError) {
      setDetailError(mensajeDeApiError(removeError, null, "No se pudo eliminar el desglose."));
    } finally {
      setDetailBusy(false);
    }
  };

  const exportar = async () => {
    setExporting(true);
    setError(null);
    try {
      await boletasCosechaService.exportar(filtros);
    } catch (exportError) {
      setError(mensajeDeApiError(exportError, null, "No se pudieron exportar las boletas."));
    } finally {
      setExporting(false);
    }
  };

  const limpiarFiltros = () => {
    setSearchParams(new URLSearchParams({ limit: String(limit) }));
  };

  const sortClick = (field: NonNullable<BoletasFiltros["sortBy"]>) => {
    const next = new URLSearchParams(searchParams);
    next.set("sortBy", field);
    next.set("sortDir", sortBy === field && sortDir === "desc" ? "asc" : "desc");
    next.delete("page");
    setSearchParams(next);
  };

  const sortHeader = (label: string, field: NonNullable<BoletasFiltros["sortBy"]>) =>
    <button type="button" onClick={() => sortClick(field)} className="whitespace-nowrap hover:text-emerald-700">
      {label}{sortBy === field ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
    </button>;

  const filtroPorDesglose = Boolean(filterFincaId || filterLoteId || filterCicloId || cultivoId);
  const filtrosActivos = Object.entries(filtros).filter(([key, value]) =>
    !["page", "limit", "sortBy", "sortDir"].includes(key) && value !== undefined && value !== "",
  );

  const anularBoleta = async () => {
    if (!seleccionada || !motivoAnulacion.trim()) {
      setDetailError("Escribe el motivo de anulación.");
      return;
    }
    setDetailBusy(true);
    setDetailError(null);
    try {
      await boletasCosechaService.anular(seleccionada.id, motivoAnulacion.trim());
      setMotivoAnulacion("");
      setDetalle(await boletasCosechaService.obtener(seleccionada.id));
      await cargar();
    } catch (cancelError) {
      setDetailError(mensajeDeApiError(cancelError, null, "No se pudo anular la boleta."));
    } finally {
      setDetailBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Boletas de recepción</h2>
          <p className="text-sm text-slate-500">Las boletas son el pilar de entrega; los desgloses se asignan por ciclo.</p>
        </div>
        <button onClick={() => abrirFormulario()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
          <Plus size={17} /> Nueva boleta
        </button>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-2 xl:grid-cols-4">
        <label className="relative text-xs font-semibold text-slate-500">Buscar folio / envío / trazabilidad
          <Search size={16} className="absolute left-3 top-9 text-slate-400" />
          <input className={`${inputClass} pl-9`} value={q} onChange={(event) => changeParam("q", event.target.value)} placeholder="Buscar..." />
        </label>
        <label className="text-xs font-semibold text-slate-500">Estado
          <select className={inputClass} value={estado} onChange={(event) => changeParam("estado", event.target.value)}>
            <option value="">Todos</option><option>PENDIENTE</option><option>DESGLOSADA</option><option>LIQUIDADA</option><option>ANULADA</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-500">Empacadora
          <select className={inputClass} value={empacadoraId} onChange={(event) => changeParam("empacadoraId", event.target.value)}>
            <option value="">Todas</option>{empacadoras.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
          </select>
          {!empacadoras.length && (
            <Link
              to="/cosechas/catalogos/empacadoras"
              className="mt-1 block text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              No hay empacadoras activas: adminístralas en Catálogos
            </Link>
          )}
        </label>
        <label className="text-xs font-semibold text-slate-500">Fecha envío desde<input type="date" className={inputClass} value={fechaInicio} onChange={(event) => changeParam("fechaInicio", event.target.value)} /></label>
        <label className="text-xs font-semibold text-slate-500">Fecha envío hasta<input type="date" className={inputClass} value={fechaFin} onChange={(event) => changeParam("fechaFin", event.target.value)} /></label>
        <label className="text-xs font-semibold text-slate-500">Finca<select className={inputClass} value={filterFincaId} onChange={(event) => changeParam("fincaId", event.target.value)}><option value="">Todas</option>{fincas.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-500">Lote<select className={inputClass} value={filterLoteId} disabled={!filterFincaId} onChange={(event) => changeParam("loteId", event.target.value)}><option value="">Todos</option>{filtroLotes.map((item) => <option key={item.id} value={item.id}>{item.codigo}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-500">Ciclo<select className={inputClass} value={filterCicloId} disabled={!filterLoteId} onChange={(event) => changeParam("cicloLoteId", event.target.value)}><option value="">Todos</option>{filtroCiclos.map((item) => <option key={item.cicloLoteId ?? item.id} value={item.cicloLoteId ?? item.id}>{item.cicloCodigo ?? item.codigo} · {item.cicloEstado ?? item.estado}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-500">Cultivo<select className={inputClass} value={cultivoId} onChange={(event) => changeParam("cultivoId", event.target.value)}><option value="">Todos</option>{cultivos.map((item) => <option key={item.id} value={item.id}>{item.nombre}{item.variedad ? ` · ${item.variedad}` : ""}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-500">Estado del ciclo<select className={inputClass} value={estadoCiclo} onChange={(event) => changeParam("estadoCiclo", event.target.value)}><option value="">Todos</option><option value="ABIERTO">Abierto</option><option value="CERRADO">Cerrado</option></select></label>
        <label className="text-xs font-semibold text-slate-500">Con rechazo<select className={inputClass} value={conRechazo} onChange={(event) => changeParam("conRechazo", event.target.value)}><option value="">Todos</option><option value="true">Con rechazo</option><option value="false">Sin rechazo</option></select></label>
        <label className="text-xs font-semibold text-slate-500">Libras mínimas<input type="number" min="0" className={inputClass} value={lbsMin} onChange={(event) => changeParam("lbsMin", event.target.value)} /></label>
        <label className="text-xs font-semibold text-slate-500">Libras máximas<input type="number" min="0" className={inputClass} value={lbsMax} onChange={(event) => changeParam("lbsMax", event.target.value)} /></label>
        <label className="flex items-center gap-2 self-end rounded-xl bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-800">
          <input type="checkbox" checked={soloPendientes} onChange={(event) => changeParam("soloPendientes", event.target.checked ? "true" : "")} />
          Solo con saldo pendiente
        </label>
        <button type="button" onClick={limpiarFiltros} className="self-end rounded-lg px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">Limpiar filtros</button>
      </div>
      {!!filtrosActivos.length && <div className="flex flex-wrap gap-2">{filtrosActivos.map(([key, value]) => <button key={key} type="button" onClick={() => changeParam(key, "")} className="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-800">{key}: {String(value)} ×</button>)}</div>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-bold uppercase text-slate-500">Boletas</p><p className="mt-1 text-xl font-extrabold">{resumen?.totalBoletas.toLocaleString("es-GT") ?? "—"}</p></article>
        <article className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-bold uppercase text-slate-500">Libras totales</p><p className="mt-1 text-xl font-extrabold">{libras(resumen?.totalLibras ?? 0)}</p></article>
        <article className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-bold uppercase text-amber-700">Libras pendientes</p><p className="mt-1 text-xl font-extrabold text-amber-900">{libras(resumen?.totalLibrasPendientes ?? 0)}</p></article>
        <article className="rounded-xl border border-rose-200 bg-rose-50 p-4"><p className="text-xs font-bold uppercase text-rose-700">Libras rechazo</p><p className="mt-1 text-xl font-extrabold text-rose-900">{libras(resumen?.totalLibrasRechazo ?? 0)}</p></article>
        {filtroPorDesglose && resumen && resumen.totalLibrasFiltradas !== null && <article className="rounded-xl border border-sky-200 bg-sky-50 p-4"><p className="text-xs font-bold uppercase text-sky-700">Libras filtradas</p><p className="mt-1 text-xl font-extrabold text-sky-900">{libras(resumen.totalLibrasFiltradas)}</p><p className="mt-1 text-xs text-sky-800">Parte de este filtro</p></article>}
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      <div className="flex justify-end">
        <button type="button" onClick={() => void exportar()} disabled={exporting || loading} className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 px-4 py-2 text-sm font-bold text-emerald-800 disabled:opacity-50">{exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Exportar CSV</button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500"><tr>
              <th className="px-4 py-3">{sortHeader("Empacadora", "empacadora")}</th><th className="px-4 py-3">{sortHeader("Folio / Envío", "numeroBoleta")}</th><th className="px-4 py-3">{sortHeader("Fecha envío", "fechaEnvio")}</th><th className="px-4 py-3">{sortHeader("Estado", "estado")}</th>
              <th className="px-4 py-3 text-right">{sortHeader("Libras totales", "libras")}</th>{filtroPorDesglose && <th className="px-4 py-3 text-right">Parte de este filtro</th>}<th className="px-4 py-3 text-right">Asignadas</th><th className="px-4 py-3 text-right">Pendientes</th><th className="px-4 py-3 text-right">Desgloses</th><th className="px-4 py-3">Acciones</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {boletas.map((boleta) => {
                const pending = Number(boleta.librasPendientes ?? (Number(boleta.libras) - Number(boleta.librasAsignadas ?? 0)));
                return <tr key={boleta.id} className={pending > 0 && boleta.estado !== "ANULADA" ? "bg-amber-50/40" : "hover:bg-slate-50"}>
                  <td className="px-4 py-3 font-semibold text-slate-800">{boleta.empacadoraNombre ?? boleta.empacadora?.nombre ?? "—"}</td>
                  <td className="px-4 py-3"><span className="font-semibold">{boleta.numero_boleta || "Sin folio"}</span><span className="block text-xs text-slate-500">{boleta.numero_envio || boleta.codigo_trazabilidad || "—"}</span></td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">{boleta.fecha_envio?.slice(0, 10) ?? "—"}</td>
                  <td className="px-4 py-3"><Badge variant="outline" className={statusClass[boleta.estado] ?? ""}>{boleta.estado}</Badge></td>
                  <td className="px-4 py-3 text-right">{libras(boleta.libras)}</td>{filtroPorDesglose && <td className="px-4 py-3 text-right font-semibold text-sky-800">{libras(boleta.librasFiltradas)}<span className="block text-[10px] font-normal">Parte de este filtro</span></td>}<td className="px-4 py-3 text-right">{libras(boleta.librasAsignadas)}</td>
                  <td className={`px-4 py-3 text-right font-bold ${pending > 0 ? "text-amber-700" : "text-slate-600"}`}>{libras(pending)}</td>
                  <td className="px-4 py-3 text-right">{boleta.totalCosechas ?? 0}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <button onClick={() => void abrirDetalle(boleta)} className="mr-3 font-semibold text-emerald-700 hover:underline">Detalle / desglose</button>
                    {boleta.estado !== "ANULADA" && boleta.estado !== "LIQUIDADA" && <button onClick={() => abrirFormulario(boleta)} className="font-semibold text-slate-600 hover:underline">Editar</button>}
                  </td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        {loading && <div className="flex justify-center p-10"><Loader2 className="animate-spin text-emerald-600" /></div>}
        {!loading && !error && !boletas.length && <p className="p-10 text-center text-sm text-slate-500">No hay boletas que coincidan con los filtros.</p>}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          <span>{total} boletas · Página {page} de {totalPages}</span>
          <div className="flex items-center gap-2"><select aria-label="Tamaño de página" className="rounded-lg border bg-white px-2 py-1" value={limit} onChange={(event) => changeParam("limit", event.target.value)}>{[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}</select><button disabled={page <= 1} onClick={() => changeParam("page", String(page - 1))} className="rounded-lg border p-1.5 disabled:opacity-40"><ChevronLeft size={16} /></button><button disabled={page >= totalPages} onClick={() => changeParam("page", String(page + 1))} className="rounded-lg border p-1.5 disabled:opacity-40"><ChevronRight size={16} /></button></div>
        </footer>
      </div>

      <Sheet open={modal !== null} onOpenChange={(open) => !open && setModal(null)}>
        <SheetContent side="right" className="p-0">
          <SheetHeader className="px-6 py-5">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><FileText size={16} /></span>
              <SheetTitle>{modal === "editar" ? "Editar boleta" : "Nueva boleta"}</SheetTitle>
            </div>
            <SheetDescription>La boleta se crea en estado PENDIENTE, incluso sin desgloses.</SheetDescription>
          </SheetHeader>
          {modal && <form onSubmit={guardarBoleta} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-5">
            {error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            <div className="flex flex-col gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="boleta-empacadora">Empacadora <span className="text-rose-500">*</span></Label>
                <select id="boleta-empacadora" required className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/20" value={form.empacadoraId} onChange={(event) => setForm({ ...form, empacadoraId: event.target.value })}>
                  <option value="">Selecciona empacadora</option>
                  {empacadoraInactiva && (
                    <option value={empacadoraInactiva.id}>{empacadoraInactiva.nombre} (inactiva)</option>
                  )}
                  {empacadoras.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                </select>
                {!empacadoras.length && (
                  <Link
                    to="/cosechas/catalogos/empacadoras"
                    className="text-[11px] font-semibold text-emerald-700 hover:underline"
                  >
                    Administrar empacadoras en Catálogos
                  </Link>
                )}
              </div>
              <div className="space-y-1.5"><Label htmlFor="boleta-fecha">Fecha de envío <span className="text-rose-500">*</span></Label><Input id="boleta-fecha" required type="date" className="h-9 border-slate-300 bg-white" value={form.fechaEnvio} onChange={(event) => setForm({ ...form, fechaEnvio: event.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="boleta-numero">Número de boleta</Label><Input id="boleta-numero" className="h-9 border-slate-300 bg-white" value={form.numeroBoleta} onChange={(event) => setForm({ ...form, numeroBoleta: event.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="boleta-envio">Número de envío</Label><Input id="boleta-envio" className="h-9 border-slate-300 bg-white" value={form.numeroEnvio} onChange={(event) => setForm({ ...form, numeroEnvio: event.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="boleta-libras">Libras totales <span className="text-rose-500">*</span></Label><Input id="boleta-libras" required type="number" min="0.01" step="0.01" className="h-9 border-slate-300 bg-white" value={form.libras} onChange={(event) => setForm({ ...form, libras: event.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="boleta-trazabilidad">Código de trazabilidad</Label><Input id="boleta-trazabilidad" className="h-9 border-slate-300 bg-white" value={form.codigoTrazabilidad} onChange={(event) => setForm({ ...form, codigoTrazabilidad: event.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="boleta-rechazo">Libras rechazo</Label><Input id="boleta-rechazo" type="number" min="0" step="0.01" className="h-9 border-slate-300 bg-white" value={form.librasRechazo} onChange={(event) => setForm({ ...form, librasRechazo: event.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="boleta-vendidas">Libras vendidas</Label><Input id="boleta-vendidas" type="number" min="0" step="0.01" className="h-9 border-slate-300 bg-white" value={form.librasVendidas} onChange={(event) => setForm({ ...form, librasVendidas: event.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="boleta-observaciones">Observaciones</Label><Textarea id="boleta-observaciones" className="min-h-24" value={form.observaciones} onChange={(event) => setForm({ ...form, observaciones: event.target.value })} /></div>
              <div className="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" onClick={() => setModal(null)} disabled={guardando}>Cancelar</Button>
                <Button type="submit" disabled={guardando} className="bg-emerald-600 font-semibold text-white hover:bg-emerald-700">{guardando ? "Guardando..." : "Guardar boleta"}</Button>
              </div>
            </div>
          </form>}
        </SheetContent>
      </Sheet>
      <ConfirmModal
        isOpen={desglosePorEliminar !== null}
        onClose={() => setDesglosePorEliminar(null)}
        onConfirm={async () => {
          if (desglosePorEliminar) await eliminarDesglose(desglosePorEliminar);
          setDesglosePorEliminar(null);
        }}
        title="Eliminar desglose"
        message="¿Confirmas eliminar este desglose de cosecha? Esta acción actualiza el saldo de la boleta."
        confirmText="Eliminar desglose"
        isDestructive
      />

      <Sheet open={seleccionada !== null} onOpenChange={(open) => {
        if (!open) {
          setSeleccionada(null);
          setDetalle(null);
        }
      }}>
        <SheetContent side="right" className="p-0">
          <SheetHeader className="px-6 py-5">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><FileText size={16} /></span>
              <SheetTitle>Detalle y desglose</SheetTitle>
            </div>
            <SheetDescription>{seleccionada?.numero_boleta || seleccionada?.numero_envio || "Boleta"} · {seleccionada?.empacadoraNombre ?? seleccionada?.empacadora?.nombre}</SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
            {loadingDetalle && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-emerald-600" /></div>}
            {!loadingDetalle && !detalle && !detailError && <p className="rounded-xl bg-slate-100 p-4 text-sm text-slate-600">No se recibió el detalle de la boleta.</p>}
            {detailError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{detailError}</p>}
            {detalle && <>
              <div className={`rounded-xl border p-3 ${saldoActual < 0 ? "border-rose-200 bg-rose-50" : saldoActual > 0 ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}>
                <p className="text-[11px] font-semibold uppercase text-slate-500">Saldo pendiente en tiempo real</p>
                <p className={`mt-1 text-xl font-bold ${saldoActual < 0 ? "text-rose-800" : "text-slate-900"}`}>{libras(saldoActual)}</p>
                <p className="mt-1 text-xs text-slate-600">Total {libras(detalle.libras)} · Asignadas {libras(detalle.librasAsignadas)} · {detalle.totalCosechas ?? desgloseRows.length} desglose(s)</p>
                {saldoActual < 0 && <p className="mt-2 text-xs font-medium text-rose-800">Sobreasignada por {libras(Math.abs(saldoActual))}. Elimina o corrige el desglose antes de agregar más libras.</p>}
              </div>
              <section>
                <h4 className="mb-2 text-sm font-semibold text-slate-800">Desgloses registrados</h4>
                <div className="space-y-2">
                  {desgloseRows.map((item) => {
                    const ciclo = item.cicloLote ?? item.ciclo_lote;
                    const cicloId = item.cicloLoteId ?? ciclo?.id;
                    const finca = item.fincaNombre ?? ciclo?.lote?.finca?.nombre ?? "Finca";
                    const lote = item.loteCodigo ?? ciclo?.lote?.codigo ?? "Lote";
                    const cultivo = item.cultivoNombre ?? ciclo?.cultivo?.nombre ?? "Cultivo";
                    const variedad = item.cultivoVariedad ?? ciclo?.cultivo?.variedad;
                    return <article key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 text-sm">
                      <div>
                        <p className="font-medium text-slate-800">{finca} · {lote} · {cicloId ? <Link to={`/cosechas/ciclos/${cicloId}`} className="text-sky-700 hover:underline">Ciclo {ciclo?.codigo ?? "—"} · Ver análisis</Link> : `Ciclo ${ciclo?.codigo ?? "—"}`}</p>
                        <p className="text-xs text-slate-500">{cultivo}{variedad ? ` · ${variedad}` : ""} · {ciclo?.estado ?? "—"} · {item.fecha?.slice(0, 10) ?? "—"} · {libras(item.libras_campo)}</p>
                      </div>
                      {!estadoNoEditable && <Button type="button" variant="ghost" size="sm" disabled={detailBusy} onClick={() => setDesglosePorEliminar(item.id)} className="text-rose-700 hover:text-rose-800">Eliminar</Button>}
                    </article>;
                  })}
                  {!desgloseRows.length && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Todavía no hay desgloses.</p>}
                </div>
              </section>
              {!estadoNoEditable && saldoActual > 0 && <form onSubmit={agregarDesglose} className="flex flex-col gap-4">
                <div><h4 className="text-sm font-semibold text-slate-800">Agregar desglose</h4><p className="text-xs text-slate-500">Elige finca, lote y ciclo para asignar estas libras.</p></div>
                <BuscadorSelect label="Finca *" placeholder="Seleccionar finca..." value={fincaId} options={fincaOptions} onChange={(value) => void seleccionarFinca(value)} />
                <BuscadorSelect label="Lote *" placeholder={fincaId ? "Seleccionar lote..." : "Selecciona primero una finca"} value={loteId} options={loteOptions} disabled={!fincaId} onChange={(value) => void seleccionarLote(value)} />
                <BuscadorSelect label="Ciclo *" placeholder={loteId ? "Seleccionar ciclo..." : "Selecciona primero un lote"} value={cicloLoteId} options={cicloOptions} disabled={!loteId} onChange={setCicloLoteId} />
                <p className="text-xs text-slate-500">Los ciclos ABIERTO y CERRADO están disponibles para entregas tardías.</p>
                <div className="space-y-1.5"><Label htmlFor="desglose-fecha">Fecha</Label><Input id="desglose-fecha" type="date" className="h-9 border-slate-300 bg-white" value={fechaDesglose || detalle.fecha_envio?.slice(0, 10) || ""} onChange={(event) => setFechaDesglose(event.target.value)} /></div>
                <div className="space-y-1.5">
                  <Label htmlFor="desglose-libras">Libras campo <span className="text-rose-500">*</span></Label>
                  <div className="flex gap-2"><Input id="desglose-libras" required type="number" min="0.01" max={saldoActual} step="0.01" className="h-9 border-slate-300 bg-white" value={librasCampo} onChange={(event) => setLibrasCampo(event.target.value)} /><Button type="button" variant="outline" onClick={() => setLibrasCampo(String(saldoActual))} className="shrink-0">Usar saldo</Button></div>
                  <p className="text-xs text-slate-500">Disponible: {libras(saldoActual)}</p>
                </div>
                <div className="space-y-1.5"><Label htmlFor="desglose-rechazo">Libras rechazo</Label><Input id="desglose-rechazo" type="number" min="0" step="0.01" className="h-9 border-slate-300 bg-white" value={librasRechazo} onChange={(event) => setLibrasRechazo(event.target.value)} /></div>
                <div className="space-y-1.5"><Label htmlFor="desglose-vendidas">Libras vendidas</Label><Input id="desglose-vendidas" type="number" min="0" step="0.01" className="h-9 border-slate-300 bg-white" value={librasVendidas} onChange={(event) => setLibrasVendidas(event.target.value)} /></div>
                <div className="space-y-1.5"><Label htmlFor="desglose-observaciones">Observaciones</Label><Textarea id="desglose-observaciones" className="min-h-20" value={observaciones} onChange={(event) => setObservaciones(event.target.value)} /></div>
                <Button type="submit" disabled={detailBusy} className="bg-emerald-600 font-semibold text-white hover:bg-emerald-700">{detailBusy ? "Guardando..." : "Agregar desglose"}</Button>
              </form>}
              {!estadoNoEditable && saldoActual === 0 && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">La boleta ya no tiene libras pendientes para asignar.</p>}
              {!estadoNoEditable && <section className="rounded-lg border border-rose-200 bg-rose-50 p-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-rose-800"><AlertTriangle size={16} /> Anular boleta</div>
                {Number(detalle.totalCosechas ?? desgloseRows.length) > 0 && <p className="mt-2 text-xs text-rose-700">Esta boleta aún tiene cosechas; el backend no permite anularla hasta eliminar todos los desgloses.</p>}
                <div className="mt-3 space-y-2">
                  <Input required value={motivoAnulacion} onChange={(event) => setMotivoAnulacion(event.target.value)} className="h-9 border-rose-200 bg-white" placeholder="Motivo de anulación" />
                  <Button type="button" variant="destructive" disabled={detailBusy || Number(detalle.totalCosechas ?? desgloseRows.length) > 0} onClick={() => void anularBoleta()} className="w-full">{detailBusy ? "Procesando..." : "Anular boleta"}</Button>
                </div>
              </section>}
            </>}
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
