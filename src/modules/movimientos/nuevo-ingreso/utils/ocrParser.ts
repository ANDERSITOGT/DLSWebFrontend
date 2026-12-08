import type { CandidatoProducto, ProductoResult, Proveedor } from "../types"
import { aFechaInputGT } from "@/modules/movimientos/utils/format"

/**
 * Parser puro del resultado del OCR (`POST /api/movimientos/escanear`).
 *
 * Contrato real del backend:
 * ```
 * {
 *   ok: true,
 *   escaneo: {
 *     confianza,
 *     comprobante: { tipocomprobante, numero, serie, uuid, fechaemision, nit },
 *     proveedor,
 *     items: [{
 *       productoid, productocodigo, descripcion, cantidad, costounit,
 *       unidad, nivelConfianza, requiereRevision, candidatos: [...]
 *     }],
 *     advertencias,
 *     requiereRevisionManual
 *   }
 * }
 * ```
 *
 * Se prioriza esa estructura, pero se mantienen *fallbacks* tolerantes para
 * variantes antiguas (`{ data: { escaneo } }`, `cabecera`, alias en ítems, etc.)
 * para no romper con respuestas previas.
 */

export type OcrItemParsed = {
  /** id del producto si el OCR/backend lo logró vincular; null si es libre. */
  productoId: string | null
  nombre: string
  codigo: string
  unidad: string
  cantidad: number
  costoUnitario: number
  costoTotal: number
  /** Confianza del match (0..1) si el backend la envía. */
  nivelConfianza?: number
  /** El backend pide revisión explícita de este ítem. */
  requiereRevision: boolean
  /** Candidatos sugeridos para vincular el ítem en 1 clic. */
  candidatos: CandidatoProducto[]
}

export type OcrParseResult = {
  fecha?: string
  tipoComprobante?: "FACTURA" | "RECIBO"
  /** Serie del comprobante (independiente de `factura`). */
  serie?: string
  /** Número del comprobante (independiente de `serie`). */
  factura?: string
  uuid?: string
  observaciones?: string
  /** id del proveedor resuelto contra el catálogo (null si no se encontró). */
  proveedorId?: string
  /** NIT leído por el OCR (se conserva aunque no exista en BD, para mostrarlo). */
  proveedorNitDetectado?: string
  /** Nombre de proveedor leído por el OCR (se conserva aunque no exista en BD). */
  proveedorNombreDetectado?: string
  /** Texto completo extraído por el OCR (para inspección manual del bodeguero). */
  textoCrudo?: string
  /** Confianza global del escaneo (0..1) si aplica. */
  confianza?: number
  /** Mensajes/advertencias del backend (no bloqueantes). */
  advertencias: string[]
  /** El backend indica que el documento requiere revisión manual. */
  requiereRevisionManual: boolean
  items: OcrItemParsed[]
  /** true si algún ítem quedó sin `productoId` o requiere revisión. */
  haySinVincular: boolean
}

// ---------------------------------------------------------------------------
// Helpers defensivos
// ---------------------------------------------------------------------------

type AnyRecord = Record<string, unknown>

function isRecord(value: unknown): value is AnyRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** Devuelve el primer valor no vacío entre varias claves candidatas. */
function obtenerValor<T>(obj: AnyRecord | undefined, claves: string[]): T | undefined {
  if (!obj) return undefined
  for (const clave of claves) {
    const valor = obj[clave]
    if (valor !== undefined && valor !== null && valor !== "") {
      return valor as T
    }
  }
  return undefined
}

function toStringOrEmpty(value: unknown): string {
  if (value === undefined || value === null) return ""
  return String(value).trim()
}

/**
 * Limpia un valor de comprobante (serie o número): convierte a string, recorta
 * extremos. NO lo descompone ni concatena con otro campo. Devuelve undefined si
 * queda vacío. Mantiene el valor tal cual si ya es válido (ej. "7A2B66F5").
 */
function limpiarComprobante(value: unknown): string | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : undefined
  const texto = toStringOrEmpty(value)
  return texto === "" ? undefined : texto
}

function toNumberOrZero(value: unknown): number {
  if (value === undefined || value === null || value === "") return 0
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."))
  return Number.isFinite(n) ? n : 0
}

/** Normaliza NIT quitando guiones/espacios para comparar. Tolera null. */
function normalizarNit(value: string | null | undefined): string {
  if (value === undefined || value === null) return ""
  return String(value).replace(/[\s-]/g, "").toLowerCase()
}

/** Normaliza fecha a `YYYY-MM-DD` para input[type=date]. */
function normalizarFecha(value: unknown): string | undefined {
  const raw = toStringOrEmpty(value)
  if (!raw) return undefined
  // Fecha sin hora o a medianoche (UTC/sin zona): es un día calendario, no un
  // instante; convertirlo a Guatemala (UTC-6) lo desplazaría al día anterior.
  const soloDia = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ]00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?)?$/)
  if (soloDia) return soloDia[1]
  // Instante con hora real: convertir al día de Guatemala.
  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime())) {
    return aFechaInputGT(parsed.toISOString()) || undefined
  }
  // Formato dd/mm/yyyy frecuente en facturas.
  const match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (match) {
    const [, d, m, y] = match
    const year = y.length === 2 ? `20${y}` : y
    return `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`
  }
  return undefined
}

/**
 * Resuelve el proveedor contra el catálogo y devuelve, además, el NIT/nombre
 * que el OCR leyó del documento (aunque no exista en BD). Así el Paso 1 puede
 * mostrar un aviso claro ("el OCR leyó NIT X / nombre Y") incluso cuando el
 * `proveedor.id` viene null.
 */
function resolverProveedorDetallado(
  proveedorOcr: unknown,
  proveedores: Proveedor[]
): { id?: string; nit?: string; nombre?: string } {
  if (!proveedorOcr) return {}

  // Si viene como string plano: puede ser id, NIT o nombre.
  if (typeof proveedorOcr === "string") {
    const texto = proveedorOcr.trim()
    if (!texto) return {}
    const directo = proveedores.find((p) => p.id === texto)
    if (directo) return { id: directo.id }
    const porNit = proveedores.find(
      (p) => normalizarNit(p.nit) === normalizarNit(texto)
    )
    if (porNit) return { id: porNit.id, nit: texto }
    const porNombre = proveedores.find(
      (p) => p.nombre.toLowerCase() === texto.toLowerCase()
    )
    if (porNombre) return { id: porNombre.id, nombre: texto }
    // No resuelto: conservamos el texto como NIT detectado (pista para el aviso).
    return { nit: texto }
  }

  if (isRecord(proveedorOcr)) {
    const nit = toStringOrEmpty(obtenerValor<unknown>(proveedorOcr, ["nit", "NIT"]))
    const nombre = toStringOrEmpty(
      obtenerValor<unknown>(proveedorOcr, ["nombre", "razonSocial", "name"])
    )
    const idDirecto = toStringOrEmpty(
      obtenerValor<unknown>(proveedorOcr, ["id", "proveedorId", "objectId"])
    )

    // 1) Por id (si existe en catálogo).
    if (idDirecto && proveedores.some((p) => p.id === idDirecto)) {
      return { id: idDirecto, nit: nit || undefined, nombre: nombre || undefined }
    }
    // 2) Por NIT normalizado.
    if (nit) {
      const porNit = proveedores.find((p) => normalizarNit(p.nit) === normalizarNit(nit))
      if (porNit) return { id: porNit.id, nit, nombre: nombre || undefined }
    }
    // 3) Por nombre (case-insensitive).
    if (nombre) {
      const porNombre = proveedores.find(
        (p) => p.nombre.toLowerCase() === nombre.toLowerCase()
      )
      if (porNombre) return { id: porNombre.id, nit: nit || undefined, nombre }
    }
    // No resuelto: conservamos lo leído para el aviso.
    return { nit: nit || undefined, nombre: nombre || undefined }
  }

  return {}
}

/** Extrae el array de ítems probando múltiples alias. */
function extraerItems(doc: AnyRecord): unknown[] {
  const candidatos = [
    doc.items,
    doc.productos,
    doc.lineas,
    doc.detalle,
    doc.detalles,
    doc.products,
  ]
  for (const candidato of candidatos) {
    if (Array.isArray(candidato)) return candidato
  }
  return []
}

/**
 * Normaliza el array `candidatos[]` de un ítem OCR. Cada candidato puede venir
 * con distintos alias (`id`/`productoid`, `nombre`/`descripcion`,
 * `codigo`/`productocodigo`, `score`/`confianza`).
 */
function parseCandidatos(raw: unknown): CandidatoProducto[] {
  if (!Array.isArray(raw)) return []
  const out: CandidatoProducto[] = []
  for (const c of raw) {
    if (!isRecord(c)) continue
    const id = toStringOrEmpty(obtenerValor<unknown>(c, ["id", "productoid", "productoId"]))
    if (!id) continue
    const scoreRaw = obtenerValor<unknown>(c, ["score", "confianza", "nivelConfianza", "match"])
    const score = scoreRaw === undefined ? undefined : toNumberOrZero(scoreRaw)
    out.push({
      id,
      nombre:
        toStringOrEmpty(obtenerValor<unknown>(c, ["nombre", "descripcion", "producto"])) ||
        id,
      codigo: toStringOrEmpty(obtenerValor<unknown>(c, ["codigo", "productocodigo", "code"])),
      ...(score !== undefined ? { score } : {}),
    })
  }
  return out
}

/** Mapea un ítem del OCR a la forma normalizada (prioriza el contrato real). */
function parseItem(raw: unknown): OcrItemParsed {
  const item = isRecord(raw) ? raw : {}
  const cantidad =
    toNumberOrZero(
      obtenerValor<unknown>(item, ["cantidad", "quantity", "qty"])
    ) || 1
  const costoTotal = toNumberOrZero(
    obtenerValor<unknown>(item, ["costoTotal", "total", "importe", "subtotal", "monto"])
  )
  // Contrato real: `costounit`. Aliases: costoUnitario/costo/precioUnitario...
  const costoUnitarioRaw = toNumberOrZero(
    obtenerValor<unknown>(item, [
      "costounit",
      "costoUnitario",
      "costo",
      "precioUnitario",
      "precio",
      "unitario",
    ])
  )
  const costoUnitario =
    costoUnitarioRaw > 0 ? costoUnitarioRaw : cantidad > 0 ? costoTotal / cantidad : 0
  const costoTotalFinal = costoTotal > 0 ? costoTotal : costoUnitario * cantidad

  // Contrato real: `productoid`; aliases: productoId/id.
  const productoIdRaw = obtenerValor<unknown>(item, ["productoid", "productoId", "id"])
  const productoId =
    typeof productoIdRaw === "string" && productoIdRaw.trim() !== ""
      ? productoIdRaw
      : null

  const candidatos = parseCandidatos(obtenerValor<unknown>(item, ["candidatos", "candidates"]))

  const nivelConfianzaRaw = obtenerValor<unknown>(item, [
    "nivelConfianza",
    "confianza",
    "confidence",
  ])
  const nivelConfianza =
    nivelConfianzaRaw === undefined ? undefined : toNumberOrZero(nivelConfianzaRaw)

  // requiereRevision explícito del backend, o inferido si no hay productoId.
  const requiereRevisionRaw = obtenerValor<unknown>(item, [
    "requiereRevision",
    "requiere_revision",
  ])
  const requiereRevision =
    typeof requiereRevisionRaw === "boolean"
      ? requiereRevisionRaw
      : productoId === null

  return {
    productoId,
    nombre:
      toStringOrEmpty(
        obtenerValor<unknown>(item, ["descripcion", "nombre", "producto", "description"])
      ) || "Ítem sin nombre",
    // Contrato real: `productocodigo`; aliases: codigo/code/sku.
    codigo: toStringOrEmpty(obtenerValor<unknown>(item, ["productocodigo", "codigo", "code", "sku"])),
    unidad: toStringOrEmpty(obtenerValor<unknown>(item, ["unidad", "unit", "medida"])) || "UND",
    cantidad,
    costoUnitario,
    costoTotal: costoTotalFinal,
    ...(nivelConfianza !== undefined ? { nivelConfianza } : {}),
    requiereRevision,
    candidatos,
  }
}

// ---------------------------------------------------------------------------
// Parser principal
// ---------------------------------------------------------------------------

/** Extrae el array `advertencias` como strings. Acepta string o string[]. */
function parseAdvertencias(raw: unknown): string[] {
  if (typeof raw === "string") return raw.trim() ? [raw.trim()] : []
  if (Array.isArray(raw)) {
    return raw.map((a) => toStringOrEmpty(a)).filter((a) => a !== "")
  }
  return []
}

/**
 * Normaliza la respuesta del OCR a un `OcrParseResult` tipado.
 *
 * Contrato real: `{ ok, escaneo: {...} }`. Se toleran además (en orden):
 *  - `{ data: { escaneo: {...} } }`
 *  - `{ escaneo: {...} }`
 *  - `{ data: {...} }`
 *  - `{ resultado: {...} }`
 *  - `{ documento: {...} }`
 *  - objeto raíz directamente
 */
export function parseOcrResponse(
  payload: unknown,
  proveedores: Proveedor[]
): OcrParseResult {
  const root = isRecord(payload) ? payload : {}

  // Desenvuelve capas hasta encontrar el objeto "escaneo/documento".
  let doc: AnyRecord = root
  if (isRecord(root.escaneo)) {
    doc = root.escaneo as AnyRecord
  } else if (isRecord(root.data)) {
    const data = root.data as AnyRecord
    doc = isRecord(data.escaneo) ? (data.escaneo as AnyRecord) : data
  } else if (isRecord(root.resultado)) {
    doc = root.resultado as AnyRecord
  } else if (isRecord(root.documento)) {
    doc = root.documento as AnyRecord
  }

  // Contrato real: cabecera en `doc.comprobante`. Fallbacks: cabecera/header/encabezado/doc.
  const cabecera = isRecord(doc.comprobante)
    ? (doc.comprobante as AnyRecord)
    : isRecord(doc.cabecera)
      ? (doc.cabecera as AnyRecord)
      : isRecord(doc.header)
        ? (doc.header as AnyRecord)
        : isRecord(doc.encabezado)
          ? (doc.encabezado as AnyRecord)
          : doc

  // Contrato real: `tipocomprobante`; aliases diversos.
  const tipoRaw = toStringOrEmpty(
    obtenerValor<unknown>(cabecera, [
      "tipocomprobante",
      "tipoComprobante",
      "tipo",
      "tipoDocumento",
      "tipo_comprobante",
    ])
  ).toUpperCase()
  const tipoComprobante: "FACTURA" | "RECIBO" | undefined =
    tipoRaw === "FACTURA" ? "FACTURA" : tipoRaw === "RECIBO" ? "RECIBO" : undefined

  const items = extraerItems(doc).map(parseItem)
  const haySinVincular = items.some((i) => i.productoId === null || i.requiereRevision)

    const confianzaRaw = obtenerValor<unknown>(doc, ["confianza", "confidence"])
  const confianza = confianzaRaw === undefined ? undefined : toNumberOrZero(confianzaRaw)

  const requiereRevisionManualRaw = obtenerValor<unknown>(doc, [
    "requiereRevisionManual",
    "requiere_revision_manual",
  ])
  const requiereRevisionManual =
    typeof requiereRevisionManualRaw === "boolean" ? requiereRevisionManualRaw : false

  // Serie y número se leen de forma INDEPENDIENTE: nunca se concatenan ni se
  // pisan entre sí (FEL Guatemala a veces entrega serie tipo "7A2B66F5" y
  // número "1308576178"). Se limpian espacios internos sobrantes.
  const serie = limpiarComprobante(
    obtenerValor<unknown>(cabecera, ["serie", "serieFactura", "serie_factura"])
  )
  const numero = limpiarComprobante(
    obtenerValor<unknown>(cabecera, [
      "numero",
      "numeroFactura",
      "numero_factura",
      "noFactura",
      "factura",
      "num",
    ])
  )

  // Proveedor: resolución + conservar lo detectado por el OCR para el aviso.
  const proveedorRes = resolverProveedorDetallado(
    obtenerValor<unknown>(doc, ["proveedor", "vendor", "supplier", "emisor"]) ??
      obtenerValor<unknown>(cabecera, ["proveedor", "emisor"]),
    proveedores
  )
  // Si no hubo proveedor objeto, intenta con el NIT/nombre sueltos de la cabecera.
    const nitSuelto =
    proveedorRes.nit ??
    (toStringOrEmpty(obtenerValor<unknown>(cabecera, ["nit", "nitEmisor", "nitemisor"])) ||
      undefined)
  const nombreSuelto =
    proveedorRes.nombre ??
    (toStringOrEmpty(
      obtenerValor<unknown>(cabecera, ["nombreProveedor", "razonSocial"])
    ) ||
      undefined)
  // Resolución final por NIT/nombre suelto (cuando no vino como objeto).
  let proveedorIdFinal = proveedorRes.id
  if (!proveedorIdFinal && nitSuelto) {
    const porNit = proveedores.find(
      (p) => normalizarNit(p.nit) === normalizarNit(nitSuelto)
    )
    proveedorIdFinal = porNit?.id
  }
  if (!proveedorIdFinal && nombreSuelto) {
    const porNombre = proveedores.find(
      (p) => p.nombre.toLowerCase() === nombreSuelto.toLowerCase()
    )
    proveedorIdFinal = porNombre?.id
  }

  const textoCrudo =
    toStringOrEmpty(
      obtenerValor<unknown>(doc, ["textoCrudo", "texto", "raw", "texto_ocr"])
    ) || undefined

  return {
    // Contrato real: `fechaemision`; aliases fechaEmision/fecha/date.
    fecha: normalizarFecha(
      obtenerValor<unknown>(cabecera, ["fechaemision", "fechaEmision", "fecha", "date"])
    ),
    tipoComprobante,
    serie,
    factura: numero,
    uuid: toStringOrEmpty(
      obtenerValor<unknown>(cabecera, ["uuid", "UUID", "dte", "codigoGeneracion"])
    ) || undefined,
    observaciones: toStringOrEmpty(
      obtenerValor<unknown>(cabecera, ["observaciones", "notas", "notes"])
    ) || undefined,
    proveedorId: proveedorIdFinal,
    // Se conservan NIT/nombre leídos aunque no se hayan resuelto contra BD.
    ...(nitSuelto ? { proveedorNitDetectado: nitSuelto } : {}),
    ...(nombreSuelto ? { proveedorNombreDetectado: nombreSuelto } : {}),
    ...(textoCrudo ? { textoCrudo } : {}),
    ...(confianza !== undefined ? { confianza } : {}),
    advertencias: parseAdvertencias(
      obtenerValor<unknown>(doc, ["advertencias", "warnings", "warning"])
    ),
    requiereRevisionManual,
    items,
    haySinVincular,
  }
}

/**
 * Convierte un `OcrItemParsed` a un `ProductoResult` mínimo para autoselección
 * cuando se logra vincular con un producto del catálogo.
 */
export function ocrItemToProducto(item: OcrItemParsed): ProductoResult | null {
  if (!item.productoId) return null
  return {
    id: item.productoId,
    nombre: item.nombre,
    codigo: item.codigo,
    unidad: { abreviatura: item.unidad },
  }
}
