import { apiFetch } from "./api"

export type CicloLote = {
  id: string
  cicloLoteId?: string
  codigo: string
  cicloCodigo?: string
  estado: "ABIERTO" | "CERRADO"
  cicloEstado?: "ABIERTO" | "CERRADO"
  cultivoId?: string
  cultivo?: { id: string; nombre: string; variedad?: string | null }
  areamanzanas?: number | null
  areametroslineales?: number | null
  areahectareas?: number | null
  fechasiembra?: string | null
  fechacierre?: string | null
  diasAtraso?: number | null
  dias_atraso?: number | null
  lbsMzEstimado?: number | null
  lbs_mz_estimado?: number | null
  fechaEstimadaCosecha?: string | null
  fecha_estimada_cosecha?: string | null
  observaciones?: string | null
}

export type NuevoCicloLote = {
  cultivoId: string
  codigo: string
  areamanzanas?: number
  areametroslineales?: number
  areahectareas?: number
  fechasiembra?: string
  diasAtraso?: number
  lbsMzEstimado?: number
  fechaEstimadaCosecha?: string
  observaciones?: string
}

export type ActualizarCicloLote = Partial<Omit<NuevoCicloLote, "cultivoId" | "codigo">>

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

export const lotesService = {
  async getCiclos(loteId: string): Promise<CicloLote[]> {
    const response = await apiFetch(`/api/lotes/${encodeURIComponent(loteId)}/ciclos`)
    return readJson<CicloLote[]>(response)
  },

  async getCicloActivo(loteId: string): Promise<CicloLote | null> {
    const response = await apiFetch(`/api/lotes/${encodeURIComponent(loteId)}/ciclo-activo`)
    return readJson<CicloLote | null>(response)
  },

  async abrirCiclo(loteId: string, payload: NuevoCicloLote): Promise<CicloLote> {
    const response = await apiFetch(`/api/lotes/${encodeURIComponent(loteId)}/ciclos`, {
      method: "POST",
      body: JSON.stringify(payload),
    })
    return readJson<CicloLote>(response)
  },

  async actualizarCiclo(loteId: string, cicloId: string, payload: ActualizarCicloLote): Promise<CicloLote> {
    const response = await apiFetch(
      `/api/lotes/${encodeURIComponent(loteId)}/ciclos/${encodeURIComponent(cicloId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    )
    return readJson<CicloLote>(response)
  },

  async cerrarCiclo(loteId: string, cicloId: string, fechacierre?: string): Promise<CicloLote> {
    const response = await apiFetch(
      `/api/lotes/${encodeURIComponent(loteId)}/ciclos/${encodeURIComponent(cicloId)}/cerrar`,
      {
        method: "PATCH",
        body: JSON.stringify(fechacierre ? { fechacierre } : {}),
      },
    )
    return readJson<CicloLote>(response)
  },
}
