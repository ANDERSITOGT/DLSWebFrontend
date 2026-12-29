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
    id: string;
    numero_boleta?: string | null;
    numero_envio?: string | null;
    codigo_trazabilidad?: string | null;
    fecha_envio?: string | null;
    estado?: string | null;
    libras?: number | null;
    libras_rechazo?: number | null;
    libras_vendidas?: number | null;
    empacadora?: { id: string; nombre: string } | null;
  } | null;
  ciclo_lote?: {
    id: string;
    codigo?: string | null;
    estado?: "ABIERTO" | "CERRADO" | string;
    fechasiembra?: string | null;
    dias_atraso?: number | null;
    lbs_mz_estimado?: number | null;
    fecha_estimada_cosecha?: string | null;
    areamanzanas?: number | null;
    areametroslineales?: number | null;
    areahectareas?: number | null;
    lote?: {
      id: string;
      codigo: string;
      finca?: { id: string; nombre: string } | null;
    } | null;
    cultivo?: { id: string; nombre: string; variedad?: string | null } | null;
  } | null;
  cicloLote?: Cosecha["ciclo_lote"];
  cicloLoteId?: string | null;
  cicloCodigo?: string | null;
  cicloEstado?: "ABIERTO" | "CERRADO" | null;
  loteCodigo?: string | null;
  fincaNombre?: string | null;
  cultivoNombre?: string | null;
  cultivoVariedad?: string | null;
  lote?: { id: string; codigo: string; finca?: { id: string; nombre: string } | null } | null;
  cultivo?: { id: string; nombre: string; variedad?: string | null } | null;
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

export type CosechaSortBy =
  | "fecha" | "librasCampo" | "librasVendidas" | "librasRechazo" | "fechaEnvio"
  | "numeroBoleta" | "empacadora" | "finca" | "lote" | "ciclo" | "cultivo"
  | "estadoBoleta" | "createdat";

export type CosechaFiltros = {
  boletaCosechaId?: string;
  cicloLoteId?: string;
  loteId?: string;
  fincaId?: string;
  cultivoId?: string;
  empacadoraId?: string;
  estadoBoleta?: "PENDIENTE" | "DESGLOSADA" | "LIQUIDADA" | "ANULADA";
  estadoCiclo?: "ABIERTO" | "CERRADO";
  fechaInicio?: string;
  fechaFin?: string;
  fechaEnvioInicio?: string;
  fechaEnvioFin?: string;
  conRechazo?: boolean;
  lbsMin?: number;
  lbsMax?: number;
  q?: string;
  sortBy?: CosechaSortBy;
  sortDir?: "asc" | "desc";
  page?: number;
  limit?: number;
};

export type CosechaResumen = {
  totalRegistros: number;
  totalLibrasCampo: number;
  totalLibrasVendidas: number;
  totalLibrasRechazo: number;
  porcentajeRechazo: number | null;
  boletasUnicas: number;
};

export type CosechasPaginadas = {
  ok: boolean;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  resumen: CosechaResumen;
  cosechas: Cosecha[];
};

export type CatalogoOption = {
  id: string;
  nombre?: string;
  codigo?: string;
  variedad?: string | null;
  activo?: boolean;
  finca?: { id?: string; nombre: string } | null;
};

/** Empacadora tal como la devuelve `GET /api/cosechas/empacadoras?incluirInactivas=true`. */
export type EmpacadoraAdmin = {
  id: string;
  nombre: string;
  activo: boolean;
  createdat: string;
  totalBoletas?: number;
};

export type EmpacadoraActualizarPayload = {
  /** El nombre de la empacadora es crítico: solo se puede activar o desactivar. */
  activo: boolean;
};

export type BalanceSortBy =
  | "fechaSiembra" | "fechaEstimadaCosecha" | "finca" | "lote" | "ciclo"
  | "lbTotalEstimado" | "lbCosechado" | "diferencia" | "lbsMetroLineal";

export type BalanceFiltros = {
  fincaId?: string;
  cultivoId?: string;
  cicloLoteId?: string;
  loteId?: string;
  estado?: "ABIERTO" | "CERRADO";
  q?: string;
  anio: number;
  semanaInicio?: number;
  semanaFin?: number;
  incluirSinProyeccion: boolean;
  sortBy?: BalanceSortBy;
  sortDir?: "asc" | "desc";
  page?: number;
  limit?: number;
};

export type BalanceSemana = {
  key: string;
  label: string;
  inicio: string;
  fin: string;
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
};

export type BalanceResumen = {
  totalCiclos: number;
  totalEstimado: number;
  totalCosechado: number;
  totalVendidas: number;
  totalRechazo: number;
  diferenciaTotal: number;
  porcentajeCumplimiento: number | null;
  boletasPendientesCount: number;
  librasPendientesAsignar: number;
};

export type BalanceCosechas = {
  ok: boolean;
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  filas: BalanceCiclo[];
  semanas: BalanceSemana[];
  resumen: BalanceResumen;
};

export type AnalisisCicloFiltros = {
  fechaInicio?: string;
  fechaFin?: string;
  empacadoraId?: string;
  page?: number;
  limit?: number;
  sortBy?: "fecha" | "librasCampo" | "librasVendidas" | "librasRechazo" | "numeroBoleta" | "empacadora";
  sortDir?: "asc" | "desc";
};

export type AnalisisCiclo = {
  ok: boolean;
  ciclo: {
    id: string;
    codigo: string;
    estado: "ABIERTO" | "CERRADO";
    loteId: string;
    loteCodigo: string;
    fincaId: string;
    fincaNombre: string;
    cultivoId: string;
    cultivoNombre: string;
    cultivoVariedad: string | null;
    tipoCosecha: string | null;
    diasACosecha: number | null;
    curvaSemanal: number[] | Record<string, number> | null;
    fechaSiembra: string | null;
    fechaCierre: string | null;
    diasAtraso: number | null;
    fechaEstimadaCosecha: string | null;
    areamanzanas: number | null;
    areametroslineales: number | null;
    areahectareas: number | null;
    lbsMzEstimado: number | null;
    observaciones: string | null;
  };
  kpis: {
    lbTotalEstimado: number | null;
    lbCosechado: number;
    lbVendidas: number;
    lbRechazo: number;
    porcentajeRechazo: number | null;
    diferencia: number | null;
    porcentajeCumplimiento: number | null;
    lbsPorMzReal: number | null;
    lbsPorMetroLineal: number | null;
    totalCortes: number;
    totalBoletasUnicas: number;
    primerCorteFecha: string | null;
    ultimoCorteFecha: string | null;
  };
  serieSemanal: Array<{
    key: string;
    label: string;
    inicio: string;
    fin: string;
    proyectado: number;
    real: number;
    rechazo: number;
    vendidas: number;
    acumuladoProyectado: number;
    acumuladoReal: number;
  }>;
  porEmpacadora: Array<{
    empacadoraId: string;
    empacadoraNombre: string;
    totalBoletas: number;
    totalCortes: number;
    librasCampo: number;
    librasVendidas: number;
    librasRechazo: number;
    porcentajeRechazo: number | null;
  }>;
  entregas: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    items: Array<{
      id: string;
      fecha: string | null;
      librasCampo: number;
      librasVendidas: number;
      librasRechazo: number;
      observaciones: string | null;
      createdat: string;
      boleta: {
        id: string;
        numeroBoleta: string | null;
        numeroEnvio: string | null;
        codigoTrazabilidad: string | null;
        estado: string;
        fechaEnvio: string;
        librasTotal: number;
        empacadoraId: string;
        empacadoraNombre: string;
      };
    }>;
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

function descargarCsv(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const cosechasService = {
  async getAll(filtros: CosechaFiltros = {}): Promise<CosechasPaginadas> {
    return readJson(await apiFetch(`/api/cosechas${queryString(filtros)}`));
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

  /** Catálogo completo (activas e inactivas) con el total de boletas por empacadora. */
  async getEmpacadorasAdmin(): Promise<EmpacadoraAdmin[]> {
    return readJson(await apiFetch("/api/cosechas/empacadoras?incluirInactivas=true"));
  },

  async crearEmpacadora(nombre: string): Promise<EmpacadoraAdmin> {
    const data = await readJson<{ ok: boolean; empacadora: EmpacadoraAdmin }>(
      await apiFetch("/api/cosechas/empacadoras", {
        method: "POST",
        body: JSON.stringify({ nombre }),
      }),
    );
    return data.empacadora;
  },

  async actualizarEmpacadora(
    id: string,
    payload: EmpacadoraActualizarPayload,
  ): Promise<EmpacadoraAdmin> {
    const data = await readJson<{ ok: boolean; empacadora: EmpacadoraAdmin }>(
      await apiFetch(`/api/cosechas/empacadoras/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    );
    return data.empacadora;
  },



  async getCultivos(): Promise<Cultivo[]> {
    return readJson(await apiFetch("/api/cosechas/cultivos"));
  },

  async getBalance(filtros: BalanceFiltros): Promise<BalanceCosechas> {
    return readJson(await apiFetch(`/api/cosechas/balance${queryString(filtros)}`));
  },

  async exportarBalance(filtros: BalanceFiltros): Promise<void> {
    const exportFiltros = { ...filtros };
    delete exportFiltros.page;
    delete exportFiltros.limit;
    const response = await apiFetch(`/api/cosechas/balance/export${queryString(exportFiltros)}`);
    descargarCsv(await response.blob(), "balance_cosechas.csv");
  },

  async exportarHistorial(filtros: CosechaFiltros): Promise<void> {
    const exportFiltros = { ...filtros };
    delete exportFiltros.page;
    delete exportFiltros.limit;
    const response = await apiFetch(`/api/cosechas/export${queryString(exportFiltros)}`);
    descargarCsv(await response.blob(), "historial_cosechas.csv");
  },

  async getAnalisisCiclo(cicloLoteId: string, filtros: AnalisisCicloFiltros = {}): Promise<AnalisisCiclo> {
    return readJson(await apiFetch(
      `/api/cosechas/ciclos/${encodeURIComponent(cicloLoteId)}/analisis${queryString(filtros)}`,
    ));
  },
};
