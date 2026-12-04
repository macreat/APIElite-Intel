import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Camera, FileText, MessageCircle, ScanBarcode, UploadCloud } from "lucide-react";
import { extractCheckoutToken } from "../../lib/checkoutToken";
import {
  createPrintJob,
  createWhatsAppIntent,
  listPrintRates,
  quotePrintJob,
  requestUploadTicket,
  UPLOAD_MESSAGES,
  uploadFileBytes,
} from "../../api/printJobs";
import type {
  CreateOrderResponse,
  PaymentMethod,
  PrintColor,
  PrintPaper,
  PrintRate,
  PrintSize,
  PrintType,
  QuoteResponse,
} from "../../api/types";
import { ApiError } from "../../api/client";
import { validatePageRange } from "../../lib/pageRange";
import { isValidColombianMobile, formatPhoneInput, normalizePhone } from "../../lib/phone";
import { formatCOP } from "../../lib/money";
import { Money } from "../../components/ui/Money";
import { ErrorNote } from "../../components/ui/Feedback";
import { ConfirmationTicket } from "../../components/ui/ConfirmationTicket";
import { PageHeader } from "../../components/ui/PageHeader";
import { PaymentPicker } from "../../components/ui/PaymentPicker";
import { depositFor, effectivePayment, requiresPrepayment } from "../../lib/payments";
import { usePaymentMethods } from "../../hooks/useOnlinePayments";
import { useStoreContact } from "../../hooks/useStoreContact";
import { whatsappLink } from "../../lib/whatsapp";
import { trackEvent } from "../../lib/analytics";
import { useAuth } from "../../state/AuthContext";
import { BonusField, type AppliedBonus } from "../../components/ui/BonusField";
import { bonusDiscount } from "../../lib/bonus";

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
  printType: PrintType;
  paper: PrintPaper;
}

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ACCEPTED = /\.(pdf|docx|jpe?g|png)$/i;

/** What is wrong with a file before sending it, in the customer's words; null when it is fine. */
function checkFile(file: File): string | null {
  if (file.size === 0) return "El archivo está vacío. Vuelve a guardarlo y elígelo de nuevo.";
  if (file.size > MAX_FILE_BYTES) return UPLOAD_MESSAGES.tooLarge;
  if (/\.doc$/i.test(file.name)) return "Ese es un Word antiguo (.doc). Guárdalo como PDF o .docx, o envíalo por WhatsApp.";
  if (/\.(heic|heif)$/i.test(file.name)) return "Esa foto está en formato HEIC. Compártela como JPG o envíala por WhatsApp.";
  if (!ACCEPTED.test(file.name) && !/^(image\/(jpeg|png)|application\/pdf)$/.test(file.type)) {
    return "Recibimos PDF, Word (.docx), JPG o PNG. Guarda tu archivo en uno de esos formatos o envíalo por WhatsApp.";
  }
  return null;
}

interface TypeInfo {
  type: PrintType;
  title: string;
  use: string;
  icon: typeof FileText;
  /** The cheapest rate of the type, for the "desde" hint. */
  rateKeys: string[];
}

const PRINT_TYPES: TypeInfo[] = [
  {
    type: "laser",
    title: "Láser",
    use: "Recibos, facturas y códigos de barras nítidos que los lectores leen a la primera.",
    icon: ScanBarcode,
    rateKeys: ["laser_bw_carta", "laser_color_carta"],
  },
  {
    type: "normal",
    title: "Normal",
    use: "Tareas, documentos y guías del día a día, en blanco y negro o color.",
    icon: FileText,
    rateKeys: ["bw_carta", "color_carta"],
  },
  {
    type: "photo",
    title: "Fotográfica",
    use: "Tus fotos en papel fotográfico brillante, 10x15 o tamaño carta.",
    icon: Camera,
    rateKeys: ["photo_10x15", "photo_carta"],
  },
];

const SIZES: Record<PrintType, Array<{ value: PrintSize; label: string }>> = {
  laser: [
    { value: "carta", label: "Carta" },
    { value: "oficio", label: "Oficio" },
  ],
  normal: [
    { value: "carta", label: "Carta" },
    { value: "oficio", label: "Oficio" },
  ],
  photo: [
    { value: "10x15", label: "10x15 cm" },
    { value: "carta", label: "Carta" },
  ],
};

const ALLOWED_PAYMENTS: PaymentMethod[] = ["store", "transfer", "online"];

function newLocalId(): string {
  return `f-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function typeLabel(type: PrintType): string {
  return PRINT_TYPES.find((t) => t.type === type)?.title ?? type;
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  id,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  id: string;
}) {
  return (
    <div className="form-row">
      <span className="label" id={id}>
        {label}
      </span>
      <div className="row" role="group" aria-labelledby={id}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`btn btn-sm ${value === option.value ? "btn-primary" : "btn-secondary"}`}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const INK_OPTIONS: Array<{ value: PrintColor; label: string }> = [
  { value: "bw", label: "Blanco y negro" },
  { value: "color", label: "Color" },
];
const PAPER_OPTIONS: Array<{ value: PrintPaper; label: string }> = [
  { value: "bond", label: "Bond" },
  { value: "opalina", label: "Opalina" },
];

export function Impresiones() {
  const methods = usePaymentMethods();
  const { whatsapp } = useStoreContact();
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // "Hacer un pedido" opens /impresiones?tipo=normal&tinta=color: what most people ask for.
  const [searchParams] = useSearchParams();
  const linkedType = searchParams.get("tipo");
  const linkedInk = searchParams.get("tinta");

  const [rates, setRates] = useState<PrintRate[]>([]);
  const [printType, setPrintType] = useState<PrintType | null>(
    linkedType === "laser" || linkedType === "normal" || linkedType === "photo" ? linkedType : null,
  );
  const [defaultColor, setDefaultColor] = useState<PrintColor>(linkedInk === "color" ? "color" : "bw");
  const [defaultPaper, setDefaultPaper] = useState<PrintPaper>("bond");
  const [defaultPhotoSize, setDefaultPhotoSize] = useState<PrintSize>("10x15");

  const [files, setFiles] = useState<FileEntry[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [bonus, setBonus] = useState<AppliedBonus | null>(null);
  const discount = bonus ? bonusDiscount(quote?.total ?? null, bonus.percent) : 0;
  const quoteTotal = quote ? quote.total - discount : null;

  const [customerName, setCustomerName] = useState(user?.name ?? "");
  const [phoneInput, setPhoneInput] = useState(user?.phone ?? "");
  const [paymentChoice, setPaymentChoice] = useState<PaymentMethod | null>(null);
  const [deposit, setDeposit] = useState(false);
  const paymentMethod = effectivePayment(paymentChoice, methods, ALLOWED_PAYMENTS, false, quoteTotal);
  const depositOn = paymentMethod === "transfer" && deposit && requiresPrepayment(methods, quoteTotal);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateOrderResponse | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    listPrintRates().then(setRates).catch(() => setRates([]));
  }, []);

  const fromPrice = useMemo(() => {
    const byKey = new Map(rates.map((rate) => [rate.key, rate.price_cop]));
    const out: Partial<Record<PrintType, number>> = {};
    for (const info of PRINT_TYPES) {
      const prices = info.rateKeys.map((key) => byKey.get(key)).filter((v): v is number => v !== undefined);
      if (prices.length) out[info.type] = Math.min(...prices);
    }
    return out;
  }, [rates]);

  function chooseType(type: PrintType) {
    setPrintType(type);
    // Files already added follow the new type, with sizes valid for it.
    setFiles((current) =>
      current.map((entry) => ({
        ...entry,
        printType: type,
        size: SIZES[type].some((s) => s.value === entry.size) ? entry.size : SIZES[type][0].value,
        color: type === "photo" ? "color" : entry.color,
        duplex: type === "photo" ? false : entry.duplex,
        paper: type === "laser" ? entry.paper : "bond",
      })),
    );
  }

  async function addFiles(selected: FileList | null) {
    if (!selected || !printType) return;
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
        color: printType === "photo" ? "color" : defaultColor,
        size: printType === "photo" ? defaultPhotoSize : "carta",
        duplex: false,
        printType,
        paper: printType === "laser" ? defaultPaper : "bond",
      };
      const problem = checkFile(file);
      setFiles((current) => [...current, problem ? { ...entry, uploading: false, uploadError: problem } : entry]);
      if (!problem) await upload(localId, file);
    }
  }

  async function upload(localId: string, file: File) {
    try {
      const ticket = await requestUploadTicket(file);
      const uploaded = await uploadFileBytes(ticket.upload_url, file);
      setFiles((current) =>
        current.map((item) =>
          item.localId === localId
            ? { ...item, uploadId: uploaded.upload_id, totalPages: uploaded.pages, estimated: uploaded.pages === null, uploading: false }
            : item,
        ),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : UPLOAD_MESSAGES.failed;
      setFiles((current) =>
        current.map((item) => (item.localId === localId ? { ...item, uploading: false, uploadError: message } : item)),
      );
    }
  }

  function retryFile(entry: FileEntry) {
    updateFile(entry.localId, { uploading: true, uploadError: null });
    void upload(entry.localId, entry.file);
  }

  function updateFile(localId: string, patch: Partial<FileEntry>) {
    setFiles((current) => current.map((item) => (item.localId === localId ? { ...item, ...patch } : item)));
  }

  function removeFile(localId: string) {
    setFiles((current) => current.filter((item) => item.localId !== localId));
  }

  const toPayloadFile = (entry: FileEntry) => ({
    upload_id: entry.uploadId!,
    copies: entry.copies,
    page_range: entry.pageRange,
    color: entry.printType === "photo" ? true : entry.color === "color",
    size: entry.size,
    duplex: entry.printType === "photo" ? false : entry.duplex,
    print_type: entry.printType,
    paper: entry.printType === "laser" ? entry.paper : ("bond" as PrintPaper),
  });

  const runQuote = useCallback((entries: FileEntry[]) => {
    const ready = entries.filter((entry) => entry.uploadId);
    if (ready.length === 0) {
      setQuote(null);
      return;
    }
    setQuoting(true);
    setQuoteError(null);
    quotePrintJob({ files: ready.map(toPayloadFile), payment_method: "store", customer_name: "", customer_phone: "" })
      .then(setQuote)
      .catch((err) => {
        setQuote(null);
        setQuoteError(err instanceof ApiError ? err.message : "No pudimos calcular el precio.");
      })
      .finally(() => setQuoting(false));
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
    void addFiles(event.dataTransfer.files);
  }

  function handlePick(event: ChangeEvent<HTMLInputElement>) {
    void addFiles(event.target.files);
    event.target.value = "";
  }

  /** Opens the chat at once (popup blockers need it inside the click) and fills it once the reference is ready. */
  async function sendByWhatsApp() {
    if (!printType || !whatsapp) return;
    const chat = window.open("", "_blank");
    if (chat) chat.opener = null;
    trackEvent("whatsapp_print", printType);
    let url: string;
    try {
      const intent = await createWhatsAppIntent({
        print_type: printType,
        color: printType === "photo" ? true : defaultColor === "color",
        paper: printType === "laser" ? defaultPaper : "bond",
        customer_name: customerName.trim() || undefined,
      });
      url = whatsappLink(intent.whatsapp ?? whatsapp, intent.message);
    } catch {
      // The reference is a nicety: the chat still opens with the type the customer chose.
      url = whatsappLink(whatsapp, `Hola Elite Intel, quiero imprimir este documento. Impresión ${typeLabel(printType).toLowerCase()}.`);
    }
    if (chat) chat.location.href = url;
    else window.location.href = url;
  }

  // The phone is optional: without it the order still goes through, only without WhatsApp/SMS notices.
  const phoneEmpty = phoneInput.replace(/\D/g, "").length === 0;
  const phoneValid = phoneEmpty || isValidColombianMobile(phoneInput);
  const readyFiles = files.filter((entry) => entry.uploadId);
  const hasBlockingErrors = files.some((entry) => entry.uploadError);
  const canSubmit =
    readyFiles.length > 0 &&
    !hasBlockingErrors &&
    !quoteError &&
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
        files: readyFiles.map(toPayloadFile),
        payment_method: paymentMethod,
        customer_name: customerName,
        customer_phone: phoneEmpty ? null : normalizePhone(phoneInput),
        deposit: depositOn,
        bonus_code: bonus && !bonus.automatic ? bonus.code : null,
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
          transfer={result.status === "AWAITING_PAYMENT" && paymentMethod === "transfer" ? methods.transfer : null}
          amountDueCop={result.amount && depositOn ? depositFor(methods, result.amount) : result.amount}
        />
      </div>
    );
  }

  return (
    <div className="container mt-6 mb-6">
      <PageHeader
        title="Imprime tus documentos"
        subtitle="Elige el tipo de impresión, sube tus archivos o mándalos por WhatsApp, y ve el precio antes de pagar."
      />

      <section className="mt-4" aria-labelledby="print-type-title">
        <h2 id="print-type-title" className="section-title">
          1. ¿Qué tipo de impresión necesitas?
        </h2>
        <div className="print-types mt-3" role="radiogroup" aria-labelledby="print-type-title">
          {PRINT_TYPES.map(({ type, title, use, icon: Icon }) => {
            const selected = printType === type;
            return (
              <label key={type} className={`print-type${selected ? " print-type--selected" : ""}`}>
                <input type="radio" name="print-type" className="sr-only" checked={selected} onChange={() => chooseType(type)} />
                <span className="icon-badge" aria-hidden="true">
                  <Icon />
                </span>
                <strong>{title}</strong>
                <span className="muted">{use}</span>
                {fromPrice[type] !== undefined && (
                  <span className="print-type__price">desde {formatCOP(fromPrice[type]!)} por página</span>
                )}
              </label>
            );
          })}
        </div>

        {printType && (
          <div className="card mt-3 print-defaults">
            {printType !== "photo" && (
              <Segmented id="default-ink" label="Tinta" value={defaultColor} options={INK_OPTIONS} onChange={(value) => {
                setDefaultColor(value);
                setFiles((current) => current.map((entry) => ({ ...entry, color: value })));
              }} />
            )}
            {printType === "laser" && (
              <Segmented id="default-paper" label="Papel" value={defaultPaper} options={PAPER_OPTIONS} onChange={(value) => {
                setDefaultPaper(value);
                setFiles((current) => current.map((entry) => ({ ...entry, paper: value })));
              }} />
            )}
            {printType === "photo" && (
              <Segmented id="default-photo-size" label="Tamaño" value={defaultPhotoSize} options={SIZES.photo} onChange={(value) => {
                setDefaultPhotoSize(value);
                setFiles((current) => current.map((entry) => ({ ...entry, size: value })));
              }} />
            )}
            {printType === "laser" && (
              <p className="muted">La opalina es una cartulina blanca y firme, ideal para recibos que se guardan y certificados.</p>
            )}
          </div>
        )}
      </section>

      <section className="mt-6" aria-labelledby="print-files-title">
        <h2 id="print-files-title" className="section-title">
          2. Envía tus archivos
        </h2>
        <div
          className={`dropzone mt-3${dragActive ? " dropzone--active" : ""}${printType ? "" : " dropzone--locked"}`}
          onDragOver={(event) => {
            event.preventDefault();
            if (printType) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        >
          <UploadCloud className="dropzone__icon" aria-hidden="true" />
          <p>
            <strong>{printType ? "Arrastra tus archivos aquí" : "Primero elige el tipo de impresión"}</strong>
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!printType}
            onClick={() => fileInputRef.current?.click()}
          >
            Elegir archivos
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.jpg,.jpeg,.png"
            onChange={handlePick}
            hidden
          />
          <p className="muted mt-2">PDF, Word, JPG o PNG. Hasta 25 MB por archivo.</p>
        </div>

        {whatsapp && (
          <div className="whatsapp-send mt-3">
            <button type="button" className="btn btn-whatsapp btn-block" disabled={!printType} onClick={sendByWhatsApp}>
              <MessageCircle aria-hidden="true" />
              Enviar por WhatsApp
            </button>
            <p className="muted text-center">
              {printType
                ? `Abrimos el chat de la tienda con tu pedido de impresión ${typeLabel(printType).toLowerCase()} y una referencia. Solo adjunta el archivo.`
                : "Elige el tipo de impresión y te abrimos el chat de la tienda."}
            </p>
          </div>
        )}
      </section>

      <div className="stack mt-4">
        {files.map((entry) => {
          const rangeCheck =
            entry.totalPages && !entry.uploading ? validatePageRange(entry.pageRange, entry.totalPages) : { valid: true };
          return (
            <div className="file-row" key={entry.localId}>
              <div className="row-between">
                <strong className="file-row__name">{entry.file.name}</strong>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeFile(entry.localId)}>
                  Quitar
                </button>
              </div>
              {entry.uploading && <p className="muted">Subiendo...</p>}
              {entry.uploadError && (
                <div className="file-row__error">
                  <ErrorNote message={entry.uploadError} />
                  {checkFile(entry.file) === null && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => retryFile(entry)}>
                      Reintentar
                    </button>
                  )}
                </div>
              )}
              {!entry.uploading && !entry.uploadError && (
                <>
                  <p className="muted">
                    {typeLabel(entry.printType)} ·{" "}
                    {entry.totalPages ? `${entry.totalPages} páginas` : "El precio se confirma al validar el archivo"}
                  </p>
                  <div className="file-row__grid">
                    <div className="form-row">
                      <span className="label" id={`copies-${entry.localId}`}>
                        Copias
                      </span>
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
                        {SIZES[entry.printType].map((size) => (
                          <option key={size.value} value={size.value}>
                            {size.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {entry.printType !== "photo" && (
                      <Segmented
                        id={`ink-${entry.localId}`}
                        label="Tinta"
                        value={entry.color}
                        options={INK_OPTIONS}
                        onChange={(value) => updateFile(entry.localId, { color: value })}
                      />
                    )}
                    {entry.printType === "laser" && (
                      <Segmented
                        id={`paper-${entry.localId}`}
                        label="Papel"
                        value={entry.paper}
                        options={PAPER_OPTIONS}
                        onChange={(value) => updateFile(entry.localId, { paper: value })}
                      />
                    )}
                  </div>
                  {entry.printType !== "photo" && (
                    <label className="row mt-2">
                      <input
                        type="checkbox"
                        checked={entry.duplex}
                        onChange={(event) => updateFile(entry.localId, { duplex: event.target.checked })}
                      />
                      Impreso a doble cara
                    </label>
                  )}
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
          {!quoting && quoteError && <ErrorNote message={quoteError} />}
          {!quoting && quote && (
            <>
              <BonusField service="print" totalCop={quote.total} value={bonus} onChange={setBonus} />
              <p className="total-line mt-3" aria-live="polite">
                <span>Total</span>
                <span>
                  {discount > 0 && (
                    <s className="muted small total-line__before">
                      <Money amountCop={quote.total} />
                    </s>
                  )}
                  <Money amountCop={quote.total - discount} />
                </span>
              </p>
              {quote.estimated && (
                <p className="muted">Estimado: el precio de los archivos sin conteo de páginas (Word, o un PDF que no pudimos abrir) se confirma al validarlos en la tienda.</p>
              )}
            </>
          )}
          <div className="form-row mt-4">
            <label htmlFor="printName">Tu nombre</label>
            <input id="printName" className="field" value={customerName} onChange={(event) => setCustomerName(event.target.value)} />
          </div>
          <div className="form-row">
            <label htmlFor="printPhone">Tu celular (opcional)</label>
            <input
              id="printPhone"
              className={`field${!phoneValid ? " field--invalid" : ""}`}
              inputMode="numeric"
              aria-describedby="printPhoneHint"
              value={formatPhoneInput(phoneInput)}
              onChange={(event) => setPhoneInput(event.target.value)}
            />
            <span id="printPhoneHint" className={!phoneValid ? "field-error" : "muted small"}>
              {!phoneValid
                ? "Revisa el número: un celular de Colombia tiene 10 dígitos y empieza por 3."
                : "Si lo dejas, te avisamos por WhatsApp cuando esté listo."}
            </span>
          </div>
          <div className="form-row">
            <span className="label">Cómo pagas</span>
            <PaymentPicker
              value={paymentMethod}
              onChange={setPaymentChoice}
              methods={methods}
              allowed={ALLOWED_PAYMENTS}
              amountCop={quoteTotal}
              deposit={deposit}
              onDepositChange={setDeposit}
            />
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
