import { apiFetch } from "./api";

export type Cultivo = {
  id: string;
  nombre: string;
  variedad?: string | null;
  dias_a_cosecha?: number | null;
  tipo_cosecha?: string | null;
  curva_semanal?: number[] | Record<string, number> | null;
};

export type Cosecha = {
  id: string;
  fecha: string | null;
  libras_campo: number;
  libras_rechazo: number;
  libras_vendidas: number;
  observaciones?: string | null;
  boleta_cosecha?: {
    id?: string;
    numero_boleta?: string | null;
    numero_envio?: string | null;
    estado?: string | null;
    empacadora?: { id?: string; nombre: string } | null;
  } | null;
  ciclo_lote?: {
    id?: string;
    codigo?: string | null;
    estado?: "ABIERTO" | "CERRADO" | string;
    fechasiembra?: string | null;
    dias_atraso?: number | null;
    lbs_mz_estimado?: number | null;
    fecha_estimada_cosecha?: string | null;
    areamanzanas?: number | null;
    areametroslineales?: number | null;
    lote?: {
      id?: string;
      codigo: string;
      finca?: { id?: string; nombre: string } | null;
    } | null;
    cultivo?: { id?: string; nombre: string; variedad?: string | null } | null;
  } | null;
  cicloLote?: Cosecha["ciclo_lote"];
  loteCodigo?: string | null;
  fincaNombre?: string | null;
  cultivoNombre?: string | null;
  cultivoVariedad?: string | null;
  lote?: { id: string; codigo: string; finca?: { nombre: string } | null } | null;
};

export type CosechaPayload = {
  boletaCosechaId: string;
  cicloLoteId: string;
  fecha?: string;
  librasCampo: number;
  librasRechazo?: number;
  librasVendidas?: number;
  observaciones?: string;
};

export type CosechaFiltros = {
  boletaCosechaId?: string;
  cicloLoteId?: string;
  loteId?: string;
  fincaId?: string;
  cultivoId?: string;
  fechaInicio?: string;
  fechaFin?: string;
};

export type CatalogoOption = {
  id: string;
  nombre?: string;
  codigo?: string;
  variedad?: string | null;
  activo?: boolean;
  finca?: { id?: string; nombre: string } | null;
};

export type BalanceFiltros = {
  fincaId?: string;
  cultivoId?: string;
  estado?: "ABIERTO" | "CERRADO";
  anio: number;
  semanaInicio?: number;
  semanaFin?: number;
  incluirSinProyeccion: boolean;
};

export type BalanceSemana = {
  semana: number;
  etiqueta?: string;
  fechaInicio?: string;
  fechaFin?: string;
  totalProyectado: number;
  totalReal: number;
};

export type BalanceCiclo = {
  cicloLoteId: string;
  cicloCodigo: string;
  cicloEstado: "ABIERTO" | "CERRADO" | string;
  fechasiembra?: string | null;
  finca?: { id?: string; nombre: string } | null;
  lote?: { id?: string; codigo: string } | null;
  cultivo?: { id?: string; nombre: string; variedad?: string | null } | null;
  diasAtraso?: number | null;
  dias_atraso?: number | null;
  fechaEstimadaCosecha?: string | null;
  fecha_estimada_cosecha?: string | null;
  semanaProduccion1?: number | null;
  semanaProduccion2?: number | null;
  areametroslineales?: number | null;
  areamanzanas?: number | null;
  lbsMzEstimado?: number | null;
  lbs_mz_estimado?: number | null;
  totalEstimado?: number | null;
  totalCosechado?: number | null;
  diferencia?: number | null;
  librasPorMetroLineal?: number | null;
  semanas?: Array<{ semana: number; proyectado: number; real: number }>;
  [key: string]: unknown;
};

export type BalanceCosechas = {
  ok: boolean;
  filas: BalanceCiclo[];
  semanas: BalanceSemana[];
  resumen: {
    totalEstimado?: number;
    totalCosechado?: number;
    diferenciaTotal?: number;
    boletasPendientes?: number;
    librasSinAsignar?: number;
    [key: string]: unknown;
  };
};

function queryString(params: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export const cosechasService = {
  async getAll(filtros: CosechaFiltros = {}): Promise<Cosecha[]> {
    const response = await apiFetch(`/api/cosechas${queryString(filtros)}`);
    const data = await readJson<{ cosechas: Cosecha[] }>(response);
    return data.cosechas;
  },

  async crearCosecha(payload: CosechaPayload): Promise<Cosecha> {
    const response = await apiFetch("/api/cosechas", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await readJson<{ cosecha: Cosecha }>(response);
    return data.cosecha;
  },

  async getLotes(): Promise<CatalogoOption[]> {
    return readJson(await apiFetch("/api/lotes/catalogo"));
  },

  async getEmpacadoras(): Promise<CatalogoOption[]> {
    return readJson(await apiFetch("/api/cosechas/empacadoras"));
  },

  async getCultivos(): Promise<Cultivo[]> {
    return readJson(await apiFetch("/api/cosechas/cultivos"));
  },

  async getBalance(filtros: BalanceFiltros): Promise<BalanceCosechas> {
    return readJson(await apiFetch(`/api/cosechas/balance${queryString(filtros)}`));
  },

  async exportarBalance(filtros: BalanceFiltros): Promise<void> {
    const response = await apiFetch(`/api/cosechas/balance/export${queryString(filtros)}`);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "balance_cosechas.csv";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
