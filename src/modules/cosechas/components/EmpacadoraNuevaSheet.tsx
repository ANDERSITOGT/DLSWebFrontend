import { Factory } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { EmpacadoraForm } from "./EmpacadoraForm";

type EmpacadoraNuevaSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Recibe el nombre ya normalizado. Debe rechazar la promesa si falla. */
  onCreate: (nombre: string) => Promise<void>;
};

/**
 * Panel lateral derecho (Sheet) para registrar una planta empacadora, con el
 * mismo patrón que `ProveedorSheet`: cabecera con icono + título, cuerpo
 * scrolleable con el formulario y cierre al completar o cancelar.
 */
export function EmpacadoraNuevaSheet({ open, onOpenChange, onCreate }: EmpacadoraNuevaSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="p-0">
        <SheetHeader className="px-6 py-5">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
              <Factory size={16} />
            </span>
            <SheetTitle>Nueva planta empacadora</SheetTitle>
          </div>
          <SheetDescription>
            Registra la planta tal como debe aparecer en las boletas de recepción.
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-5">
          <EmpacadoraForm
            key={open ? "open" : "closed"}
            onSubmit={onCreate}
            onCancel={() => onOpenChange(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
