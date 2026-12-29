import { BoletasCosechaTab } from "./components/BoletasCosechaTab";

export function BoletasCosechaPage() {
  return (
    <div className="animate-in space-y-4 pb-[calc(7rem+env(safe-area-inset-bottom))] fade-in duration-500 md:pb-0">
      <BoletasCosechaTab />
    </div>
  );
}
