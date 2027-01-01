import { useCallback, useEffect, useMemo, useState } from "react";
import { useDebounce } from "@/hooks/useDebounce";
import { AlertTriangle, ChevronLeft, ChevronRight, Download, FileText, Info, LayoutGrid, Loader2, Plus, RefreshCw, Search, SlidersHorizontal, TableProperties, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Tooltip } from "radix-ui";
import { Badge } from "@/components/ui/Badge";
import { BuscadorSelect, type BuscadorSelectOption } from "@/components/ui/BuscadorSelect";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/services/api";
import { boletasCosechaService, type BoletaCosecha, type BoletaCosechaFila, type BoletaCosechaPayload, type BoletasFiltros, type BoletasResumen, type EstadoBoleta } from "@/services/boletasCosechaService";
import { cosechasService, type CatalogoOption } from "@/services/cosechasService";
import { lotesService, type CicloLote } from "@/services/lotesService";
import { mensajeDeApiError } from "@/services/apiErrorMessage";
import { fechaDiaAISO, formatCantidad, formatFecha } from "@/modules/movimientos/utils/format";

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
  libras: "", librasRechazo: "0", librasVendidas: "", codigoTrazabilidad: "", observaciones: "",
});

/** Convierte el texto de un input numérico a número solo si es válido; si no, null. */
const numeroDeInput = (value: string) => {
  const limpio = value.trim();
  if (limpio === "") return null;
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : null;
};

/** Libras vendidas sugeridas: totales − rechazo, sin bajar de cero. */
const calcularVendidas = (totales: string, rechazo: string) => {
  const total = numeroDeInput(totales);
  if (total === null) return "";
  const rechazoNum = numeroDeInput(rechazo) ?? 0;
  return String(Math.max(0, total - rechazoNum));
};

/** Etiqueta con ícono Info + tooltip nativo (hover en escritorio). */
function LabelAyuda({ htmlFor, children, help, requerido }: { htmlFor: string; children: React.ReactNode; help: string; requerido?: boolean }) {
  return (
    <Label htmlFor={htmlFor}>
      {children}
      {requerido && <span className="text-rose-500">*</span>}
      <Tooltip.Root delayDuration={150}>
        <Tooltip.Trigger asChild>
          <span
            role="img"
            aria-label={`Ayuda: ${help}`}
            tabIndex={0}
            className="inline-flex cursor-help items-center text-slate-400 transition-colors hover:text-emerald-600"
          >
            <Info size={13} />
          </span>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="top"
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="z-[80] max-w-64 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-snug text-slate-700 shadow-lg animate-in fade-in-0 zoom-in-95 duration-150"
          >
            {help}
            <Tooltip.Arrow className="fill-white" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Label>
  );
}

/** Texto de ayuda breve debajo de campos que suelen confundirse. */
function Ayuda({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] leading-snug text-slate-500">{children}</p>;
}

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
const statusTabs: { value: EstadoBoleta | ""; label: string }[] = [
  { value: "", label: "Todas" },
  { value: "PENDIENTE", label: "Pendientes" },
  { value: "DESGLOSADA", label: "Desglosadas" },
  { value: "LIQUIDADA", label: "Liquidadas" },
  { value: "ANULADA", label: "Anuladas" },
];

const libras = (value: number | null | undefined) => `${formatCantidad(value ?? 0)} lb`;
const inputClass = "h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none transition-colors focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50";
const fechaCalendario = (value?: string | null) =>
  formatFecha(value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00-06:00` : value);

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
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  // Copia de los filtros editada dentro del Sheet: se aplica al pulsar "Aplicar".
  const [borrador, setBorrador] = useState<Record<string, string>>({});
  const [view, setView] = useState<"cards" | "table">("table");
  const [modal, setModal] = useState<"crear" | "editar" | null>(null);
  const [editando, setEditando] = useState<BoletaCosecha | null>(null);
  const [form, setForm] = useState<FormBoleta>(emptyForm);
  // `false` = Libras vendidas se recalcula sola (totales − rechazo).
  // `true` = el usuario escribió el valor (o la boleta ya venía con uno): se respeta tal cual.
  const [vendidasEditadoManualmente, setVendidasEditadoManualmente] = useState(false);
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
  const [confirmarAnulacion, setConfirmarAnulacion] = useState(false);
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
  const debouncedQ = useDebounce(q, 400);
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
    q: debouncedQ.trim() || undefined,
    sortBy: sortBy as BoletasFiltros["sortBy"],
    sortDir,
  }), [page, limit, estado, empacadoraId, filterFincaId, filterLoteId, filterCicloId, cultivoId, estadoCiclo, fechaInicio, fechaFin, soloPendientes, conRechazo, lbsMin, lbsMax, debouncedQ, sortBy, sortDir]);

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
      setHasLoaded(true);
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

  // Cascada Finca -> Lote -> Ciclo dentro del Sheet de filtros (usa la copia en borrador).
  const [borradorLotes, setBorradorLotes] = useState<Lote[]>([]);
  const [borradorCiclos, setBorradorCiclos] = useState<CicloLote[]>([]);
  const borradorFincaId = borrador.fincaId ?? "";
  const borradorLoteId = borrador.loteId ?? "";
  useEffect(() => {
    let active = true;
    setBorradorLotes([]);
    if (!filtrosAbiertos || !borradorFincaId) return;
    apiFetch(`/api/fincas/${encodeURIComponent(borradorFincaId)}/lotes`)
      .then((response) => response.json() as Promise<Lote[]>)
      .then((loaded) => { if (active) setBorradorLotes(loaded); })
      .catch(() => { if (active) setBorradorLotes([]); });
    return () => { active = false; };
  }, [filtrosAbiertos, borradorFincaId]);
  useEffect(() => {
    let active = true;
    setBorradorCiclos([]);
    if (!filtrosAbiertos || !borradorLoteId) return;
    lotesService.getCiclos(borradorLoteId).then((loaded) => { if (active) setBorradorCiclos(loaded); })
      .catch(() => { if (active) setBorradorCiclos([]); });
    return () => { active = false; };
  }, [filtrosAbiertos, borradorLoteId]);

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
    if (boleta) {
      // Si la boleta ya trae librasVendidas guardadas, se respeta el dato de la BD.
      const vendidasGuardadas = boleta.libras_vendidas;
      setVendidasEditadoManualmente(vendidasGuardadas !== null && vendidasGuardadas !== undefined);
      setForm({
        empacadoraId: boleta.empacadoraId ?? boleta.empacadoraid ?? "",
        numeroBoleta: boleta.numero_boleta ?? "",
        numeroEnvio: boleta.numero_envio ?? "",
        fechaEnvio: boleta.fecha_envio?.slice(0, 10) ?? "",
        libras: String(boleta.libras ?? ""),
        // Si el rechazo viene nulo/vacío se muestra 0 (coherente con el payload: 0 por defecto).
        librasRechazo: boleta.libras_rechazo === null || boleta.libras_rechazo === undefined
          ? "0"
          : String(boleta.libras_rechazo),
        librasVendidas: vendidasGuardadas === null || vendidasGuardadas === undefined
          ? ""
          : String(vendidasGuardadas),
        codigoTrazabilidad: boleta.codigo_trazabilidad ?? "",
        observaciones: boleta.observaciones ?? "",
      });
    } else {
      setVendidasEditadoManualmente(false);
      setForm(emptyForm());
    }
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

  /** Cambia totales o rechazo y, si el usuario no editó vendidas a mano, recalcula vendidas. */
  const cambiarLibras = (campo: "libras" | "librasRechazo", valor: string) => {
    setForm((prev) => {
      const siguiente = { ...prev, [campo]: valor };
      if (!vendidasEditadoManualmente) {
        siguiente.librasVendidas = calcularVendidas(siguiente.libras, siguiente.librasRechazo);
      }
      return siguiente;
    });
  };

  const cambiarVendidasManualmente = (valor: string) => {
    setVendidasEditadoManualmente(true);
    setForm((prev) => ({ ...prev, librasVendidas: valor }));
  };

  const recalcularVendidas = () => {
    setVendidasEditadoManualmente(false);
    setForm((prev) => ({ ...prev, librasVendidas: calcularVendidas(prev.libras, prev.librasRechazo) }));
  };

  const guardarBoleta = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.empacadoraId || !form.fechaEnvio || Number(form.libras) <= 0) {
      setError("Selecciona una empacadora, indica la fecha y registra libras totales mayores que cero.");
      return;
    }
    // Libras vendidas: solo se exige que no sea negativa; no debe cuadrar con totales − rechazo.
    const vendidasNum = numeroDeInput(form.librasVendidas);
    if (vendidasNum !== null && vendidasNum < 0) {
      setError("Las libras vendidas no pueden ser negativas.");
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
      // Se guarda tal cual lo ingresó el usuario (o el cálculo automático); vacío = 0.
      librasVendidas: vendidasNum ?? 0,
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
  const filtroKeys = ["empacadoraId", "fechaInicio", "fechaFin", "fincaId", "loteId", "cicloLoteId", "cultivoId", "estadoCiclo", "conRechazo", "lbsMin", "lbsMax", "soloPendientes"];
  const filtrosActivos = Object.entries(filtros).filter(([key, value]) =>
    filtroKeys.includes(key) && value !== undefined && value !== "",
  );
  const hayFiltros = filtrosActivos.length > 0;
  const filtroLabels: Record<string, string> = {
    empacadoraId: "Empacadora",
    fechaInicio: "Desde",
    fechaFin: "Hasta",
    fincaId: "Finca",
    loteId: "Lote",
    cicloLoteId: "Ciclo",
    cultivoId: "Cultivo",
    estadoCiclo: "Estado del ciclo",
    conRechazo: "Rechazo",
    lbsMin: "Lbs mín.",
    lbsMax: "Lbs máx.",
    soloPendientes: "Saldo pendiente",
  };
  const etiquetaFiltro = (key: string, value: unknown) => {
    if (key === "empacadoraId") return empacadoras.find((item) => item.id === value)?.nombre ?? String(value);
    if (key === "fincaId") return fincas.find((item) => item.id === value)?.nombre ?? String(value);
    if (key === "loteId") return filtroLotes.find((item) => item.id === value)?.codigo ?? String(value);
    if (key === "cicloLoteId") {
      const ciclo = filtroCiclos.find((item) => (item.cicloLoteId ?? item.id) === value);
      return ciclo ? (ciclo.cicloCodigo ?? ciclo.codigo) : String(value);
    }
    if (key === "cultivoId") {
      const cultivo = cultivos.find((item) => item.id === value);
      return cultivo ? `${cultivo.nombre}${cultivo.variedad ? ` · ${cultivo.variedad}` : ""}` : String(value);
    }
    if (key === "conRechazo") return value === true || value === "true" ? "Con rechazo" : "Sin rechazo";
    if (key === "soloPendientes") return "Solo con saldo pendiente";
    if (key === "estadoCiclo") return value === "ABIERTO" ? "Abierto" : "Cerrado";
    return String(value);
  };
  const aplicado = (key: string) => (searchParams.get(key) ?? "");
  const abrirFiltros = () => {
    setBorrador({
      empacadoraId: aplicado("empacadoraId"),
      fechaInicio: aplicado("fechaInicio"),
      fechaFin: aplicado("fechaFin"),
      fincaId: aplicado("fincaId"),
      loteId: aplicado("loteId"),
      cicloLoteId: aplicado("cicloLoteId"),
      cultivoId: aplicado("cultivoId"),
      estadoCiclo: aplicado("estadoCiclo"),
      conRechazo: aplicado("conRechazo"),
      lbsMin: aplicado("lbsMin"),
      lbsMax: aplicado("lbsMax"),
      soloPendientes: aplicado("soloPendientes"),
    });
    setFiltrosAbiertos(true);
  };
  const setBorradorParam = (key: string, value: string) => {
    setBorrador((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "fincaId") { next.loteId = ""; next.cicloLoteId = ""; }
      if (key === "loteId") next.cicloLoteId = "";
      return next;
    });
  };
  const aplicarFiltros = () => {
    const next = new URLSearchParams(searchParams);
    filtroKeys.forEach((key) => {
      const value = borrador[key] ?? "";
      if (value) next.set(key, value);
      else next.delete(key);
    });
    next.delete("page");
    next.delete("mesResumen");
    setSearchParams(next);
    setFiltrosAbiertos(false);
  };
  const cargandoInicial = loading && !hasLoaded;

  // Aviso no bloqueante: vendidas no cuadra con totales − rechazo.
  const totalesNum = numeroDeInput(form.libras);
  const vendidasNumActual = numeroDeInput(form.librasVendidas);
  const esperadoVendidas = totalesNum === null ? null : totalesNum - (numeroDeInput(form.librasRechazo) ?? 0);
  const diferenciaVendidas = totalesNum !== null && vendidasNumActual !== null && esperadoVendidas !== null
    ? Math.abs(vendidasNumActual - esperadoVendidas)
    : 0;
  const mostrarAvisoVendidas = diferenciaVendidas > 0.001;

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
      setConfirmarAnulacion(false);
      setDetalle(await boletasCosechaService.obtener(seleccionada.id));
      await cargar();
    } catch (cancelError) {
      setDetailError(mensajeDeApiError(cancelError, null, "No se pudo anular la boleta."));
    } finally {
      setDetailBusy(false);
    }
  };

  return (
    <Tooltip.Provider delayDuration={150} skipDelayDuration={300}>
    <section className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Boletas de recepción</h1>
          <p className="text-sm text-slate-500">Registro de boletas, saldo pendiente y desgloses por ciclo.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            onClick={() => void exportar()}
            disabled={exporting || loading}
            aria-label="Exportar CSV"
            className="gap-1.5 border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50"
          >
            {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            <span className="hidden sm:inline">Exportar CSV</span>
          </Button>
          <Button
            onClick={() => abrirFormulario()}
            aria-label="Nueva boleta"
            className="gap-1.5 bg-emerald-600 font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus size={16} strokeWidth={2.5} />
            <span className="hidden sm:inline">Nueva boleta</span>
            <span className="sm:hidden">Nueva</span>
          </Button>
        </div>
      </header>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 overflow-x-auto rounded-xl bg-slate-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {statusTabs.map((tab) => {
              const activo = estado === tab.value;
              return (
                <button
                  key={tab.value || "todas"}
                  type="button"
                  onClick={() => changeParam("estado", tab.value)}
                  aria-pressed={activo}
                  className={cn(
                    "shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    activo ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-60">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={q}
              onChange={(event) => changeParam("q", event.target.value)}
              placeholder="Buscar folio, envío o trazabilidad..."
              aria-label="Buscar boletas"
              className="h-9 border-slate-300 bg-white pl-9 pr-9 text-slate-900 placeholder:text-slate-400 focus-visible:border-emerald-500 focus-visible:ring-emerald-500/20"
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2">
              {q ? (
                <button type="button" onClick={() => changeParam("q", "")} aria-label="Limpiar búsqueda" className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700">
                  <X size={15} />
                </button>
              ) : loading ? <Loader2 size={15} className="animate-spin text-slate-400" /> : null}
            </span>
          </div>

                    <Button
            variant="outline"
            onClick={abrirFiltros}
            aria-expanded={filtrosAbiertos}
            aria-label={hayFiltros ? `Filtros (${filtrosActivos.length})` : "Filtros"}
            className={cn(
              "gap-1.5 border-slate-200 bg-white font-semibold hover:bg-slate-50",
              hayFiltros && "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
            )}
          >
            <SlidersHorizontal size={15} />
            <span className="hidden sm:inline">Filtros</span>
            {hayFiltros && (
              <span className="flex size-5 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                {filtrosActivos.length}
              </span>
            )}
          </Button>

          <div className="flex rounded-xl border border-slate-200 bg-white p-0.5">
            <button type="button" onClick={() => setView("cards")} aria-label="Vista de tarjetas" aria-pressed={view === "cards"} className={cn("rounded-lg p-1.5 transition-colors", view === "cards" ? "bg-emerald-50 text-emerald-600" : "text-slate-400 hover:text-slate-600")}>
              <LayoutGrid size={16} />
            </button>
            <button type="button" onClick={() => setView("table")} aria-label="Vista de tabla" aria-pressed={view === "table"} className={cn("rounded-lg p-1.5 transition-colors", view === "table" ? "bg-emerald-50 text-emerald-600" : "text-slate-400 hover:text-slate-600")}>
              <TableProperties size={16} />
            </button>
          </div>

          <Button
            variant="outline"
            onClick={() => void cargar()}
            disabled={loading}
            aria-label="Actualizar"
            className="gap-1.5 border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={15} className={cn(loading && "animate-spin")} />
            <span className="hidden lg:inline">Actualizar</span>
          </Button>
        </div>
        {hayFiltros && (
          <div className="flex flex-wrap items-center gap-1.5">
            {filtrosActivos.map(([key, value]) => (
              <button key={key} type="button" onClick={() => changeParam(key, "")} title={`Quitar filtro: ${filtroLabels[key] ?? key}`} className="group flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-0.5 pl-2.5 pr-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700">
                {filtroLabels[key] ?? key}: {etiquetaFiltro(key, value)}
                <X size={12} className="text-slate-400 group-hover:text-rose-500" />
              </button>
            ))}
            <button type="button" onClick={limpiarFiltros} className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 hover:underline">Limpiar todo</button>
          </div>
        )}
      </div>

      <section aria-label="Resumen de boletas" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Boletas</p>
          <p className="mt-0.5 text-lg font-extrabold leading-none text-slate-900">{resumen ? formatCantidad(resumen.totalBoletas) : "—"}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Libras totales</p>
          <p className="mt-0.5 text-lg font-extrabold leading-none text-slate-900">{resumen ? libras(resumen.totalLibras) : "—"}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">Pendientes</p>
          <p className="mt-0.5 text-lg font-extrabold leading-none text-amber-900">{resumen ? libras(resumen.totalLibrasPendientes) : "—"}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-700">Rechazo</p>
          <p className="mt-0.5 text-lg font-extrabold leading-none text-rose-900">{resumen ? libras(resumen.totalLibrasRechazo) : "—"}</p>
        </div>
        <div className="col-span-2 flex items-center justify-end gap-1.5 text-[11px] text-slate-500 lg:col-span-4">
          {filtroPorDesglose && resumen && resumen.totalLibrasFiltradas !== null && (
            <span className="font-semibold text-sky-700">{libras(resumen.totalLibrasFiltradas)} en este filtro</span>
          )}
          <span className={cn(hayFiltros ? "font-semibold text-emerald-700" : "")}>{hayFiltros ? "Según filtros aplicados" : "Todas las boletas"}</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{formatCantidad(total)}</span>
        </div>
      </section>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      {cargandoInicial ? (
        view === "table" ? (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-4 border-b border-slate-200 bg-slate-50 px-4 py-3">
              {Array.from({ length: 7 }, (_, index) => <Skeleton key={index} className="h-3 flex-1" />)}
            </div>
            <div className="divide-y divide-slate-100">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="flex items-center gap-4 px-4 py-4">
                  <Skeleton className="h-4 w-1/6" /><Skeleton className="h-4 w-1/6" /><Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-6 w-20 rounded-full" /><Skeleton className="h-4 w-1/6" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-6 w-20 rounded-full" /></div>
                <Skeleton className="mt-3 h-14 w-full rounded-lg" />
                <div className="mt-3 flex justify-between"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-16" /></div>
              </div>
            ))}
          </div>
        )
      ) : boletas.length > 0 ? (
        <>
          {view === "table" ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <Table className="min-w-[1200px]">
                <TableHeader>
                  <TableRow className="hover:bg-slate-50">
                    <TableHead className="h-10 whitespace-nowrap px-3 text-[11px]">{sortHeader("Empacadora", "empacadora")}</TableHead>
                    <TableHead className="h-10 whitespace-nowrap px-3 text-[11px]">{sortHeader("Folio / Env\u00edo", "numeroBoleta")}</TableHead>
                    <TableHead className="h-10 whitespace-nowrap px-3 text-[11px]">Cultivo / variedad</TableHead>
                    <TableHead className="h-10 whitespace-nowrap px-3 text-[11px]">{sortHeader("Fecha env\u00edo", "fechaEnvio")}</TableHead>
                    <TableHead className="h-10 whitespace-nowrap px-3 text-[11px]">{sortHeader("Estado", "estado")}</TableHead>
                    <TableHead className="h-10 whitespace-nowrap px-3 text-right text-[11px]">{sortHeader("Libras totales", "libras")}</TableHead>
                    {filtroPorDesglose && <TableHead className="h-10 whitespace-nowrap px-3 text-right text-[11px]">Parte de este filtro</TableHead>}
                    <TableHead className="h-10 whitespace-nowrap px-3 text-right text-[11px]">Asignadas</TableHead>
                    <TableHead className="h-10 whitespace-nowrap px-3 text-right text-[11px]">Pendientes</TableHead>
                    <TableHead className="h-10 whitespace-nowrap px-3 text-right text-[11px]">Desgloses</TableHead>
                    <TableHead className="h-10 whitespace-nowrap px-3 text-[11px]">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {boletas.map((boleta) => {
                    const pending = Number(boleta.librasPendientes ?? (Number(boleta.libras) - Number(boleta.librasAsignadas ?? 0)));
                    const cultivosDetalle = (boleta.cultivos ?? []).map((item) => `${item.nombre}${item.variedad ? ` \u00b7 ${item.variedad}` : ""}`).join(", ");
                    const empacadoraNombre = boleta.empacadoraNombre ?? boleta.empacadora?.nombre ?? "\u2014";
                    return (
                      <TableRow
                        key={boleta.id}
                        onClick={() => void abrirDetalle(boleta)}
                        className={cn("cursor-pointer", pending > 0 && boleta.estado !== "ANULADA" ? "bg-amber-50/40" : "")}
                      >
                        <TableCell className="max-w-[190px] truncate px-3 py-2.5 font-semibold text-slate-800" title={empacadoraNombre}>{empacadoraNombre}</TableCell>
                        <TableCell className="px-3 py-2.5">
                          <span className="block font-bold uppercase leading-tight tracking-tight text-slate-800">{boleta.numero_boleta || "Sin folio"}</span>
                          <span className="block truncate text-xs text-slate-500">{boleta.numero_envio || boleta.codigo_trazabilidad || "\u2014"}</span>
                        </TableCell>
                        <TableCell className="max-w-[180px] px-3 py-2.5" title={cultivosDetalle || undefined}>
                          <span className="block truncate font-medium leading-tight text-slate-800">{boleta.cultivoNombre ?? "\u2014"}</span>
                          <span className="block truncate text-xs text-slate-500">{boleta.variedadNombre ?? "\u2014"}</span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap px-3 py-2.5 text-slate-500">{fechaCalendario(boleta.fecha_envio)}</TableCell>
                        <TableCell className="px-3 py-2.5"><Badge variant="outline" className={cn("whitespace-nowrap text-[10px] font-bold uppercase", statusClass[boleta.estado] ?? "")}>{boleta.estado}</Badge></TableCell>
                        <TableCell className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{libras(boleta.libras)}</TableCell>
                        {filtroPorDesglose && <TableCell className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-sky-800">{libras(boleta.librasFiltradas)}</TableCell>}
                        <TableCell className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-600">{libras(boleta.librasAsignadas)}</TableCell>
                        <TableCell className={cn("whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums", pending > 0 ? "text-amber-700" : "text-slate-600")}>{libras(pending)}</TableCell>
                        <TableCell className="px-3 py-2.5 text-right tabular-nums text-slate-600">{formatCantidad(boleta.totalCosechas ?? 0)}</TableCell>
                        <TableCell className="whitespace-nowrap px-2 py-2.5" onClick={(event) => event.stopPropagation()}>
                          <Button type="button" variant="ghost" size="sm" onClick={() => void abrirDetalle(boleta)} className="h-8 px-2 font-semibold text-emerald-700 hover:text-emerald-800">Detalle</Button>
                          {boleta.estado !== "ANULADA" && boleta.estado !== "LIQUIDADA" && <Button type="button" variant="ghost" size="sm" onClick={() => abrirFormulario(boleta)} className="h-8 px-2 font-semibold text-slate-600">Editar</Button>}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {boletas.map((boleta) => {
                const pending = Number(boleta.librasPendientes ?? (Number(boleta.libras) - Number(boleta.librasAsignadas ?? 0)));
                const cultivosDetalle = (boleta.cultivos ?? []).map((item) => `${item.nombre}${item.variedad ? ` · ${item.variedad}` : ""}`).join(", ");
                return (
                  <article key={boleta.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold uppercase tracking-tight text-slate-800">{boleta.numero_boleta || "Sin folio"}</h3>
                        <p className="truncate text-xs text-slate-500">{boleta.empacadoraNombre ?? boleta.empacadora?.nombre ?? "—"}</p>
                      </div>
                      <Badge variant="outline" className={cn("shrink-0 whitespace-nowrap text-[10px] font-bold uppercase", statusClass[boleta.estado] ?? "")}>{boleta.estado}</Badge>
                    </div>
                    <dl className="mt-3 space-y-1.5 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs text-slate-600">
                      <div className="flex justify-between gap-2"><dt>Cultivo</dt><dd className="truncate font-semibold text-slate-700" title={cultivosDetalle || undefined}>{boleta.cultivoNombre ?? "—"}{boleta.variedadNombre ? ` · ${boleta.variedadNombre}` : ""}</dd></div>
                      <div className="flex justify-between gap-2"><dt>Fecha de envío</dt><dd className="font-semibold text-slate-700">{fechaCalendario(boleta.fecha_envio)}</dd></div>
                      <div className="flex justify-between gap-2"><dt>Libras totales</dt><dd className="font-semibold text-slate-700">{libras(boleta.libras)}</dd></div>
                      <div className="flex justify-between gap-2"><dt>Saldo pendiente</dt><dd className={cn("font-semibold", pending > 0 ? "text-amber-700" : "text-slate-700")}>{libras(pending)}</dd></div>
                      {filtroPorDesglose && <div className="flex justify-between gap-2"><dt>Libras filtradas</dt><dd className="font-semibold text-sky-800">{libras(boleta.librasFiltradas)}</dd></div>}
                    </dl>
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <span className="text-[11px] text-slate-500">{boleta.numero_envio || boleta.codigo_trazabilidad || "—"} · {formatCantidad(boleta.totalCosechas ?? 0)} desglose(s)</span>
                      <div className="flex shrink-0">
                        <Button type="button" variant="ghost" size="sm" onClick={() => void abrirDetalle(boleta)} className="font-semibold text-emerald-700 hover:text-emerald-800">Detalle</Button>
                        {boleta.estado !== "ANULADA" && boleta.estado !== "LIQUIDADA" && <Button type="button" variant="ghost" size="sm" onClick={() => abrirFormulario(boleta)} className="font-semibold text-slate-600">Editar</Button>}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-slate-500">
              Mostrando <span className="font-semibold text-slate-800">{(page - 1) * limit + 1}–{Math.min(page * limit, total)}</span> de{" "}
              <span className="font-semibold text-slate-800">{formatCantidad(total)}</span> boletas
            </p>
            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
                Filas
                <select value={limit} onChange={(event) => changeParam("limit", event.target.value)} aria-label="Boletas por página" disabled={loading} className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-700 outline-none transition-colors focus-visible:border-slate-300 focus-visible:ring-2 focus-visible:ring-slate-200 disabled:opacity-50">
                  {[10, 20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="sm" onClick={() => changeParam("page", String(page - 1))} disabled={page <= 1 || loading} className="gap-1 border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50"><ChevronLeft size={16} /> Anterior</Button>
                <span className="px-1 text-xs text-slate-400">{page} / {totalPages || 1}</span>
                <Button variant="outline" size="sm" onClick={() => changeParam("page", String(page + 1))} disabled={page >= totalPages || loading} className="gap-1 border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50">Siguiente <ChevronRight size={16} /></Button>
              </div>
            </div>
          </div>
        </>
      ) : !loading && !error ? (
        <Card className="border-slate-200">
          <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
            <div className="rounded-full bg-slate-100 p-3 text-slate-400"><Search size={24} /></div>
            <p className="text-sm font-semibold text-slate-700">{filtrosActivos.length || q || estado ? "Sin resultados para los filtros aplicados" : "Aún no hay boletas"}</p>
            <p className="max-w-xs text-xs text-slate-500">{filtrosActivos.length || q || estado ? "Ajusta los filtros o limpia la búsqueda para ver más resultados." : "Crea una nueva boleta para empezar a verlas aquí."}</p>
            {filtrosActivos.length || q || estado ? (
              <Button variant="outline" size="sm" onClick={limpiarFiltros} className="mt-2 gap-1.5 font-semibold">
                <X size={14} /> Limpiar filtros
              </Button>
            ) : (
              <Button size="sm" onClick={() => abrirFormulario()} className="mt-2 gap-1.5 bg-emerald-600 font-semibold text-white hover:bg-emerald-700">
                <Plus size={14} strokeWidth={2.5} /> Nueva boleta
              </Button>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Sheet open={filtrosAbiertos} onOpenChange={(open) => (open ? abrirFiltros() : setFiltrosAbiertos(false))}>
        <SheetContent side="right" className="p-0 sm:max-w-md">
          <SheetHeader className="px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><SlidersHorizontal size={16} /></span>
              <SheetTitle>Filtros</SheetTitle>
            </div>
            <SheetDescription>Ajusta el listado y el resumen. Los cambios se aplican al confirmar.</SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-4">
            <fieldset className="space-y-3">
              <legend className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">Periodo y planta</legend>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="boletas-fecha-inicio">Fecha envío desde</Label>
                  <Input id="boletas-fecha-inicio" type="date" className="h-9 border-slate-300 bg-white" value={borrador.fechaInicio ?? ""} onChange={(event) => setBorradorParam("fechaInicio", event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="boletas-fecha-fin">Fecha envío hasta</Label>
                  <Input id="boletas-fecha-fin" type="date" className="h-9 border-slate-300 bg-white" value={borrador.fechaFin ?? ""} onChange={(event) => setBorradorParam("fechaFin", event.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="boletas-empacadora-filtro">Empacadora</Label>
                <select id="boletas-empacadora-filtro" className={inputClass} value={borrador.empacadoraId ?? ""} onChange={(event) => setBorradorParam("empacadoraId", event.target.value)}>
                  <option value="">Todas</option>{empacadoras.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                </select>
                {!empacadoras.length && <Link to="/cosechas/catalogos/empacadoras" className="block text-[11px] font-semibold text-emerald-700 hover:underline">No hay empacadoras activas: adminístralas en Catálogos</Link>}
              </div>
            </fieldset>

            <fieldset className="space-y-3 border-t border-slate-100 pt-4">
              <legend className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">Origen (opcional)</legend>
              <div className="space-y-1.5">
                <Label htmlFor="boletas-finca">Finca</Label>
                <select id="boletas-finca" className={inputClass} value={borradorFincaId} onChange={(event) => setBorradorParam("fincaId", event.target.value)}>
                  <option value="">Todas</option>{fincas.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="boletas-lote">Lote</Label>
                <select id="boletas-lote" className={inputClass} value={borradorLoteId} disabled={!borradorFincaId} onChange={(event) => setBorradorParam("loteId", event.target.value)}>
                  <option value="">Todos</option>{borradorLotes.map((item) => <option key={item.id} value={item.id}>{item.codigo}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="boletas-ciclo">Ciclo</Label>
                <select id="boletas-ciclo" className={inputClass} value={borrador.cicloLoteId ?? ""} disabled={!borradorLoteId} onChange={(event) => setBorradorParam("cicloLoteId", event.target.value)}>
                  <option value="">Todos</option>{borradorCiclos.map((item) => <option key={item.cicloLoteId ?? item.id} value={item.cicloLoteId ?? item.id}>{item.cicloCodigo ?? item.codigo} · {item.cicloEstado ?? item.estado}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="boletas-cultivo">Cultivo</Label>
                  <select id="boletas-cultivo" className={inputClass} value={borrador.cultivoId ?? ""} onChange={(event) => setBorradorParam("cultivoId", event.target.value)}>
                    <option value="">Todos</option>{cultivos.map((item) => <option key={item.id} value={item.id}>{item.nombre}{item.variedad ? ` · ${item.variedad}` : ""}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="boletas-estado-ciclo">Estado del ciclo</Label>
                  <select id="boletas-estado-ciclo" className={inputClass} value={borrador.estadoCiclo ?? ""} onChange={(event) => setBorradorParam("estadoCiclo", event.target.value)}>
                    <option value="">Todos</option><option value="ABIERTO">Abierto</option><option value="CERRADO">Cerrado</option>
                  </select>
                </div>
              </div>
            </fieldset>

            <fieldset className="space-y-3 border-t border-slate-100 pt-4">
              <legend className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">Libras y estado</legend>
              <div className="space-y-1.5">
                <Label htmlFor="boletas-rechazo">Rechazo</Label>
                <select id="boletas-rechazo" className={inputClass} value={borrador.conRechazo ?? ""} onChange={(event) => setBorradorParam("conRechazo", event.target.value)}>
                  <option value="">Todos</option><option value="true">Con rechazo</option><option value="false">Sin rechazo</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="boletas-lbs-min">Libras mínimas</Label>
                  <Input id="boletas-lbs-min" type="number" min="0" className="h-9 border-slate-300 bg-white" value={borrador.lbsMin ?? ""} onChange={(event) => setBorradorParam("lbsMin", event.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="boletas-lbs-max">Libras máximas</Label>
                  <Input id="boletas-lbs-max" type="number" min="0" className="h-9 border-slate-300 bg-white" value={borrador.lbsMax ?? ""} onChange={(event) => setBorradorParam("lbsMax", event.target.value)} />
                </div>
              </div>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700">
                <input type="checkbox" checked={borrador.soloPendientes === "true"} onChange={(event) => setBorradorParam("soloPendientes", event.target.checked ? "true" : "")} />
                Solo con saldo pendiente
              </label>
            </fieldset>
          </div>
          <SheetFooter>
            <Button type="button" variant="outline" onClick={() => { limpiarFiltros(); setFiltrosAbiertos(false); }} className="gap-1.5 font-semibold text-slate-600 sm:mr-auto">
              <X size={15} /> Limpiar filtros
            </Button>
            <Button type="button" onClick={aplicarFiltros} className="bg-emerald-600 font-semibold text-white hover:bg-emerald-700">Aplicar / Cerrar</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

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
              <div className="space-y-1.5">
                <LabelAyuda htmlFor="boleta-numero" help="Folio que asigna la empacadora a la boleta de recepción. Opcional si aún no lo tienes.">
                  Número de boleta
                </LabelAyuda>
                <Input id="boleta-numero" className="h-9 border-slate-300 bg-white" value={form.numeroBoleta} onChange={(event) => setForm({ ...form, numeroBoleta: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <LabelAyuda htmlFor="boleta-envio" help="Número del envío/remisión con el que salió la carga. Opcional.">
                  Número de envío
                </LabelAyuda>
                <Input id="boleta-envio" className="h-9 border-slate-300 bg-white" value={form.numeroEnvio} onChange={(event) => setForm({ ...form, numeroEnvio: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <LabelAyuda
                  htmlFor="boleta-libras"
                  requerido
                  help="Libras bruto recibidas según la boleta de recepción, antes de descontar rechazos."
                >
                  Libras totales
                </LabelAyuda>
                <Input
                  id="boleta-libras"
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  className="h-9 border-slate-300 bg-white"
                  value={form.libras}
                  onChange={(event) => cambiarLibras("libras", event.target.value)}
                />
              </div>
              <div className="space-y-1.5"><Label htmlFor="boleta-trazabilidad">Código de trazabilidad</Label><Input id="boleta-trazabilidad" className="h-9 border-slate-300 bg-white" value={form.codigoTrazabilidad} onChange={(event) => setForm({ ...form, codigoTrazabilidad: event.target.value })} /></div>
              <div className="space-y-1.5">
                <LabelAyuda
                  htmlFor="boleta-rechazo"
                  help="Libras que el comprador rechazó. Se restan de las libras totales para sugerir las vendidas."
                >
                  Libras rechazo
                </LabelAyuda>
                <Input
                  id="boleta-rechazo"
                  type="number"
                  min="0"
                  step="0.01"
                  className="h-9 border-slate-300 bg-white"
                  value={form.librasRechazo}
                  onChange={(event) => cambiarLibras("librasRechazo", event.target.value)}
                />
                <Ayuda>Si no hubo rechazo, deja 0.</Ayuda>
              </div>
              <div className="space-y-1.5">
                <LabelAyuda
                  htmlFor="boleta-vendidas"
                  help="Puedes ajustarlo a mano; no tiene que cuadrar exactamente con totales − rechazo."
                >
                  Libras vendidas
                </LabelAyuda>
                <div className="flex gap-2">
                  <Input
                    id="boleta-vendidas"
                    type="number"
                    min="0"
                    step="0.01"
                    className="h-9 border-slate-300 bg-white"
                    value={form.librasVendidas}
                    onChange={(event) => cambiarVendidasManualmente(event.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={recalcularVendidas}
                    title="Restablecer a totales − rechazo"
                    className="shrink-0 border-slate-200 bg-white font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Recalcular
                  </Button>
                </div>
                <Ayuda>
                  {vendidasEditadoManualmente
                    ? "Valor manual: no se recalcula al cambiar totales o rechazo."
                    : "Se calcula solo: libras totales − libras rechazo."}
                </Ayuda>
                {mostrarAvisoVendidas && (
                  <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-snug text-amber-800">
                    <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                    <span>
                      No coincide con totales − rechazo ({formatCantidad(esperadoVendidas ?? 0)} lb). Puedes guardarlo así,
                      pero revisa si es intencional.
                    </span>
                  </p>
                )}
              </div>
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
      <ConfirmModal
        isOpen={confirmarAnulacion}
        onClose={() => setConfirmarAnulacion(false)}
        onConfirm={anularBoleta}
        title="Anular boleta"
        message="¿Confirmas anular esta boleta? Esta acción no se puede deshacer."
        confirmText="Anular boleta"
        confirmDisabled={!motivoAnulacion.trim()}
        isLoading={detailBusy}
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
                  <Button type="button" variant="destructive" disabled={detailBusy || Number(detalle.totalCosechas ?? desgloseRows.length) > 0} onClick={() => setConfirmarAnulacion(true)} className="w-full">Anular boleta</Button>
                </div>
              </section>}
            </>}
          </div>
        </SheetContent>
      </Sheet>
    </section>
    </Tooltip.Provider>
  );
}
