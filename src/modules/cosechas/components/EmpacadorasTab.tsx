import { useCallback, useEffect, useState } from "react";
import { Factory, Loader2, Power, PowerOff, RefreshCw, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cosechasService, type EmpacadoraAdmin } from "@/services/cosechasService";
import { mensajeDeApiError } from "@/services/apiErrorMessage";

const totalBoletasLabel = (value: number) =>
  `${value.toLocaleString("es-GT")} ${value === 1 ? "boleta" : "boletas"}`;

/**
 * Vista previa del nombre tal como lo guarda el backend: sin espacios
 * sobrantes (se colapsan los internos) y en mayusculas.
 */
const normalizarNombre = (value: string) => value.trim().replace(/\s+/g, " ").toUpperCase();

export function EmpacadorasTab() {
  const [empacadoras, setEmpacadoras] = useState<EmpacadoraAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal de alta: el nombre es critico y no se puede editar despues.
  const [modalAltaAbierto, setModalAltaAbierto] = useState(false);
  const [nombreNueva, setNombreNueva] = useState("");
  const [nombreConfirmado, setNombreConfirmado] = useState(false);
  const [creando, setCreando] = useState(false);
  const [errorAlta, setErrorAlta] = useState<string | null>(null);

  // Modal de confirmacion de Desactivar / Reactivar.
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

  const abrirModalAlta = () => {
    setNombreNueva("");
    setNombreConfirmado(false);
    setErrorAlta(null);
    setModalAltaAbierto(true);
  };

  const cerrarModalAlta = () => {
    if (creando) return;
    setModalAltaAbierto(false);
    setNombreNueva("");
    setNombreConfirmado(false);
    setErrorAlta(null);
  };

  const nombreNuevaNormalizado = normalizarNombre(nombreNueva);
  const puedeCrear = !!nombreNuevaNormalizado && nombreConfirmado && !creando;

  const crear = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!puedeCrear) return;
    setCreando(true);
    setErrorAlta(null);
    try {
      const creada = await cosechasService.crearEmpacadora(nombreNuevaNormalizado);
      setEmpacadoras((actuales) =>
        [...actuales, creada].sort((a, b) => a.nombre.localeCompare(b.nombre)),
      );
      setModalAltaAbierto(false);
      setNombreNueva("");
      setNombreConfirmado(false);
    } catch (createError) {
      setErrorAlta(mensajeDeApiError(createError, null, "No se pudo crear la empacadora."));
    } finally {
      setCreando(false);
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
  const puedeConfirmar =
    !!objetivo && !procesando && (!desactivando || confirmacionNombre === objetivo.nombre);

  const confirmarCambioDeEstado = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!objetivo || !puedeConfirmar) return;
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
    } finally {
      setProcesando(false);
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
            onClick={abrirModalAlta}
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

      {/* Modal de alta: el nombre queda bloqueado una vez creada la planta. */}
      <Dialog
        open={modalAltaAbierto}
        onOpenChange={(open) => {
          if (!open) cerrarModalAlta();
        }}
      >
        <DialogContent className="bg-white sm:max-w-md">
          <form onSubmit={crear} className="grid gap-4">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-slate-800">
                Nueva planta empacadora
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-500">
                Registra la planta tal como debe aparecer en las boletas de recepción.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <Label
                htmlFor="empacadora-nueva"
                className="text-xs font-bold uppercase tracking-wider text-slate-500"
              >
                Nombre de la planta / empacadora
              </Label>
              <Input
                id="empacadora-nueva"
                autoFocus
                className="h-10 border-slate-300 bg-white"
                placeholder="Ej. PLANTA CENTRAL"
                value={nombreNueva}
                disabled={creando}
                onChange={(event) => setNombreNueva(event.target.value)}
              />
              <p className="text-xs text-slate-500">
                Se guardará como:{" "}
                <span className="font-semibold text-slate-700">
                  {nombreNuevaNormalizado || "—"}
                </span>
              </p>
            </div>

            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
              <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <span>
                <strong className="font-bold">
                  El nombre es crítico y no podrá editarse después de crearlo.
                </strong>{" "}
                Verifica la escritura antes de confirmar: las boletas quedarán ligadas a este
                nombre.
              </span>
            </p>

            <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-0.5 size-4 cursor-pointer rounded border-slate-300 accent-emerald-600"
                checked={nombreConfirmado}
                disabled={creando || !nombreNuevaNormalizado}
                onChange={(event) => setNombreConfirmado(event.target.checked)}
              />
              <span>Confirmo que el nombre es correcto y no podrá modificarse</span>
            </label>

            {errorAlta && (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
              >
                {errorAlta}
              </p>
            )}

            <DialogFooter className="-mx-4 -mb-4 rounded-b-xl">
              <Button type="button" variant="outline" disabled={creando} onClick={cerrarModalAlta}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={!puedeCrear}
                className="bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
              >
                {creando && <Loader2 size={14} className="animate-spin" />}
                Crear planta
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal de confirmación de Desactivar / Reactivar. */}
      <Dialog
        open={!!objetivo}
        onOpenChange={(open) => {
          if (!open) cerrarConfirmacion();
        }}
      >
        <DialogContent className="bg-white sm:max-w-md">
          <form onSubmit={confirmarCambioDeEstado} className="grid gap-4">
            <DialogHeader>
              <div
                className={`flex size-11 items-center justify-center rounded-full ${
                  desactivando ? "bg-rose-100 text-rose-600" : "bg-emerald-100 text-emerald-600"
                }`}
              >
                {desactivando ? <PowerOff size={22} /> : <Power size={22} />}
              </div>
              <DialogTitle className="text-lg font-bold text-slate-800">
                {desactivando ? "Desactivar empacadora" : "Reactivar empacadora"}
              </DialogTitle>
              <DialogDescription className="text-sm leading-relaxed text-slate-500">
                {desactivando
                  ? "Dejará de aparecer como opción para nuevas boletas. Las boletas históricas conservarán su referencia y no se verán afectadas."
                  : "Volverá a estar disponible como opción para nuevas boletas."}
              </DialogDescription>
            </DialogHeader>

            {objetivo && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Empacadora
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-800">{objetivo.nombre}</p>
                <p className="mt-1 text-xs text-slate-600">
                  Boletas asociadas: {totalBoletasLabel(objetivo.totalBoletas ?? 0)}
                </p>
              </div>
            )}

            {desactivando && objetivo && (
              <div className="space-y-1.5">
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

            {errorConfirmacion && (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
              >
                {errorConfirmacion}
              </p>
            )}

            <DialogFooter className="-mx-4 -mb-4 rounded-b-xl">
              <Button
                type="button"
                variant="outline"
                disabled={procesando}
                onClick={cerrarConfirmacion}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={!puedeConfirmar}
                className={
                  desactivando
                    ? "bg-rose-600 font-semibold text-white hover:bg-rose-700"
                    : "bg-emerald-600 font-semibold text-white hover:bg-emerald-700"
                }
              >
                {procesando && <Loader2 size={14} className="animate-spin" />}
                {desactivando ? "Confirmar desactivación" : "Confirmar reactivación"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
