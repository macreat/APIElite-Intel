import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { extractCheckoutToken } from "../../lib/checkoutToken";
import {
  createPrintJob,
  quotePrintJob,
  requestUploadTicket,
  uploadFileBytes,
} from "../../api/printJobs";
import type { CreateOrderResponse, PaymentMethod, PrintColor, PrintSize, QuoteResponse } from "../../api/types";
import { ApiError } from "../../api/client";
import { validatePageRange } from "../../lib/pageRange";
import { isValidColombianMobile, formatPhoneInput, normalizePhone } from "../../lib/phone";
import { Money } from "../../components/ui/Money";
import { ErrorNote } from "../../components/ui/Feedback";
import { ConfirmationTicket } from "../../components/ui/ConfirmationTicket";
import { PageHeader } from "../../components/ui/PageHeader";
import { useOnlinePayments } from "../../hooks/useOnlinePayments";
import { useStoreContact } from "../../hooks/useStoreContact";
import { whatsappLink } from "../../lib/whatsapp";

interface FileEntry {
  localId: string;
  file: File;
  uploadId: string | null;
  totalPages: number | null;
  estimated: boolean;
  uploading: boolean;
  uploadError: string | null;
  copies: number;
  pageRange: string;
  color: PrintColor;
  size: PrintSize;
  duplex: boolean;
}

function newLocalId(): string {
  return `f-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function Impresiones() {
  const onlineEnabled = useOnlinePayments();
  const { whatsapp } = useStoreContact();
  const navigate = useNavigate();
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoting, setQuoting] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("store");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateOrderResponse | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  async function addFiles(selected: FileList | null) {
    if (!selected) return;
    for (const file of Array.from(selected)) {
      const localId = newLocalId();
      const entry: FileEntry = {
        localId,
        file,
        uploadId: null,
        totalPages: null,
        estimated: false,
        uploading: true,
        uploadError: null,
        copies: 1,
        pageRange: "",
        color: "bw",
        size: "carta",
        duplex: false,
      };
      setFiles((current) => [...current, entry]);
      try {
        const ticket = await requestUploadTicket(file);
        const uploaded = await uploadFileBytes(ticket.upload_url, file);
        setFiles((current) =>
          current.map((item) =>
            item.localId === localId
              ? {
                  ...item,
                  uploadId: uploaded.upload_id,
                  totalPages: uploaded.pages,
                  estimated: uploaded.pages === null,
                  uploading: false,
                }
              : item,
          ),
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "No pudimos subir el archivo.";
        setFiles((current) =>
          current.map((item) => (item.localId === localId ? { ...item, uploading: false, uploadError: message } : item)),
        );
      }
    }
  }

  function updateFile(localId: string, patch: Partial<FileEntry>) {
    setFiles((current) => current.map((item) => (item.localId === localId ? { ...item, ...patch } : item)));
  }

  function removeFile(localId: string) {
    setFiles((current) => current.filter((item) => item.localId !== localId));
  }

  const runQuote = useCallback((entries: FileEntry[]) => {
    const ready = entries.filter((entry) => entry.uploadId);
    if (ready.length === 0) {
      setQuote(null);
      return;
    }
    setQuoting(true);
    quotePrintJob({
      files: ready.map((entry) => ({
        upload_id: entry.uploadId!,
        copies: entry.copies,
        page_range: entry.pageRange,
        color: entry.color === "color",
        size: entry.size,
        duplex: entry.duplex,
      })),
      payment_method: paymentMethod,
      customer_name: customerName,
      customer_phone: normalizePhone(phoneInput),
    })
      .then(setQuote)
      .catch(() => setQuote(null))
      .finally(() => setQuoting(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runQuote(files), 400);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [files, runQuote]);

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    addFiles(event.dataTransfer.files);
  }

  function handlePick(event: ChangeEvent<HTMLInputElement>) {
    addFiles(event.target.files);
    event.target.value = "";
  }

  const phoneValid = isValidColombianMobile(phoneInput);
  const readyFiles = files.filter((entry) => entry.uploadId);
  const hasBlockingErrors = files.some((entry) => entry.uploadError);
  const canSubmit =
    readyFiles.length > 0 &&
    !hasBlockingErrors &&
    !files.some((entry) => entry.uploading) &&
    customerName.trim().length > 0 &&
    phoneValid &&
    !submitting;

  async function handleSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await createPrintJob({
        files: readyFiles.map((entry) => ({
          upload_id: entry.uploadId!,
          copies: entry.copies,
          page_range: entry.pageRange,
          color: entry.color === "color",
          size: entry.size,
          duplex: entry.duplex,
        })),
        payment_method: paymentMethod,
        customer_name: customerName,
        customer_phone: normalizePhone(phoneInput),
      });
      if (paymentMethod === "online" && response.checkout_url) {
        const token = extractCheckoutToken(response.checkout_url);
        if (token) {
          navigate(`/pago/${token}`);
          return;
        }
      }
      setResult(response);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "No pudimos crear el pedido de impresión.");
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div className="container mt-6 mb-6">
        <ConfirmationTicket
          trackingCode={result.tracking_code}
          amountCop={result.amount}
          pickupCode={result.pickup_code}
          note="Muestra el código de retiro en el mostrador cuando tu pedido esté listo."
        />
      </div>
    );
  }

  return (
    <div className="container mt-6 mb-6">
      <PageHeader title="Imprime tus documentos" subtitle="Sube tus archivos, elige cómo imprimirlos y ve el precio antes de pagar." />

      <div
        className={`dropzone mt-4${dragActive ? " dropzone--active" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
      >
        <p>Arrastra tus archivos aquí o</p>
        <label className="btn btn-secondary">
          Elegir archivos
          <input
            type="file"
            multiple
            accept=".pdf,.docx,.jpg,.jpeg,.png"
            onChange={handlePick}
            style={{ display: "none" }}
          />
        </label>
        <p className="muted mt-2">PDF, Word, JPG o PNG. Hasta 25 MB por archivo.</p>
      </div>

      {whatsapp && (
        <p className="muted mt-3 text-center">
          ¿Prefieres WhatsApp? Envíanos el archivo y lo dejamos listo.{" "}
          <a
            className="btn btn-ghost btn-sm"
            href={whatsappLink(whatsapp, "Hola, quiero imprimir un archivo.")}
            target="_blank"
            rel="noopener noreferrer"
          >
            Enviar por WhatsApp
          </a>
        </p>
      )}

      <div className="stack mt-4">
        {files.map((entry) => {
          const rangeCheck =
            entry.totalPages && !entry.uploading
              ? validatePageRange(entry.pageRange, entry.totalPages)
              : { valid: true };
          return (
            <div className="file-row" key={entry.localId}>
              <div className="row-between">
                <strong>{entry.file.name}</strong>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeFile(entry.localId)}>
                  Quitar
                </button>
              </div>
              {entry.uploading && <p className="muted">Subiendo...</p>}
              {entry.uploadError && <ErrorNote message={entry.uploadError} />}
              {!entry.uploading && !entry.uploadError && (
                <>
                  <p className="muted">
                    {entry.totalPages ? `${entry.totalPages} páginas` : "El precio se confirma al validar el archivo"}
                  </p>
                  <div className="file-row__grid">
                    <div className="form-row">
                      <span className="label" id={`copies-${entry.localId}`}>Copias</span>
                      <div className="stepper" role="group" aria-labelledby={`copies-${entry.localId}`}>
                        <button
                          type="button"
                          aria-label="Quitar una copia"
                          disabled={entry.copies <= 1}
                          onClick={() => updateFile(entry.localId, { copies: Math.max(1, entry.copies - 1) })}
                        >
                          -
                        </button>
                        <output aria-live="polite">{entry.copies}</output>
                        <button
                          type="button"
                          aria-label="Agregar una copia"
                          disabled={entry.copies >= 99}
                          onClick={() => updateFile(entry.localId, { copies: Math.min(99, entry.copies + 1) })}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="form-row">
                      <label htmlFor={`range-${entry.localId}`}>Páginas (vacío = todas)</label>
                      <input
                        id={`range-${entry.localId}`}
                        className={`field${!rangeCheck.valid ? " field--invalid" : ""}`}
                        placeholder="1-3,5"
                        value={entry.pageRange}
                        onChange={(event) => updateFile(entry.localId, { pageRange: event.target.value })}
                      />
                      {!rangeCheck.valid && <span className="field-error">{rangeCheck.error}</span>}
                    </div>
                    <div className="form-row">
                      <label htmlFor={`size-${entry.localId}`}>Tamaño</label>
                      <select
                        id={`size-${entry.localId}`}
                        className="field"
                        value={entry.size}
                        onChange={(event) => updateFile(entry.localId, { size: event.target.value as PrintSize })}
                      >
                        <option value="carta">Carta</option>
                        <option value="oficio">Oficio</option>
                      </select>
                    </div>
                    <div className="form-row">
                      <span className="label" id={`ink-${entry.localId}`}>Tinta</span>
                      <div className="row" role="group" aria-labelledby={`ink-${entry.localId}`}>
                        <button
                          type="button"
                          className={`btn btn-sm ${entry.color === "bw" ? "btn-primary" : "btn-secondary"}`}
                          aria-pressed={entry.color === "bw"}
                          onClick={() => updateFile(entry.localId, { color: "bw" })}
                        >
                          Blanco y negro
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${entry.color === "color" ? "btn-primary" : "btn-secondary"}`}
                          aria-pressed={entry.color === "color"}
                          onClick={() => updateFile(entry.localId, { color: "color" })}
                        >
                          Color
                        </button>
                      </div>
                    </div>
                  </div>
                  <label className="row mt-2">
                    <input
                      type="checkbox"
                      checked={entry.duplex}
                      onChange={(event) => updateFile(entry.localId, { duplex: event.target.checked })}
                    />
                    Impreso a doble cara
                  </label>
                </>
              )}
            </div>
          );
        })}
      </div>

      {files.length > 0 && (
        <div className="card mt-4">
          <h3>Cotización</h3>
          {quoting && <p className="muted">Calculando...</p>}
          {!quoting && quote && (
            <>
              <p className="total-line" aria-live="polite">
                <span>Total</span>
                <Money amountCop={quote.total} />
              </p>
              {quote.estimated && <p className="muted">Estimado: el precio de los archivos Word se confirma al validarlos en la tienda.</p>}
            </>
          )}
          <div className="form-row mt-4">
            <label htmlFor="printName">Tu nombre</label>
            <input
              id="printName"
              className="field"
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
            />
          </div>
          <div className="form-row">
            <label htmlFor="printPhone">Tu celular</label>
            <input
              id="printPhone"
              className={`field${phoneInput && !phoneValid ? " field--invalid" : ""}`}
              inputMode="numeric"
              value={formatPhoneInput(phoneInput)}
              onChange={(event) => setPhoneInput(event.target.value)}
            />
          </div>
          <div className="form-row">
            <label>Cómo pagas</label>
            <div className="row">
              <button
                type="button"
                className={`btn ${paymentMethod === "store" ? "btn-primary" : "btn-secondary"}`}
                aria-pressed={paymentMethod === "store"}
                onClick={() => setPaymentMethod("store")}
              >
                En la tienda
              </button>
              {onlineEnabled && (
                <button
                  type="button"
                  className={`btn ${paymentMethod === "online" ? "btn-primary" : "btn-secondary"}`}
                  aria-pressed={paymentMethod === "online"}
                  onClick={() => setPaymentMethod("online")}
                >
                  En línea
                </button>
              )}
            </div>
          </div>
          {submitError && <ErrorNote message={submitError} />}
          <button type="button" className="btn btn-primary btn-block mt-4" disabled={!canSubmit} onClick={handleSubmit}>
            {submitting ? "Enviando" : "Enviar a imprimir"}
          </button>
        </div>
      )}
    </div>
  );
}
