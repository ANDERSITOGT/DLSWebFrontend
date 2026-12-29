import { useState, type ReactNode } from "react";
import { AlertTriangle, Power } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog";

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Puede ser async: el modal espera a que termine antes de cerrarse. */
  onConfirm: () => void | Promise<void>;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  /** Contenido extra (p. ej. un input de confirmación) entre el mensaje y los botones. */
  children?: ReactNode;
  /** Deshabilita el botón de confirmación (p. ej. mientras falta validar un input). */
  confirmDisabled?: boolean;
  /** Bloquea botones y cierre (Escape/backdrop) mientras la mutación está en curso. */
  isLoading?: boolean;
  /** Tono del icono y del botón de confirmación. "success" usa el icono de energía. */
  tone?: "default" | "destructive" | "success";
  /** Sobrescribe el icono mostrado en la cabecera. */
  icon?: ReactNode;
}

export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  isDestructive = false,
  children,
  confirmDisabled = false,
  isLoading = false,
  tone,
  icon,
}: ConfirmModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const busy = submitting || isLoading;

  // Retrocompatibilidad: si no se pasa `tone`, se deriva de `isDestructive`.
  const effectiveTone = tone ?? (isDestructive ? "destructive" : "default");
  const toneIconClass =
    effectiveTone === "destructive"
      ? "bg-rose-100 text-rose-600"
      : effectiveTone === "success"
        ? "bg-emerald-100 text-emerald-600"
        : "bg-amber-100 text-amber-600";
  const toneConfirmClass =
    effectiveTone === "destructive"
      ? "bg-rose-600 shadow-rose-200 hover:bg-rose-700"
      : "bg-emerald-600 shadow-emerald-200 hover:bg-emerald-700";

  // Icono por defecto idéntico al original (AlertTriangle); "success" usa Power.
  const renderedIcon =
    icon ?? (effectiveTone === "success" ? <Power size={28} /> : <AlertTriangle size={28} />);
  const handleConfirm = async () => {
    if (busy || confirmDisabled) return;
    setSubmitting(true);
    try {
      // Espera la promesa del consumidor: si falla, el modal permanece abierto
      // (el caller muestra el error) en lugar de cerrarse a medias.
      await onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="bg-white sm:max-w-sm">
        <DialogHeader className="items-center text-center">
          <div className={`flex h-14 w-14 items-center justify-center rounded-full ${toneIconClass}`}>
            {renderedIcon}
          </div>
          <DialogTitle className="text-xl font-bold text-slate-800">
            {title}
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-slate-500">
            {message}
          </DialogDescription>
        </DialogHeader>

        {children && <div className="space-y-3">{children}</div>}

        <div className="flex gap-3">
          <button
            onClick={onClose}
            disabled={busy}
            className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 active:scale-95 disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            onClick={handleConfirm}
            disabled={busy || confirmDisabled}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white shadow-lg transition active:scale-95 disabled:opacity-70 ${toneConfirmClass}`}
          >
            {busy && <span className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {confirmText}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}