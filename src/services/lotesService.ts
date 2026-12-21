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
  observaciones?: string | null
}

export type NuevoCicloLote = {
  cultivoId: string
  codigo: string
  areamanzanas?: number
  areametroslineales?: number
  areahectareas?: number
  fechasiembra?: string
  observaciones?: string
}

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
