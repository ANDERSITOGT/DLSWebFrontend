import { useCallback, useEffect, useState } from "react";
import { Factory, Loader2, Power, PowerOff, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cosechasService, type EmpacadoraAdmin } from "@/services/cosechasService";
import { mensajeDeApiError } from "@/services/apiErrorMessage";
import { EmpacadoraNuevaSheet } from "./EmpacadoraNuevaSheet";

const totalBoletasLabel = (value: number) =>
  `${value.toLocaleString("es-GT")} ${value === 1 ? "boleta" : "boletas"}`;

export function EmpacadorasTab() {
  const [empacadoras, setEmpacadoras] = useState<EmpacadoraAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Panel lateral (Sheet) de alta.
  const [sheetAltaAbierto, setSheetAltaAbierto] = useState(false);

  // Confirmación de Desactivar / Reactivar (ConfirmModal estándar).
  const [objetivo, setObjetivo] = useState<EmpacadoraAdmin | null>(null);
  const [confirmacionNombre, setConfirmacionNombre] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [errorConfirmacion, setErrorConfirmacion] = useState<string | null>(null);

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

  useEffect(() => {
    void cargar();
  }, [cargar]);

  /**
   * Crea la planta con el nombre ya normalizado. Propaga el error al formulario
   * (que lo muestra dentro del Sheet) en lugar de cerrarlo a medias.
   */
  const crear = async (nombre: string) => {
    try {
      const creada = await cosechasService.crearEmpacadora(nombre);
      setEmpacadoras((actuales) =>
        [...actuales, creada].sort((a, b) => a.nombre.localeCompare(b.nombre)),
      );
      setSheetAltaAbierto(false);
    } catch (createError) {
      throw new Error(mensajeDeApiError(createError, null, "No se pudo crear la empacadora."));
    }
  };

  const abrirConfirmacion = (item: EmpacadoraAdmin) => {
    setObjetivo(item);
    setConfirmacionNombre("");
    setErrorConfirmacion(null);
  };

  const cerrarConfirmacion = () => {
    if (procesando) return;
    setObjetivo(null);
    setConfirmacionNombre("");
    setErrorConfirmacion(null);
  };

  const desactivando = !!objetivo && objetivo.activo;
  // Desactivar exige teclear el nombre exacto; reactivar solo confirma.
  const nombreCoincide = !!objetivo && confirmacionNombre === objetivo.nombre;
  const puedeConfirmar = !desactivando || nombreCoincide;

  /**
   * Ejecuta el PATCH de estado. Si falla, relanza para que `ConfirmModal`
   * permanezca abierto y nosotros mostremos el error.
   */
  const confirmarCambioDeEstado = async () => {
    if (!objetivo) return;
    setProcesando(true);
    setErrorConfirmacion(null);
    try {
      const actualizada = await cosechasService.actualizarEmpacadora(objetivo.id, {
        activo: !objetivo.activo,
      });
      setEmpacadoras((actuales) =>
        actuales.map((fila) => (fila.id === objetivo.id ? { ...fila, ...actualizada } : fila)),
      );
      setObjetivo(null);
      setConfirmacionNombre("");
    } catch (toggleError) {
      setErrorConfirmacion(
        mensajeDeApiError(
          toggleError,
          null,
          objetivo.activo
            ? "No se pudo desactivar la empacadora."
            : "No se pudo reactivar la empacadora.",
        ),
      );
      throw toggleError;
    } finally {
      setProcesando(false);
    }
  };

  const boletasAsociadas = objetivo ? objetivo.totalBoletas ?? 0 : 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-800">
            <Factory size={20} className="text-emerald-600" /> Empacadoras
          </h2>
          <p className="text-sm text-slate-500">
            Administra las plantas empacadoras disponibles para la recepción de boletas.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void cargar()}
            className="text-slate-600"
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Actualizar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setSheetAltaAbierto(true)}
            className="bg-emerald-600 font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            + Nueva planta
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      )}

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
                  const ocupado = procesando && objetivo?.id === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-800">{item.nombre}</span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={item.activo ? "success" : "outline"}>
                          {item.activo ? "Activa" : "Inactiva"}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">
                        {totalBoletasLabel(item.totalBoletas ?? 0)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={ocupado}
                            onClick={() => abrirConfirmacion(item)}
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

      {/* Panel lateral de alta (mismo estándar que ProveedorSheet). */}
      <EmpacadoraNuevaSheet
        open={sheetAltaAbierto}
        onOpenChange={setSheetAltaAbierto}
        onCreate={crear}
      />

      {/* Confirmación estándar (ConfirmModal) para Desactivar / Reactivar. */}
      <ConfirmModal
        isOpen={!!objetivo}
        onClose={cerrarConfirmacion}
        onConfirm={confirmarCambioDeEstado}
        title={desactivando ? "¿Desactivar empacadora?" : "¿Reactivar empacadora?"}
        message={
          desactivando
            ? "Dejará de aparecer como opción para nuevas boletas. Las boletas históricas conservarán su referencia."
            : "Volverá a estar disponible como opción para nuevas boletas."
        }
        confirmText={desactivando ? "Desactivar" : "Reactivar"}
        isDestructive={desactivando}
        tone={desactivando ? "destructive" : "success"}
        icon={desactivando ? <PowerOff size={28} /> : <Power size={28} />}
        confirmDisabled={!puedeConfirmar}
        isLoading={procesando}
      >
        {objetivo && (
          <>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Empacadora
              </p>
              <p className="mt-0.5 text-sm font-semibold text-slate-800">{objetivo.nombre}</p>
              <p className="mt-1 text-xs text-slate-600">Boletas asociadas: {boletasAsociadas}</p>
            </div>

            {desactivando && (
              <div className="space-y-1.5 text-left">
                <Label
                  htmlFor="empacadora-confirmar-nombre"
                  className="text-xs font-bold uppercase tracking-wider text-slate-500"
                >
                  Escribe exactamente el nombre de la empacadora
                </Label>
                <Input
                  id="empacadora-confirmar-nombre"
                  autoComplete="off"
                  className="h-10 border-slate-300 bg-white"
                  value={confirmacionNombre}
                  disabled={procesando}
                  onChange={(event) => setConfirmacionNombre(event.target.value)}
                />
                <p className="text-xs text-slate-500">
                  Debe coincidir con{" "}
                  <span className="font-semibold text-slate-700">{objetivo.nombre}</span>
                </p>
              </div>
            )}
          </>
        )}

        {errorConfirmacion && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-left text-sm text-rose-700">
            {errorConfirmacion}
          </p>
        )}
      </ConfirmModal>
    </section>
  );
}
