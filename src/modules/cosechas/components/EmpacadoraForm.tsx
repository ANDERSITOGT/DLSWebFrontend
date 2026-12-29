import { useState, type FormEvent } from "react";
import { AlertCircle, Loader2, Save, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type EmpacadoraFormProps = {
  /** Nombre ya normalizado (o "" si el campo está vacío). */
  onSubmit: (nombre: string) => Promise<void>;
  onCancel: () => void;
  /** Permite ocultar el botón Cancelar (p. ej. cuando es la única acción). */
  showCancel?: boolean;
};

/**
 * Vista previa del nombre tal como lo guarda el backend: sin espacios
 * sobrantes (se colapsan los internos) y en mayúsculas.
 */
export const normalizarNombreEmpacadora = (value: string) =>
  value.trim().replace(/\s+/g, " ").toUpperCase();

/**
 * Formulario de alta de planta empacadora. El nombre es crítico: se muestra la
 * vista previa normalizada, se avisa que no podrá editarse y se exige una
 * casilla de confirmación antes de habilitar "Crear planta".
 */
export function EmpacadoraForm({ onSubmit, onCancel, showCancel = true }: EmpacadoraFormProps) {
  const [nombre, setNombre] = useState("");
  const [confirmado, setConfirmado] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nombreNormalizado = normalizarNombreEmpacadora(nombre);
  const nombreInvalido = !nombreNormalizado;
  const puedeEnviar = !nombreInvalido && confirmado && !submitting;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!puedeEnviar) return;

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(nombreNormalizado);
    } catch (submitError) {
      setError(
        submitError instanceof Error && submitError.message
          ? submitError.message
          : "No se pudo crear la empacadora.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="empacadora-nombre" className="text-slate-700">
          Nombre de la planta / empacadora <span className="text-rose-500">*</span>
        </Label>
        <Input
          id="empacadora-nombre"
          value={nombre}
          onChange={(event) => setNombre(event.target.value)}
          disabled={submitting}
          autoFocus
          autoComplete="off"
          placeholder="Ej: PLANTA CENTRAL"
          aria-invalid={nombreInvalido}
          className="h-9 border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus-visible:border-emerald-500 focus-visible:ring-emerald-500/20"
        />
        <p className="text-xs text-slate-500">
          Se guardará como:{" "}
          <span className="font-semibold text-slate-700">{nombreNormalizado || "—"}</span>
        </p>
      </div>

      <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-600" />
        <span>
          <strong className="font-bold">
            El nombre es crítico y no podrá editarse después de crearlo.
          </strong>{" "}
          Verifica la escritura antes de confirmar: las boletas quedarán ligadas a este nombre.
        </span>
      </p>

      <label className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          className="mt-0.5 size-4 cursor-pointer rounded border-slate-300 accent-emerald-600"
          checked={confirmado}
          disabled={submitting || nombreInvalido}
          onChange={(event) => setConfirmado(event.target.checked)}
        />
        <span>Confirmo que el nombre es correcto y no podrá modificarse</span>
      </label>

      <div className="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {showCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={submitting}
            className="border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </Button>
        )}
        <Button
          type="submit"
          disabled={!puedeEnviar}
          className="gap-1.5 bg-emerald-600 font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
        >
          {submitting ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          Crear planta
        </Button>
      </div>
    </form>
  );
}
