import { apiFetch } from "./api";
import { ApiError } from "./apiError";
import type { Modulo } from "@/context/ModuleContext";

export type Formato = "numero" | "moneda" | "libras" | "metros";

export type Kpi = {
  id: string;
  label: string;
  value: number;
  formato: Formato;
  descripcion: string;
  variacionPct: number | null;
  tendencia: number[];
  icono?: "movimientos" | "stock" | "solicitudes" | "inventario" | "cosecha" | "despacho" | "lote";
};

export type Grafica = {
  id: string;
  titulo: string;
  tipo: "barras" | "lineas";
  series: { key: string; label: string }[];
  datos: ({ etiqueta: string } & Record<string, number | string>)[];
};

export type ResumenItem = {
  id: string;
  label: string;
  value: number;
  total: number | null;
  formato: Formato;
};

export type Alerta = {
  id: string;
  nivel: "info" | "warning" | "danger";
  titulo: string;
  descripcion: string;
  cantidad: number;
  ruta: string;
};

export type DashboardResponse = {
  modulo: Modulo;
  generadoEn: string;
  kpis: Kpi[];
  graficas: Grafica[];
  resumenDia: ResumenItem[];
  alertas: Alerta[];
};

export async function fetchDashboard(modulo: Modulo, dias = 7): Promise<DashboardResponse> {
  // apiFetch ya lanza ApiError tipado (FORBIDDEN_MODULE / UNAUTHORIZED / ACCOUNT_DISABLED / HTTP_ERROR).
  const res = await apiFetch(`/api/dashboard?modulo=${modulo}&dias=${dias}`);

  // Defensa extra: si por alguna razón llega un status no-ok sin throw.
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(
      body?.message || `Error HTTP ${res.status}`,
      res.status,
      res.status === 403 ? "FORBIDDEN_MODULE" : "HTTP_ERROR",
    );
  }

  const data = await res.json() as DashboardResponse;
  return {
    ...data,
    alertas: data.alertas.map((alerta) => alerta.id === "boletas-pendientes"
      ? { ...alerta, ruta: "/cosechas/boletas?soloPendientes=true" }
      : alerta),
  };
}
