import { apiFetch } from "./api";
import type { Cosecha } from "./cosechasService";

export type EstadoBoleta = "PENDIENTE" | "DESGLOSADA" | "LIQUIDADA" | "ANULADA" | string;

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
  estado?: string;
  empacadoraId?: string;
  fechaInicio?: string;
  fechaFin?: string;
  soloPendientes?: boolean;
  q?: string;
};

export type BoletasPaginadas = {
  ok: boolean;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  boletas: BoletaCosecha[];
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
