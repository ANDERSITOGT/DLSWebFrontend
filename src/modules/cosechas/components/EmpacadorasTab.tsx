import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Factory,
  Loader2,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cosechasService, type EmpacadoraAdmin } from "@/services/cosechasService";
import { mensajeDeApiError } from "@/services/apiErrorMessage";

const totalBoletasLabel = (value: number) =>
  `${value.toLocaleString("es-GT")} ${value === 1 ? "boleta" : "boletas"}`;

export function EmpacadorasTab() {
  const [empacadoras, setEmpacadoras] = useState<EmpacadoraAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nombreNueva, setNombreNueva] = useState("");
  const [creando, setCreando] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [nombreEdicion, setNombreEdicion] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEmpacadoras(await cosechasService.getEmpacadorasAdmin());
    } catch (loadError) {
      setError(mensajeDeApiError(loadError, null, "No se pudieron cargar las empacadoras."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const crear = async (event: React.FormEvent) => {
    event.preventDefault();
    const nombre = nombreNueva.trim();
    if (!nombre) {
      setError("Escribe el nombre de la nueva empacadora.");
      return;
    }
    setCreando(true);
    setError(null);
    try {
      const creada = await cosechasService.crearEmpacadora(nombre);
      setNombreNueva("");
      setEmpacadoras((actuales) =>
        [...actuales, creada].sort((a, b) => a.nombre.localeCompare(b.nombre)),
      );
    } catch (createError) {
      setError(mensajeDeApiError(createError, null, "No se pudo crear la empacadora."));
    } finally {
      setCreando(false);
    }
  };

  const iniciarEdicion = (item: EmpacadoraAdmin) => {
    setError(null);
    setEditandoId(item.id);
    setNombreEdicion(item.nombre);
  };

  const cancelarEdicion = () => {
    setEditandoId(null);
    setNombreEdicion("");
  };

  const guardarEdicion = async (item: EmpacadoraAdmin) => {
    const nombre = nombreEdicion.trim();
    if (!nombre) {
      setError("El nombre no puede quedar vacío.");
      return;
    }
    if (nombre === item.nombre) {
      cancelarEdicion();
      return;
    }
    setBusyId(item.id);
    setError(null);
    try {
      const actualizada = await cosechasService.actualizarEmpacadora(item.id, { nombre });
      setEmpacadoras((actuales) =>
        actuales
          .map((fila) => (fila.id === item.id ? { ...fila, ...actualizada } : fila))
          .sort((a, b) => a.nombre.localeCompare(b.nombre)),
      );
      cancelarEdicion();
    } catch (updateError) {
      setError(mensajeDeApiError(updateError, null, "No se pudo renombrar la empacadora."));
    } finally {
      setBusyId(null);
    }
  };

  const alternarEstado = async (item: EmpacadoraAdmin) => {
    setBusyId(item.id);
    setError(null);
    try {
      const actualizada = await cosechasService.actualizarEmpacadora(item.id, {
        activo: !item.activo,
      });
      setEmpacadoras((actuales) =>
        actuales.map((fila) => (fila.id === item.id ? { ...fila, ...actualizada } : fila)),
      );
    } catch (toggleError) {
      setError(
        mensajeDeApiError(
          toggleError,
          null,
          item.activo
            ? "No se pudo desactivar la empacadora."
            : "No se pudo reactivar la empacadora.",
        ),
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800">
            <Factory size={20} className="text-emerald-600" /> Empacadoras
          </h2>
          <p className="text-sm text-slate-500">
            Crea, renombra y activa o desactiva las empacadoras disponibles en las boletas.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void cargar()}
          className="self-start text-slate-600"
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          Actualizar
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      )}

      <form
        onSubmit={crear}
        className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[1fr_auto]"
      >
        <div className="space-y-1.5">
          <Label htmlFor="empacadora-nueva" className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Nueva empacadora
          </Label>
          <Input
            id="empacadora-nueva"
            className="h-10 border-slate-300 bg-white"
            placeholder="Nombre de la empacadora"
            value={nombreNueva}
            disabled={creando}
            onChange={(event) => setNombreNueva(event.target.value)}
          />
        </div>
        <Button
          type="submit"
          disabled={creando}
          className="h-10 self-end bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
        >
          {creando ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
          Agregar
        </Button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h4 className="text-sm font-semibold text-slate-800">
            Empacadoras registradas
            {empacadoras.length > 0 && (
              <span className="ml-2 text-xs font-normal text-slate-500">{empacadoras.length}</span>
            )}
          </h4>
        </div>

        {loading && !empacadoras.length && (
          <div className="flex justify-center p-10">
            <Loader2 className="animate-spin text-emerald-600" />
          </div>
        )}

        {!loading && !empacadoras.length && (
          <p className="p-10 text-center text-sm text-slate-500">Aún no hay empacadoras registradas.</p>
        )}

        {!!empacadoras.length && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Nombre</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Boletas</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {empacadoras.map((item) => {
                  const enEdicion = editandoId === item.id;
                  const ocupado = busyId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        {enEdicion ? (
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <Label htmlFor={`empacadora-edicion-${item.id}`} className="sr-only">
                              Nombre de la empacadora
                            </Label>
                            <Input
                              id={`empacadora-edicion-${item.id}`}
                              autoFocus
                              className="h-9 border-slate-300 bg-white"
                              value={nombreEdicion}
                              disabled={ocupado}
                              onChange={(event) => setNombreEdicion(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  void guardarEdicion(item);
                                }
                                if (event.key === "Escape") cancelarEdicion();
                              }}
                            />
                            <div className="flex shrink-0 gap-2">
                              <Button
                                type="button"
                                size="sm"
                                disabled={ocupado}
                                onClick={() => void guardarEdicion(item)}
                                className="bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
                              >
                                {ocupado ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                                Guardar
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={ocupado}
                                onClick={cancelarEdicion}
                              >
                                <X size={14} />
                                Cancelar
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <span className="font-semibold text-slate-800">{item.nombre}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={item.activo ? "success" : "outline"}>
                          {item.activo ? "Activa" : "Inactiva"}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                        {typeof item.totalBoletas === "number" ? totalBoletasLabel(item.totalBoletas) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={ocupado || enEdicion}
                            onClick={() => iniciarEdicion(item)}
                            className="text-slate-600"
                          >
                            <Pencil size={14} />
                            <span className="sr-only sm:not-sr-only">Renombrar</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={ocupado || enEdicion}
                            onClick={() => void alternarEstado(item)}
                            className={
                              item.activo
                                ? "text-rose-700 hover:text-rose-800"
                                : "text-emerald-700 hover:text-emerald-800"
                            }
                          >
                            {ocupado ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : item.activo ? (
                              <PowerOff size={14} />
                            ) : (
                              <Power size={14} />
                            )}
                            {item.activo ? "Desactivar" : "Reactivar"}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
