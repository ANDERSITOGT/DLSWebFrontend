import { apiFetch } from "./api";
import type { Cosecha } from "./cosechasService";

export type EstadoBoleta = "PENDIENTE" | "DESGLOSADA" | "LIQUIDADA" | "ANULADA";

export type BoletaCosecha = {
  id: string;
  empacadoraId: string;
  empacadoraid?: string;
  empacadoraNombre?: string;
  empacadora?: { id?: string; nombre: string } | null;
  numero_boleta?: string | null;
  numero_envio?: string | null;
  fecha_envio: string;
  libras: number;
  libras_rechazo?: number | null;
  libras_vendidas?: number | null;
  motivo_rechazo?: string | null;
  codigo_trazabilidad?: string | null;
  observaciones?: string | null;
  estado: EstadoBoleta;
  librasAsignadas?: number;
  librasPendientes?: number;
  totalCosechas?: number;
  cosecha?: Cosecha[];
  cosechas?: Cosecha[];
  cultivos?: BoletaCultivo[];
  cultivoNombre?: string | null;
  variedadNombre?: string | null;
};

export type BoletaCultivo = {
  id: string;
  nombre: string;
  variedad: string | null;
};

export type BoletaCosechaFila = BoletaCosecha & {
  librasFiltradas: number | null;
};

export type BoletaCosechaPayload = {
  empacadoraId: string;
  numeroBoleta?: string;
  numeroEnvio?: string;
  fechaEnvio: string;
  libras: number;
  librasRechazo?: number;
  librasVendidas?: number;
  motivoRechazo?: string;
  observaciones?: string;
  codigoTrazabilidad?: string;
};

export type DesgloseCosechaPayload = {
  cicloLoteId: string;
  fecha?: string;
  librasCampo: number;
  librasRechazo?: number;
  librasVendidas?: number;
  observaciones?: string;
};

export type BoletasFiltros = {
  page?: number;
  limit?: number;
  estado?: EstadoBoleta;
  empacadoraId?: string;
  fincaId?: string;
  loteId?: string;
  cicloLoteId?: string;
  cultivoId?: string;
  estadoCiclo?: "ABIERTO" | "CERRADO";
  fechaInicio?: string;
  fechaFin?: string;
  soloPendientes?: boolean;
  conRechazo?: boolean;
  lbsMin?: number;
  lbsMax?: number;
  mesResumen?: string;
  q?: string;
  sortBy?: "fechaEnvio" | "numeroBoleta" | "empacadora" | "estado" | "libras" | "librasRechazo" | "librasVendidas" | "createdat";
  sortDir?: "asc" | "desc";
};

export type BoletasResumen = {
  totalBoletas: number;
  totalLibras: number;
  totalLibrasAsignadas: number;
  totalLibrasPendientes: number;
  totalLibrasRechazo: number;
  totalLibrasVendidas: number;
  boletasPendientes: number;
  totalLibrasFiltradas: number | null;
};

export type BoletasResumenMensual = {
  mes: string;
  inicio: string;
  fin: string;
  totalBoletas: number;
  totalLibras: number;
  totalLibrasPendientes: number;
  totalLibrasRechazo: number;
};

export type BoletasPaginadas = {
  ok: boolean;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  resumen: BoletasResumen;
  resumenMensual: BoletasResumenMensual;
  boletas: BoletaCosechaFila[];
};

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

function queryString(params: BoletasFiltros) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  return search.size ? `?${search.toString()}` : "";
}

export const boletasCosechaService = {
  async listar(filtros: BoletasFiltros = {}): Promise<BoletasPaginadas> {
    return readJson(await apiFetch(`/api/boletas-cosecha${queryString(filtros)}`));
  },

  async exportar(filtros: BoletasFiltros = {}): Promise<void> {
    const exportFiltros = { ...filtros };
    delete exportFiltros.page;
    delete exportFiltros.limit;
    delete exportFiltros.mesResumen;
    const response = await apiFetch(`/api/boletas-cosecha/export${queryString(exportFiltros)}`);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "boletas_cosecha.csv";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  async obtener(id: string): Promise<BoletaCosecha> {
    const data = await readJson<{ boleta: BoletaCosecha }>(
      await apiFetch(`/api/boletas-cosecha/${encodeURIComponent(id)}`),
    );
    return data.boleta;
  },

  async crear(payload: BoletaCosechaPayload): Promise<BoletaCosecha> {
    const data = await readJson<{ boleta: BoletaCosecha }>(
      await apiFetch("/api/boletas-cosecha", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    );
    return data.boleta;
  },

  async editar(id: string, payload: Partial<BoletaCosechaPayload>): Promise<BoletaCosecha> {
    const data = await readJson<{ boleta: BoletaCosecha }>(
      await apiFetch(`/api/boletas-cosecha/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    );
    return data.boleta;
  },

  async anular(id: string, motivoAnulacion: string): Promise<BoletaCosecha> {
    const data = await readJson<{ boleta: BoletaCosecha }>(
      await apiFetch(`/api/boletas-cosecha/${encodeURIComponent(id)}/anular`, {
        method: "PATCH",
        body: JSON.stringify({ motivoAnulacion }),
      }),
    );
    return data.boleta;
  },

  async agregarDesglose(id: string, payload: DesgloseCosechaPayload) {
    return readJson<{
      ok: boolean;
      cosecha: Cosecha;
      boleta: BoletaCosecha;
      librasAsignadas: number;
      librasPendientes: number;
      totalCosechas: number;
    }>(
      await apiFetch(`/api/boletas-cosecha/${encodeURIComponent(id)}/cosechas`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    );
  },

  async eliminarDesglose(id: string, cosechaId: string) {
    return readJson<{
      ok: boolean;
      boleta: BoletaCosecha;
      librasAsignadas: number;
      librasPendientes: number;
      totalCosechas: number;
    }>(
      await apiFetch(
        `/api/boletas-cosecha/${encodeURIComponent(id)}/cosechas/${encodeURIComponent(cosechaId)}`,
        { method: "DELETE" },
      ),
    );
  },
};
