import { useCallback, useEffect, useRef, useState, type DragEvent } from "react"
import { Camera, ChevronDown, ClipboardPaste, FileText, Info, Loader2, ScanLine, TriangleAlert, X } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ACCEPT_OCR, MIME_OCR_PERMITIDOS, esImagenEscaneable } from "../services/movimientosService"

const MIME_PERMITIDOS = new Set<string>(MIME_OCR_PERMITIDOS)

type OcrScannerZoneProps = {
  scanning: boolean
  info: string | null
  error: string | null
  /** Ejecuta el escaneo con el archivo elegido. */
  onEscanear: (archivo: File) => void
  onDescartarMensaje: () => void
  /** Indica si el OCR ya rellenó campos (para el banner de confirmación). */
  aplicado: boolean
  /** Texto completo extraído por el OCR (visor colapsable). */
  textoCrudo?: string | null
}

/**
 * Zona de carga del documento para escaneo OCR.
 * Acepta drag & drop, selección por input, pegar con Ctrl+V (o Cmd+V) y el
 * botón explícito "Pegar imagen".
 * Solo admite imágenes JPG/PNG/WebP: tesseract.js (backend) rechaza PDF con
 * `400 ARCHIVO_INVALIDO` y responde 500 con formatos que no puede procesar
 * (gif/bmp/svg), por eso el pegado valida contra los MIME permitidos.
 * Los estados de info (404 motor OCR no disponible) y error se muestran como
 * Alert amigables.
 */
export function OcrScannerZone({
  scanning,
  info,
  error,
  onEscanear,
  onDescartarMensaje,
  aplicado,
  textoCrudo,
}: OcrScannerZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [archivoNombre, setArchivoNombre] = useState<string | null>(null)
  const [errorLocal, setErrorLocal] = useState<string | null>(null)
  const [pegando, setPegando] = useState(false)
  const [mostrarTexto, setMostrarTexto] = useState(false)

  const procesarArchivo = useCallback(
    (archivo: File | undefined | null) => {
      if (!archivo) return
      if (!esImagenEscaneable(archivo)) {
        setErrorLocal(
          "Formato no soportado. Sube una imagen JPG, PNG o WebP (el PDF no es válido para el OCR).",
        )
        setArchivoNombre(null)
        if (inputRef.current) inputRef.current.value = ""
        return
      }
      setErrorLocal(null)
      setArchivoNombre(archivo.name)
      onEscanear(archivo)
    },
    [onEscanear],
  )

  /**
   * Convierte un blob de imagen del portapapeles en `File` y lo procesa.
   * Valida contra los MIME que tesseract sí soporta (jpeg/png/webp): si el blob
   * viene con `type` vacío u otro formato (gif/bmp/svg...), el motor OCR del
   * backend responde 500 "Error interno al procesar el escaneo.".
   */
  const procesarBlobPegado = useCallback(
    (blob: Blob | null | undefined, nombreSugerido: string) => {
      if (!blob) return false
      // Normaliza el type: algunos navegadores lo entregan vacío u opaco.
      const typeBruto = blob.type && blob.type !== "application/octet-stream" ? blob.type : ""

      if (!typeBruto || !MIME_PERMITIDOS.has(typeBruto)) {
        setErrorLocal(
          "La imagen pegada no está en un formato válido para el OCR. " +
            "Solo se admiten JPG, PNG o WebP. Vuelve a copiarla o usa 'Elegir archivo'.",
        )
        return false
      }

      const extension = typeBruto.split("/")[1]?.replace("jpeg", "jpg") || "png"
      const nombre = nombreSugerido || `captura-${Date.now()}.${extension}`
      const archivo = new File([blob], nombre, { type: typeBruto })
      procesarArchivo(archivo)
      return true
    },
    [procesarArchivo],
  )

  // --- Pegado global (Ctrl+V / Cmd+V) ---
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (scanning) return
      // No interceptar cuando el usuario pega texto en un campo editable.
      const target = event.target as HTMLElement | null
      const etiqueta = target?.tagName?.toLowerCase()
      const esEditable =
        etiqueta === "input" ||
        etiqueta === "textarea" ||
        etiqueta === "select" ||
        Boolean(target?.isContentEditable)
      if (esEditable) return

      const items = event.clipboardData?.items
      if (!items) return

      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile()
          if (blob) {
            event.preventDefault()
            procesarBlobPegado(blob, blob.name)
            return
          }
        }
      }
    }

    document.addEventListener("paste", handlePaste)
    return () => document.removeEventListener("paste", handlePaste)
  }, [scanning, procesarBlobPegado])

  // --- Botón explícito "Pegar imagen" (requiere permiso de lectura) ---
  const pegarDesdeBoton = async () => {
    if (scanning) return
    setErrorLocal(null)
    try {
      if (!navigator.clipboard?.read) {
        setErrorLocal(
          "Tu navegador no permite pegar imágenes con un botón. Usa Ctrl+V (o Cmd+V) sobre esta zona.",
        )
        return
      }
      setPegando(true)
      const items = await navigator.clipboard.read()
      let huboImagen = false
      let huboImagenNoSoportada = false
      for (const item of items) {
        // Primero intenta un formato permitido por el OCR.
        const tipoPermitido = item.types.find((t) => MIME_PERMITIDOS.has(t))
        if (tipoPermitido) {
          huboImagen = true
          const blob = await item.getType(tipoPermitido)
          const extension = tipoPermitido.split("/")[1]?.replace("jpeg", "jpg") || "png"
          if (procesarBlobPegado(blob, `captura-${Date.now()}.${extension}`)) return
        } else if (item.types.some((t) => t.startsWith("image/"))) {
          huboImagen = true
          huboImagenNoSoportada = true
        }
      }
      if (huboImagenNoSoportada) {
        setErrorLocal(
          "La imagen del portapapeles no está en un formato válido para el OCR. " +
            "Solo se admiten JPG, PNG o WebP. Vuelve a copiarla o usa 'Elegir archivo'.",
        )
      } else if (!huboImagen) {
        setErrorLocal(
          "No se encontró ninguna imagen en el portapapeles. Copia una captura o imagen e inténtalo de nuevo.",
        )
      }
    } catch {
      setErrorLocal(
        "No se pudo leer el portapapeles (permiso denegado). Usa Ctrl+V (o Cmd+V) sobre esta zona.",
      )
    } finally {
      setPegando(false)
    }
  }

  const mensajeError = errorLocal ?? error

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setArrastrando(false)
    const archivo = event.dataTransfer.files?.[0]
    procesarArchivo(archivo)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-700">
          <ScanLine size={16} className="text-emerald-600" /> Escanear documento (OCR)
        </h3>
        {aplicado && (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            Aplicado
          </span>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault()
          setArrastrando(true)
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={handleDrop}
        onClick={() => !scanning && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !scanning) inputRef.current?.click()
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors",
          arrastrando
            ? "border-emerald-500 bg-emerald-50"
            : "border-slate-300 bg-slate-50/60 hover:border-emerald-400 hover:bg-emerald-50/40",
          scanning && "pointer-events-none opacity-70"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_OCR}
          className="hidden"
          onChange={(e) => procesarArchivo(e.target.files?.[0])}
        />
        <div className="rounded-full bg-white p-3 shadow-sm">
          {scanning ? (
            <Loader2 size={22} className="animate-spin text-emerald-600" />
          ) : (
            <Camera size={22} className="text-emerald-600" />
          )}
        </div>
        <p className="text-sm font-bold text-slate-800">
          {scanning ? "Procesando documento..." : "Arrastra la factura o recibo aquí"}
        </p>
        <p className="max-w-xs text-xs text-slate-400">
          o haz clic para seleccionar una imagen, o pega una captura con{" "}
          <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px] text-slate-600">
            Ctrl+V
          </kbd>{" "}
          (JPG, PNG o WebP).
        </p>
        {archivoNombre && !scanning && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500 shadow-sm">
            <FileText size={10} /> {archivoNombre}
          </span>
        )}
      </div>

      <div className="flex items-center justify-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={pegarDesdeBoton}
          disabled={scanning || pegando}
          className="rounded-lg"
        >
          {pegando ? <Loader2 size={14} className="animate-spin" /> : <ClipboardPaste size={14} />}
          Pegar imagen
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => !scanning && inputRef.current?.click()}
          disabled={scanning}
          className="rounded-lg"
        >
          <FileText size={14} /> Elegir archivo
        </Button>
      </div>

      {scanning && (
        <p className="flex items-center justify-center gap-2 text-xs font-medium text-slate-500">
          <Loader2 size={12} className="animate-spin" /> Escaneando, esto puede tardar unos segundos...
        </p>
      )}

      {info && (
        <Alert variant="info">
          <Info size={18} />
          <div className="flex-1">
            <AlertDescription>{info}</AlertDescription>
            <button
              type="button"
              onClick={onDescartarMensaje}
              className="mt-1 text-[11px] font-bold text-blue-700 underline-offset-2 hover:underline"
            >
              Entendido
            </button>
          </div>
          <button
            type="button"
            onClick={onDescartarMensaje}
            className="rounded-full p-1 text-blue-400 transition hover:bg-blue-100 hover:text-blue-600"
            aria-label="Cerrar aviso"
          >
            <X size={14} />
          </button>
        </Alert>
      )}

      {mensajeError && (
        <Alert variant="warning">
          <TriangleAlert size={18} />
          <div className="flex-1">
            <AlertDescription>{mensajeError}</AlertDescription>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorLocal(null)
              onDescartarMensaje()
            }}
            className="rounded-full p-1 text-amber-500 transition hover:bg-amber-100 hover:text-amber-700"
            aria-label="Cerrar aviso"
          >
            <X size={14} />
          </button>
        </Alert>
      )}

      {/* Visor colapsable del texto crudo extraído por el OCR */}
      {textoCrudo && textoCrudo.trim() !== "" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setMostrarTexto((v) => !v)}
            aria-expanded={mostrarTexto}
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-slate-50"
          >
            <span className="flex items-center gap-2 text-xs font-bold text-slate-600">
              <FileText size={13} className="text-slate-400" />
              Ver texto leído por OCR
            </span>
            <ChevronDown
              size={15}
              className={cn(
                "shrink-0 text-slate-400 transition-transform",
                mostrarTexto && "rotate-180",
              )}
            />
          </button>
          {mostrarTexto && (
            <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words border-t border-slate-100 bg-slate-50/60 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-600">
              {textoCrudo}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}
