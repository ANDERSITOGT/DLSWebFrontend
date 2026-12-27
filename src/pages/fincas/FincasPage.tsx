import { Fragment, useState, useEffect } from "react";
import { 
  Sprout, 
  MapPin, 
  Plus, 
  Loader2, 
  ArrowLeft, 
  Search, 
  X,
  Tractor,
  Ruler,
  AlertOctagon,
  Power,
  Layers,
  Calendar
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { apiFetch } from "@/services/api";
import { aFechaInputGT, fechaDiaAISO } from "@/modules/movimientos/utils/format";

import { API_URL as API_BASE } from "@/services/api";
import { lotesService, type CicloLote } from "@/services/lotesService";
import { mensajeDeApiError } from "@/services/apiErrorMessage";

// --- TIPOS ---
type FincaStats = {
  totalLotes: number;
  activos: number;
  inactivos: number;
  areaActiva: string;
  metrosActivos: string;
};

type Finca = {
  id: string;
  nombre: string;
  ubicacion: string | null;
  stats: FincaStats;
};

type Lote = {
  id: string;
  codigo: string;
  estado: "ABIERTO" | "CERRADO";
  areamanzanas: number;
  areametroslineales: number;
  areahectareas: number; // 👈 Agregado al tipo
  fechasiembra: string | null;
  fechacierre: string | null;
  descripcion: string | null;
  activo?: boolean;
  cultivo: { id: string; nombre: string; variedad?: string | null };
};

type Cultivo = {
    id: string;
    nombre: string;
    variedad?: string | null;
};

export default function FincasPage() {
  const { token, user } = useAuth();
  
  // PERMISOS
  const puedeEditar = ["ADMIN", "BODEGUERO", "COSECHA"].includes(user?.rol || "");
  const puedeVerAnalisisCosechas = ["ADMIN", "COSECHA"].includes(user?.rol || "");

  // VISTAS
  const [view, setView] = useState<'DASHBOARD' | 'DETALLE'>('DASHBOARD');
  const [selectedFinca, setSelectedFinca] = useState<Finca | null>(null);

  // DASHBOARD
  const [fincas, setFincas] = useState<Finca[]>([]);
  const [loadingFincas, setLoadingFincas] = useState(true);
  const [showCrearFinca, setShowCrearFinca] = useState(false);
  const [newFincaData, setNewFincaData] = useState({ nombre: "", ubicacion: "" });

  // DETALLE
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [loadingLotes, setLoadingLotes] = useState(false);
  const [filtroLote, setFiltroLote] = useState("");
  const [ciclosPorLote, setCiclosPorLote] = useState<Record<string, CicloLote[]>>({});
  const [loteExpandidoId, setLoteExpandidoId] = useState<string | null>(null);
  const [cicloModal, setCicloModal] = useState<{ lote: Lote; accion: "ABRIR" | "CERRAR" | "EDITAR"; ciclo?: CicloLote } | null>(null);
  const [errorOperacion, setErrorOperacion] = useState<string | null>(null);
  const [guardandoCiclo, setGuardandoCiclo] = useState(false);
  const [cicloForm, setCicloForm] = useState({
    cultivoId: "",
    codigo: "",
    metrosLineales: "",
    areaManzanas: "",
    areaHectareas: "",
    fechaSiembra: "",
    fechaCierre: "",
    diasAtraso: "",
    lbsMzEstimado: "",
    fechaEstimadaCosecha: "",
    observaciones: "",
  });
  const puedeGestionarCiclos = ["ADMIN", "BODEGUERO"].includes(user?.rol || "");
  const esAdmin = user?.rol === "ADMIN";
  
  // MODAL CREAR LOTE
  const [showCrearLote, setShowCrearLote] = useState(false);
  const [cultivos, setCultivos] = useState<Cultivo[]>([]);
  const [errorCrearLote, setErrorCrearLote] = useState<string | null>(null);
  
  const [newLoteData, setNewLoteData] = useState({ 
      codigo: "", 
      cultivoid: "", 
      metrosLineales: "", 
      manzanas: 0,        
      hectareas: 0,       
      estado: "ABIERTO" 
  });

  // CARGA INICIAL
  useEffect(() => {
    cargarFincas();
    cargarCultivos(); 
  }, []);

  const cargarFincas = async () => {
    setLoadingFincas(true);
    try {
      const res = await fetch(`${API_BASE}/api/fincas`, { headers: { "Authorization": `Bearer ${token}` } });
      if (res.ok) setFincas(await res.json());
    } catch (e) { console.error(e); } 
    finally { setLoadingFincas(false); }
  };

  const cargarCultivos = async () => {
      try {
          // Ruta vigente: /api/catalogos/cultivos fue eliminada.
          const res = await apiFetch("/api/cosechas/cultivos");
          if (res.ok) setCultivos(await res.json());
      } catch (e) { console.error(e); }
  }

  // CREAR FINCA
  const handleCrearFinca = async () => {
    if (!newFincaData.nombre.trim()) return;
    try {
      const res = await fetch(`${API_BASE}/api/fincas`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify(newFincaData)
      });
      if (res.ok) {
        setNewFincaData({ nombre: "", ubicacion: "" });
        setShowCrearFinca(false);
        cargarFincas();
      } else {
        alert("Error: Nombre duplicado o inválido");
      }
    } catch (e) { console.error(e); }
  };

  const handleSelectFinca = (finca: Finca) => {
    setSelectedFinca(finca);
    setView('DETALLE');
    cargarLotes(finca.id);
  };

  const cargarLotes = async (fincaId: string) => {
    setLoadingLotes(true);
    setErrorOperacion(null);
    try {
      const res = await fetch(`${API_BASE}/api/fincas/${fincaId}/lotes`, {
        headers: { "Authorization": `Bearer ${token}` }
      });
      if (!res.ok) throw new Error("No se pudieron cargar los lotes.");
      const cargados: Lote[] = await res.json();
      setLotes(cargados);
      const ciclos = await Promise.all(cargados.map(async (lote) => {
        try {
          return [lote.id, await lotesService.getCiclos(lote.id)] as const;
        } catch (error) {
          console.error(`Error cargando ciclos del lote ${lote.codigo}:`, error);
          return [lote.id, []] as const;
        }
      }));
      setCiclosPorLote(Object.fromEntries(ciclos));
    } catch (error) {
      setErrorOperacion(mensajeDeApiError(error, null, "No se pudieron cargar los lotes."));
    }
    finally { setLoadingLotes(false); }
  };

  // CÁLCULO DE ÁREAS (MODAL)
  const handleMetrosChange = (val: string) => {
      const ml = parseFloat(val) || 0;
      setNewLoteData({
          ...newLoteData,
          metrosLineales: val,
          manzanas: ml / 7000,
          hectareas: ml / 10000
      });
  };

  // CREAR LOTE
  const handleCrearLote = async () => {
      setErrorCrearLote(null);
      if(!selectedFinca || !newLoteData.codigo || !newLoteData.cultivoid) return;
      
      const payload = {
          codigo: newLoteData.codigo,
          cultivoid: newLoteData.cultivoid,
          areametroslineales: parseFloat(newLoteData.metrosLineales) || 0,
          areamanzanas: newLoteData.manzanas,
          areahectareas: newLoteData.hectareas,
          estado: newLoteData.estado
      };

      try {
          const res = await fetch(`${API_BASE}/api/fincas/${selectedFinca.id}/lotes`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
              body: JSON.stringify(payload)
          });
          
          const data = await res.json();

          if(res.ok) {
              setNewLoteData({ codigo: "", cultivoid: "", metrosLineales: "", manzanas: 0, hectareas: 0, estado: "ABIERTO" });
              setShowCrearLote(false);
              cargarLotes(selectedFinca.id);
          } else {
              setErrorCrearLote(data.message || "Error al crear el lote.");
          }
      } catch { 
          setErrorCrearLote("Error de conexión con el servidor.");
      }
  };

  // ⚡ EDICIÓN TIPO EXCEL (CÁLCULO AUTOMÁTICO VISUAL)
  const handleUpdateLote = async (id: string, field: keyof Lote, value: any) => {
    if(!puedeEditar) return;

    // Actualización optimista en Frontend
    setLotes(prev => prev.map(l => {
        if(l.id === id) {
            const updatedLote = { ...l, [field]: value };
            
            // Si el usuario edita METROS LINEALES, recalculamos MZ y HA visualmente
            if (field === 'areametroslineales') {
                const ml = Number(value);
                updatedLote.areamanzanas = ml / 7000;
                updatedLote.areahectareas = ml / 10000;
            }
            return updatedLote;
        }
        return l;
    }));

    // Enviar al Backend (El backend también recalcula por seguridad)
    try {
      // Los inputs type="date" entregan "YYYY-MM-DD"; se envían como ISO con
      // offset de Guatemala para no desplazar el día.
      const valorAEnviar =
        field === "fechasiembra" || field === "fechacierre"
          ? fechaDiaAISO(String(value))
          : value;
      await fetch(`${API_BASE}/api/fincas/lotes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body: JSON.stringify({ [field]: valorAEnviar })
      });
    } catch (e) { console.error("Error guardando", e); }
  };

  const abrirModalCiclo = (lote: Lote, accion: "ABRIR" | "CERRAR") => {
    setErrorOperacion(null);
    setCicloForm({
      cultivoId: lote.cultivo.id,
      codigo: "",
      metrosLineales: "",
      areaManzanas: "",
      areaHectareas: "",
      fechaSiembra: "",
      fechaCierre: "",
      diasAtraso: "",
      lbsMzEstimado: "",
      fechaEstimadaCosecha: "",
      observaciones: "",
    });
    setCicloModal({ lote, accion });
  };

  const abrirEdicionProyeccion = (lote: Lote, ciclo: CicloLote) => {
    setErrorOperacion(null);
    setCicloForm({
      cultivoId: ciclo.cultivoId ?? ciclo.cultivo?.id ?? lote.cultivo.id,
      codigo: ciclo.cicloCodigo ?? ciclo.codigo,
      metrosLineales: String(ciclo.areametroslineales ?? ""),
      areaManzanas: String(ciclo.areamanzanas ?? ""),
      areaHectareas: String(ciclo.areahectareas ?? ""),
      fechaSiembra: aFechaInputGT(ciclo.fechasiembra),
      fechaCierre: "",
      diasAtraso: String(ciclo.diasAtraso ?? ciclo.dias_atraso ?? ""),
      lbsMzEstimado: String(ciclo.lbsMzEstimado ?? ciclo.lbs_mz_estimado ?? ""),
      fechaEstimadaCosecha: aFechaInputGT(ciclo.fechaEstimadaCosecha ?? ciclo.fecha_estimada_cosecha),
      observaciones: ciclo.observaciones ?? "",
    });
    setCicloModal({ lote, accion: "EDITAR", ciclo });
  };

  const guardarCiclo = async () => {
    if (!cicloModal || !selectedFinca) return;
    setGuardandoCiclo(true);
    setErrorOperacion(null);
    try {
      if (cicloModal.accion === "ABRIR") {
        const metros = Number(cicloForm.metrosLineales);
        await lotesService.abrirCiclo(cicloModal.lote.id, {
          cultivoId: cicloForm.cultivoId,
          codigo: cicloForm.codigo.trim(),
          ...(Number.isFinite(metros) && metros > 0 ? { areametroslineales: metros } : {}),
          ...(cicloForm.areaManzanas !== ""
            ? { areamanzanas: Number(cicloForm.areaManzanas) }
            : Number.isFinite(metros) && metros > 0 ? { areamanzanas: metros / 7000 } : {}),
          ...(cicloForm.areaHectareas !== ""
            ? { areahectareas: Number(cicloForm.areaHectareas) }
            : Number.isFinite(metros) && metros > 0 ? { areahectareas: metros / 10000 } : {}),
          ...(cicloForm.fechaSiembra ? { fechasiembra: fechaDiaAISO(cicloForm.fechaSiembra) } : {}),
          ...(cicloForm.diasAtraso !== "" ? { diasAtraso: Number(cicloForm.diasAtraso) } : {}),
          ...(cicloForm.lbsMzEstimado !== "" ? { lbsMzEstimado: Number(cicloForm.lbsMzEstimado) } : {}),
          ...(cicloForm.fechaEstimadaCosecha ? { fechaEstimadaCosecha: fechaDiaAISO(cicloForm.fechaEstimadaCosecha) } : {}),
          ...(cicloForm.observaciones.trim() ? { observaciones: cicloForm.observaciones.trim() } : {}),
        });
      } else if (cicloModal.accion === "CERRAR") {
        const cicloAbierto = (ciclosPorLote[cicloModal.lote.id] ?? []).find(
          (ciclo) => (ciclo.cicloEstado ?? ciclo.estado) === "ABIERTO",
        );
        if (!cicloAbierto) throw new Error("No se encontró un ciclo abierto para cerrar.");
        await lotesService.cerrarCiclo(
          cicloModal.lote.id,
          cicloAbierto.cicloLoteId ?? cicloAbierto.id,
          cicloForm.fechaCierre ? fechaDiaAISO(cicloForm.fechaCierre) : undefined,
        );
      } else if (cicloModal.ciclo) {
        await lotesService.actualizarCiclo(
          cicloModal.lote.id,
          cicloModal.ciclo.cicloLoteId ?? cicloModal.ciclo.id,
          {
            ...(cicloForm.diasAtraso !== "" ? { diasAtraso: Number(cicloForm.diasAtraso) } : {}),
            ...(cicloForm.lbsMzEstimado !== "" ? { lbsMzEstimado: Number(cicloForm.lbsMzEstimado) } : {}),
            ...(cicloForm.fechaEstimadaCosecha ? { fechaEstimadaCosecha: fechaDiaAISO(cicloForm.fechaEstimadaCosecha) } : {}),
            ...(cicloForm.areaManzanas !== "" ? { areamanzanas: Number(cicloForm.areaManzanas) } : {}),
            ...(cicloForm.metrosLineales !== "" ? { areametroslineales: Number(cicloForm.metrosLineales) } : {}),
            ...(cicloForm.areaHectareas !== "" ? { areahectareas: Number(cicloForm.areaHectareas) } : {}),
            ...(cicloForm.fechaSiembra ? { fechasiembra: fechaDiaAISO(cicloForm.fechaSiembra) } : {}),
            observaciones: cicloForm.observaciones,
          },
        );
      }
      setCicloModal(null);
      await cargarLotes(selectedFinca.id);
    } catch (error) {
      setErrorOperacion(mensajeDeApiError(error, null, "No se pudo actualizar el ciclo."));
    } finally {
      setGuardandoCiclo(false);
    }
  };

  const alternarActivo = async (lote: Lote) => {
    const nuevoActivo = lote.activo === false;
    setErrorOperacion(null);
    try {
      await apiFetch(`/api/fincas/lotes/${encodeURIComponent(lote.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ activo: nuevoActivo }),
      });
      setLotes((anteriores) =>
        anteriores.map((item) => item.id === lote.id ? { ...item, activo: nuevoActivo } : item),
      );
    } catch (error) {
      setErrorOperacion(mensajeDeApiError(error, null, "No se pudo cambiar el estado del lote."));
    }
  };

  const filteredLotes = lotes.filter(l => 
    l.codigo.toLowerCase().includes(filtroLote.toLowerCase()) ||
    l.cultivo.nombre.toLowerCase().includes(filtroLote.toLowerCase()) ||
    (l.cultivo.variedad && l.cultivo.variedad.toLowerCase().includes(filtroLote.toLowerCase()))
  );

  return (
    <div className="space-y-8 pb-20 animate-in fade-in duration-500">
      
      {/* HEADER */}
      <div className="bg-gradient-to-r from-emerald-600 to-teal-600 p-6 rounded-2xl shadow-lg text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          {view === 'DETALLE' && (
             <button onClick={() => { setView('DASHBOARD'); cargarFincas(); }} className="flex items-center gap-2 text-emerald-100 hover:text-white transition-colors mb-2 text-xs font-bold uppercase tracking-wider">
                <ArrowLeft size={14}/> Volver al Dashboard
             </button>
          )}
          <h1 className="text-3xl font-extrabold flex items-center gap-3">
             <Tractor size={32} className="text-emerald-200" />
             {view === 'DASHBOARD' ? "Centros de Producción" : `Lotes: ${selectedFinca?.nombre}`}
          </h1>
          <p className="text-emerald-100 text-sm mt-1 max-w-xl">
             {view === 'DASHBOARD' 
                ? "Gestión centralizada de fincas y áreas de cultivo." 
                : <span className="flex items-center gap-2"><MapPin size={14}/> {selectedFinca?.ubicacion || "Sin ubicación"}</span>}
          </p>
        </div>

        <div className="flex gap-3 w-full md:w-auto">
           {view === 'DETALLE' && (
              <div className="relative flex-1 md:w-64">
                 <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-700" size={18}/>
                 <input 
                   type="text" placeholder="Buscar lote..." 
                   className="w-full pl-10 pr-4 py-2.5 rounded-xl border-none outline-none bg-white/90 text-emerald-900 placeholder-emerald-700/50 focus:bg-white focus:ring-2 focus:ring-emerald-300 transition-all text-sm font-medium shadow-inner"
                   value={filtroLote} onChange={e => setFiltroLote(e.target.value)}
                 />
              </div>
           )}
           
           {puedeEditar && (
               <button 
                 onClick={() => {
                     setErrorCrearLote(null);
                     setNewLoteData({ codigo: "", cultivoid: "", metrosLineales: "", manzanas: 0, hectareas: 0, estado: "ABIERTO" });
                     view === 'DASHBOARD' ? setShowCrearFinca(true) : setShowCrearLote(true);
                 }} 
                 className="bg-white text-emerald-700 px-5 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-emerald-50 transition shadow-lg active:scale-95"
               >
                  <Plus size={18}/> 
                  <span className="hidden sm:inline">{view === 'DASHBOARD' ? "Nueva Finca" : "Nuevo Lote"}</span>
               </button>
           )}
        </div>
      </div>

      {view === "DETALLE" && errorOperacion && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {errorOperacion}
        </div>
      )}

      {/* DASHBOARD */}
      {view === 'DASHBOARD' ? (
        loadingFincas ? (
           <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-emerald-600" size={48}/></div>
        ) : (
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {fincas.map(finca => (
                 <div 
                    key={finca.id} 
                    onClick={() => handleSelectFinca(finca)}
                    className="bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group overflow-hidden relative"
                 >
                    <div className="h-2 w-full bg-gradient-to-r from-emerald-400 to-cyan-400"></div>
                    <div className="p-6">
                        <div className="flex justify-between items-start mb-4">
                            <div className="bg-emerald-50 text-emerald-600 p-3 rounded-xl group-hover:bg-emerald-100 transition-colors">
                                <Sprout size={28}/>
                            </div>
                            <span className="text-xs font-bold bg-slate-100 text-slate-500 px-3 py-1 rounded-full border border-slate-200">
                                {finca.stats.totalLotes} Lotes
                            </span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-800 mb-1 group-hover:text-emerald-700 transition-colors">{finca.nombre}</h3>
                        <p className="text-sm text-slate-400 mb-6 flex items-center gap-1">
                            <MapPin size={12}/> {finca.ubicacion || "Ubicación no registrada"}
                        </p>
                        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-50">
                            <div>
                                <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-0.5">En Producción</p>
                                <p className="text-2xl font-extrabold text-emerald-600">{finca.stats.activos}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mb-0.5">Metros Totales</p>
                                <p className="text-lg font-bold text-slate-700">{Number(finca.stats.metrosActivos).toLocaleString()} ml</p>
                                <p className="text-[10px] text-slate-400 font-medium">{finca.stats.areaActiva} Mz</p>
                            </div>
                        </div>
                    </div>
                 </div>
              ))}
           </div>
        )
      ) : (
        // TABLA EXCEL (LOTES)
        loadingLotes ? (
           <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-emerald-600" size={48}/></div>
        ) : (
           <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden animate-in fade-in">
              <div className="overflow-x-auto">
                 <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-xs border-b border-slate-200">
                       <tr>
                          <th className="px-4 py-3 min-w-[170px]">Terreno físico</th>
                          <th className="px-4 py-3 min-w-[240px]">Ciclo de cultivo</th>
                          <th className="px-4 py-3 min-w-[120px]">Código</th>
                          <th className="px-4 py-3 min-w-[150px]">Cultivo</th>
                          {/* Columna Principal Editable */}
                          <th className="px-4 py-3 w-32 bg-emerald-50/50 text-emerald-700 border-x border-emerald-100 text-center">Metros (ML)</th>
                          {/* Columnas Calculadas */}
                          <th className="px-4 py-3 w-28 text-center text-slate-400">Manzanas</th>
                          <th className="px-4 py-3 w-28 text-center text-slate-400">Hectáreas</th>
                          
                          <th className="px-4 py-3 min-w-[140px]">Siembra</th>
                          <th className="px-4 py-3 min-w-[140px]">Cierre</th>
                          <th className="px-4 py-3 min-w-[200px]">Descripción</th>
                       </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                       {filteredLotes.map(lote => {
                          const ciclos = ciclosPorLote[lote.id] ?? [];
                          const cicloActivo = ciclos.find((ciclo) => (ciclo.cicloEstado ?? ciclo.estado) === "ABIERTO");
                          return (
                          <Fragment key={lote.id}>
                          <tr className="hover:bg-slate-50/80 transition-colors group">
                             <td className="px-4 py-3">
                                <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${lote.activo === false ? "bg-slate-100 text-slate-600" : "bg-emerald-100 text-emerald-700"}`}>
                                  {lote.activo === false ? "INACTIVO" : "ACTIVO"}
                                </span>
                                {esAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => void alternarActivo(lote)}
                                    className="ml-2 inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 hover:text-emerald-700"
                                  >
                                    <Power size={12} /> {lote.activo === false ? "Reactivar" : "Desactivar"}
                                  </button>
                                )}
                             </td>
                             <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${cicloActivo ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
                                    {cicloActivo ? `ABIERTO · ${cicloActivo.cicloCodigo ?? cicloActivo.codigo}` : "Sin ciclo activo"}
                                  </span>
                                  {puedeGestionarCiclos && cicloActivo && (
                                    <button type="button" onClick={() => abrirModalCiclo(lote, "CERRAR")} className="text-[10px] font-bold text-rose-600 hover:underline">
                                      Cerrar ciclo
                                    </button>
                                  )}
                                  {puedeGestionarCiclos && !cicloActivo && lote.activo !== false && (
                                    <button type="button" onClick={() => abrirModalCiclo(lote, "ABRIR")} className="text-[10px] font-bold text-emerald-700 hover:underline">
                                      Abrir ciclo
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setLoteExpandidoId((actual) => actual === lote.id ? null : lote.id)}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 hover:text-slate-800"
                                  >
                                    <Layers size={12} /> {loteExpandidoId === lote.id ? "Ocultar ciclos" : `Ciclos (${ciclos.length})`}
                                  </button>
                                </div>
                             </td>
                             <td className="px-4 py-3 font-bold text-slate-700">{lote.codigo}</td>
                             <td className="px-4 py-3 text-slate-600">
                                 <div className="flex items-center gap-1.5">
                                     <Sprout size={14} className="text-emerald-500"/>
                                     <span className="font-medium">{lote.cultivo.nombre}</span>
                                 </div>
                                 {lote.cultivo.variedad && (
                                     <span className="text-[10px] text-slate-400 block ml-5">{lote.cultivo.variedad}</span>
                                 )}
                             </td>
                             
                             {/* INPUT EDITABLE (ML) */}
                             <td className="px-4 py-3 bg-emerald-50/30 border-x border-emerald-50/50">
                                <input 
                                   disabled={!puedeEditar}
                                   type="number" className="w-full bg-transparent border-b border-transparent hover:border-emerald-300 focus:border-emerald-500 outline-none transition-colors text-right font-bold text-emerald-700"
                                   value={lote.areametroslineales || ""}
                                   onChange={(e) => handleUpdateLote(lote.id, 'areametroslineales', e.target.value)}
                                   placeholder="0"
                                />
                             </td>

                             {/* CELDAS CALCULADAS AUTOMÁTICAS */}
                             <td className="px-4 py-3 text-right text-slate-500 font-mono text-xs">
                                {Number(lote.areamanzanas || 0).toFixed(2)}
                             </td>
                             <td className="px-4 py-3 text-right text-slate-500 font-mono text-xs">
                                {Number(lote.areahectareas || 0).toFixed(2)}
                             </td>

                             <td className="px-4 py-3">
                                <input 
                                   disabled={!puedeEditar}
                                   type="date" className="w-full bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-500 outline-none transition-colors text-xs text-slate-500"
                                   value={aFechaInputGT(lote.fechasiembra)}
                                   onChange={(e) => handleUpdateLote(lote.id, 'fechasiembra', e.target.value)}
                                />
                             </td>
                             <td className="px-4 py-3">
                                <input 
                                   type="date" className="w-full bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-500 outline-none transition-colors text-xs text-slate-500"
                                   value={aFechaInputGT(lote.fechacierre)}
                                   onChange={(e) => handleUpdateLote(lote.id, 'fechacierre', e.target.value)}
                                   disabled={!puedeEditar || lote.estado === 'ABIERTO'} 
                                />
                             </td>
                             <td className="px-4 py-3">
                                <input 
                                   disabled={!puedeEditar}
                                   type="text" className="w-full bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-500 outline-none transition-colors truncate text-xs text-slate-600"
                                   value={lote.descripcion || ""}
                                   onChange={(e) => handleUpdateLote(lote.id, 'descripcion', e.target.value)}
                                   placeholder="..."
                                />
                             </td>
                          </tr>
                          {loteExpandidoId === lote.id && (
                            <tr>
                              <td colSpan={10} className="bg-slate-50 px-6 py-4">
                                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Historial de ciclos</h4>
                                {ciclos.length === 0 ? (
                                  <p className="text-xs text-slate-500">Este lote todavía no tiene ciclos registrados.</p>
                                ) : (
                                  <div className="flex flex-wrap gap-2">
                                    {ciclos.map((ciclo) => {
                                      const abierto = (ciclo.cicloEstado ?? ciclo.estado) === "ABIERTO";
                                      return (
                                        <div key={ciclo.cicloLoteId ?? ciclo.id} className={`rounded-lg border px-3 py-2 text-xs ${abierto ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-white"}`}>
                                          <p className={`font-bold ${abierto ? "text-emerald-800" : "text-slate-700"}`}>
                                            {ciclo.cicloCodigo ?? ciclo.codigo} · {abierto ? "ABIERTO" : "CERRADO"}
                                          </p>
                                          <p className="mt-1 text-[10px] text-slate-500">
                                            {ciclo.cultivo?.nombre ?? "Cultivo"} · Siembra: {ciclo.fechasiembra ? aFechaInputGT(ciclo.fechasiembra) : "—"} · Cierre: {ciclo.fechacierre ? aFechaInputGT(ciclo.fechacierre) : "—"}
                                          </p>
                                          {puedeGestionarCiclos && (
                                            <button type="button" onClick={() => abrirEdicionProyeccion(lote, ciclo)} className="mt-1 font-bold text-emerald-700 hover:underline">
                                              Editar proyección
                                            </button>
                                          )}
                                          {puedeVerAnalisisCosechas && (
                                            <Link
                                              to={`/cosechas/ciclos/${ciclo.cicloLoteId ?? ciclo.id}`}
                                              className="ml-3 mt-1 inline-block font-bold text-sky-700 hover:underline"
                                            >
                                              Ver análisis
                                            </Link>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                          </Fragment>
                          );
                       })}
                    </tbody>
                 </table>
              </div>
           </div>
        )
      )}

      {cicloModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-800">
                  {cicloModal.accion === "ABRIR" ? "Abrir nuevo ciclo" : cicloModal.accion === "EDITAR" ? "Editar proyección del ciclo" : "Cerrar ciclo"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">Lote físico {cicloModal.lote.codigo}</p>
              </div>
              <button type="button" onClick={() => setCicloModal(null)} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Cerrar modal">
                <X size={18} />
              </button>
            </div>
            {errorOperacion && (
              <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {errorOperacion}
              </div>
            )}
            {cicloModal.accion !== "CERRAR" ? (
              <div className="space-y-4">
                {cicloModal.accion === "ABRIR" && <>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                  Cultivo *
                  <select
                    value={cicloForm.cultivoId}
                    onChange={(event) => setCicloForm((form) => ({ ...form, cultivoId: event.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal text-slate-800"
                  >
                    <option value="">Selecciona un cultivo</option>
                    {cultivos.map((cultivo) => (
                      <option key={cultivo.id} value={cultivo.id}>
                        {cultivo.nombre}{cultivo.variedad ? ` · ${cultivo.variedad}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                  Código del ciclo *
                  <input
                    value={cicloForm.codigo}
                    onChange={(event) => setCicloForm((form) => ({ ...form, codigo: event.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800"
                    placeholder="Ej. 2026-01"
                  />
                </label>
                </>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Metros lineales
                    <input
                      type="number"
                      min="0"
                      value={cicloForm.metrosLineales}
                      onChange={(event) => setCicloForm((form) => ({ ...form, metrosLineales: event.target.value }))}
                      className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800"
                    />
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Área (Mz)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={cicloForm.areaManzanas}
                      onChange={(event) => setCicloForm((form) => ({ ...form, areaManzanas: event.target.value }))}
                      className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800"
                    />
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Área (Ha)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={cicloForm.areaHectareas}
                      onChange={(event) => setCicloForm((form) => ({ ...form, areaHectareas: event.target.value }))}
                      className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800"
                    />
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    <span className="inline-flex items-center gap-1"><Calendar size={12} /> Fecha de siembra</span>
                    <input
                      type="date"
                      value={cicloForm.fechaSiembra}
                      onChange={(event) => setCicloForm((form) => ({ ...form, fechaSiembra: event.target.value }))}
                      className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800"
                    />
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Días de atraso
                    <input type="number" step="1" value={cicloForm.diasAtraso} onChange={(event) => setCicloForm((form) => ({ ...form, diasAtraso: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800" />
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                    Lbs/Mz estimados
                    <input type="number" min="0" step="0.01" value={cicloForm.lbsMzEstimado} onChange={(event) => setCicloForm((form) => ({ ...form, lbsMzEstimado: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800" />
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 sm:col-span-2">
                    Fecha estimada de cosecha
                    <input type="date" value={cicloForm.fechaEstimadaCosecha} onChange={(event) => setCicloForm((form) => ({ ...form, fechaEstimadaCosecha: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800" />
                    {cicloModal.accion === "ABRIR" && <span className="mt-1 block text-[11px] font-normal normal-case text-slate-500">Si se deja vacía y el cultivo tiene días configurados, se calcula automáticamente.</span>}
                  </label>
                </div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                  Observaciones
                  <textarea
                    value={cicloForm.observaciones}
                    onChange={(event) => setCicloForm((form) => ({ ...form, observaciones: event.target.value }))}
                    rows={3}
                    className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800"
                  />
                </label>
              </div>
            ) : (
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-500">
                Fecha de cierre (opcional)
                <input
                  type="date"
                  value={cicloForm.fechaCierre}
                  onChange={(event) => setCicloForm((form) => ({ ...form, fechaCierre: event.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal text-slate-800"
                />
              </label>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setCicloModal(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-600">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void guardarCiclo()}
                disabled={guardandoCiclo || (cicloModal.accion === "ABRIR" && (!cicloForm.cultivoId || !cicloForm.codigo.trim()))}
                className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                {guardandoCiclo ? "Guardando..." : cicloModal.accion === "ABRIR" ? "Abrir ciclo" : cicloModal.accion === "EDITAR" ? "Guardar proyección" : "Cerrar ciclo"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR FINCA */}
      {showCrearFinca && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
           <div className="bg-white p-6 rounded-2xl shadow-2xl w-full max-w-sm animate-in zoom-in-95">
              <div className="flex items-center gap-3 mb-4 text-emerald-800">
                  <div className="bg-emerald-100 p-2 rounded-lg"><MapPin size={20}/></div>
                  <h3 className="font-bold text-lg">Nueva Finca</h3>
              </div>
              <div className="space-y-4">
                  <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Nombre</label>
                      <input 
                        autoFocus type="text" placeholder="Ej: Santa Barbara" 
                        className="w-full border rounded-xl p-3 mt-1 outline-none focus:ring-2 focus:ring-emerald-500"
                        value={newFincaData.nombre} onChange={e => setNewFincaData({...newFincaData, nombre: e.target.value})}
                      />
                  </div>
                  <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Ubicación</label>
                      <input 
                        type="text" placeholder="Ej: Km 50, Chimaltenango" 
                        className="w-full border rounded-xl p-3 mt-1 outline-none focus:ring-2 focus:ring-emerald-500"
                        value={newFincaData.ubicacion} onChange={e => setNewFincaData({...newFincaData, ubicacion: e.target.value})}
                      />
                  </div>
              </div>
              <div className="flex gap-3 mt-6">
                 <button onClick={() => setShowCrearFinca(false)} className="flex-1 py-2.5 border rounded-xl font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
                 <button onClick={handleCrearFinca} disabled={!newFincaData.nombre.trim()} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 shadow-md disabled:opacity-50">Guardar</button>
              </div>
           </div>
        </div>
      )}

      {/* MODAL CREAR LOTE */}
      {showCrearLote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
           <div className="bg-white p-6 rounded-2xl shadow-2xl w-full max-w-sm animate-in zoom-in-95 relative">
              <div className="flex justify-between items-center mb-4">
                  <div className="flex items-center gap-3 text-emerald-800">
                      <div className="bg-emerald-100 p-2 rounded-lg"><Sprout size={20}/></div>
                      <div>
                          <h3 className="font-bold text-lg">Nuevo Lote</h3>
                          <p className="text-xs text-slate-500">{selectedFinca?.nombre}</p>
                      </div>
                  </div>
                  <button onClick={() => setShowCrearLote(false)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
              </div>
              
              {/* NOTIFICACIÓN DE ERROR PERSONALIZADA */}
              {errorCrearLote && (
                  <div className="mb-4 bg-rose-50 border border-rose-100 text-rose-600 text-xs p-3 rounded-xl flex items-start gap-2 animate-in slide-in-from-top-2">
                      <AlertOctagon size={16} className="shrink-0 mt-0.5"/>
                      <p className="font-medium">{errorCrearLote}</p>
                  </div>
              )}

              <div className="space-y-4">
                  <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Código Lote *</label>
                      <input autoFocus type="text" placeholder="Ej: LOTE-01" className="w-full border rounded-xl p-2.5 mt-1 outline-none focus:ring-2 focus:ring-emerald-500" value={newLoteData.codigo} onChange={e => setNewLoteData({...newLoteData, codigo: e.target.value})} />
                  </div>
                  <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Cultivo *</label>
                      <select className="w-full border rounded-xl p-2.5 mt-1 outline-none focus:ring-2 focus:ring-emerald-500 bg-white" value={newLoteData.cultivoid} onChange={e => setNewLoteData({...newLoteData, cultivoid: e.target.value})}>
                          <option value="">Selecciona...</option>
                          {cultivos.map(c => (
                              <option key={c.id} value={c.id}>
                                  {c.nombre} {c.variedad ? `- ${c.variedad}` : ''}
                              </option>
                          ))}
                      </select>
                  </div>
                  
                  <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100 space-y-3">
                      <div>
                          <label className="text-xs font-bold text-emerald-700 uppercase flex items-center gap-1"><Ruler size={12}/> Metros Lineales (Input)</label>
                          <input 
                            type="number" placeholder="0" 
                            className="w-full border border-emerald-200 rounded-xl p-2.5 mt-1 outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-emerald-800 text-lg" 
                            value={newLoteData.metrosLineales} 
                            onChange={e => handleMetrosChange(e.target.value)} 
                          />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase">Manzanas</label>
                              <div className="text-sm font-bold text-slate-700 border-b border-slate-200 py-1">
                                  {newLoteData.manzanas.toFixed(2)}
                              </div>
                          </div>
                          <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase">Hectáreas</label>
                              <div className="text-sm font-bold text-slate-700 border-b border-slate-200 py-1">
                                  {newLoteData.hectareas.toFixed(2)}
                              </div>
                          </div>
                      </div>
                      <p className="text-[10px] text-emerald-600 text-center italic mt-1">1 Mz = 7,000 ML | 1 Ha = 10,000 ML</p>
                  </div>
              </div>

              <div className="flex gap-3 mt-6">
                 <button onClick={() => setShowCrearLote(false)} className="flex-1 py-2.5 border rounded-xl font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
                 <button onClick={handleCrearLote} disabled={!newLoteData.codigo || !newLoteData.cultivoid} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 shadow-md disabled:opacity-50">Crear Lote</button>
              </div>
           </div>
        </div>
      )}

    </div>
  );
}