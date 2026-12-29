import { ApiError } from "./apiError";

/**
 * Mensajes de negocio que la UI debe presentar con un texto claro y accionable.
 * Clave = `codigo` devuelto por el backend en el body de error.
 */
const MENSAJES_NEGOCIO: Record<string, string> = {
  PRODUCTO_SIN_COSTO:
    "No se pudo completar la operación: el producto no tiene precio de referencia (CPP) configurado. " +
    "Configúralo primero en Inventario (Producto → Precio de referencia) y vuelve a intentarlo.",
  LOTE_SIN_CICLO_ABIERTO:
    "Este lote no tiene un ciclo de cultivo abierto. Abre un ciclo antes de continuar.",
  CICLO_NO_PERTENECE_A_LOTE:
    "El ciclo seleccionado no pertenece al lote. Selecciona nuevamente el lote y su ciclo.",
  LOTE_CON_CICLO_ABIERTO:
    "No se puede desactivar el lote mientras tenga un ciclo abierto. Cierra primero el ciclo.",
  CICLO_ABIERTO_EXISTENTE:
    "El lote ya tiene un ciclo abierto. Cierra ese ciclo antes de abrir otro.",
  CICLO_YA_CERRADO: "Este ciclo ya está cerrado.",
  NOMBRE_REQUERIDO: "Escribe un nombre para continuar.",
  EMPACADORA_DUPLICADA:
    "Ya existe una empacadora con ese nombre. Usa un nombre distinto.",
  EMPACADORA_NO_ENCONTRADA:
    "No se encontró la empacadora. Actualiza la lista e inténtalo de nuevo.",
  BOLETA_DUPLICADA:
    "Ya existe una boleta activa con ese número para esta empacadora. Revisa el folio antes de guardar.",
  BOLETA_SALDO_EXCEDIDO:
    "Las libras de este desglose superan el saldo pendiente de la boleta. Ajusta la cantidad o revisa los desgloses existentes.",
  BOLETA_LIBRAS_MENOR_A_ASIGNADO:
    "No se puede reducir el total de libras por debajo de lo ya asignado a sus cosechas.",
  BOLETA_CON_COSECHAS:
    "No se puede anular esta boleta mientras tenga desgloses. Elimina primero sus cosechas si corresponde.",
  BOLETA_ANULADA: "Esta boleta está anulada y no admite cambios ni nuevos desgloses.",
  BOLETA_LIQUIDADA: "Esta boleta ya está liquidada y no admite cambios ni eliminación de desgloses.",
  CICLO_NO_ENCONTRADO: "No se encontró el ciclo de cultivo solicitado.",
  PAGINACION_INVALIDA: "Los valores de página o tamaño de página no son válidos.",
  ORDEN_INVALIDO: "La columna o dirección de ordenamiento no es válida.",
  FILTRO_INVALIDO: "Uno de los filtros enviados no es válido.",
  FECHA_INVALIDA: "La fecha indicada no es válida.",
  RANGO_FECHAS_INVALIDO: "El rango de fechas no es válido.",
  RANGO_LIBRAS_INVALIDO: "El rango de libras no es válido.",
};

/**
 * Convierte un error de `apiFetch`/`fetch` en un mensaje legible para la UI.
 *
 * Prioriza el código de negocio (p. ej. `PRODUCTO_SIN_COSTO`) sobre el
 * `message` crudo del backend, para dar instrucciones claras al usuario.
 *
 * @param err     Error capturado (idealmente un `ApiError`).
 * @param data    Body JSON ya parseado (si el caller no usa apiFetch: para
 *                leer `message`/`codigo` de respuestas `Response`).
 * @param fallback Texto por defecto si no hay información útil.
 */
export function mensajeDeApiError(
  err: unknown,
  data?: { message?: string; codigo?: string } | null,
  fallback = "Ocurrió un error inesperado.",
): string {
  // 1) Código de negocio desde ApiError.
  if (err instanceof ApiError && err.businessCode && MENSAJES_NEGOCIO[err.businessCode]) {
    return MENSAJES_NEGOCIO[err.businessCode];
  }

  // 2) Código/mensaje de negocio desde el body (fetch crudo).
  const codigo = data?.codigo ?? (err instanceof ApiError ? err.businessCode : undefined);
  if (codigo && MENSAJES_NEGOCIO[codigo]) {
    return MENSAJES_NEGOCIO[codigo];
  }

  // 3) Mensaje del body o del error.
  if (data?.message) return data.message;
  if (err instanceof Error && err.message) return err.message;

  return fallback;
}

/** true si el error corresponde a un producto sin costo configurado. */
export function esProductoSinCosto(
  err: unknown,
  data?: { codigo?: string } | null,
): boolean {
  if (err instanceof ApiError) return err.isProductoSinCosto;
  return data?.codigo === "PRODUCTO_SIN_COSTO";
}
