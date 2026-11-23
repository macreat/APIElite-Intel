import { useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ClipboardList,
  FileBadge,
  Gift,
  Globe,
  HandCoins,
  IdCard,
  Landmark,
  MapPin,
  MessageCircle,
  PiggyBank,
  Receipt,
  ShieldCheck,
  Smartphone,
  Tv,
  Wifi,
  X,
} from "lucide-react";
import { listBemovilServices, requestBemovilService } from "../../api/bemovil";
import type { BemovilCategory, CreateOrderResponse, PaymentMethod } from "../../api/types";
import { ApiError } from "../../api/client";
import { clearIdempotencyKey } from "../../api/idempotency";
import { formatCOP } from "../../lib/money";
import { formatPhoneInput, isValidColombianMobile, normalizePhone } from "../../lib/phone";
import { whatsappLink } from "../../lib/whatsapp";
import { trackEvent } from "../../lib/analytics";
import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { ConfirmationTicket } from "../../components/ui/ConfirmationTicket";
import { PaymentPicker } from "../../components/ui/PaymentPicker";
import { depositFor, effectivePayment, requiresPrepayment } from "../../lib/payments";
import { usePaymentMethods } from "../../hooks/useOnlinePayments";
import { useStoreInfo } from "../../hooks/useStoreInfo";
import { useAuth } from "../../state/AuthContext";

const ICONS: Record<string, ComponentType<{ "aria-hidden"?: boolean }>> = {
  smartphone: Smartphone,
  wifi: Wifi,
  tv: Tv,
  gift: Gift,
  "shield-check": ShieldCheck,
  receipt: Receipt,
  landmark: Landmark,
  "id-card": IdCard,
  "file-badge": FileBadge,
  "clipboard-list": ClipboardList,
  globe: Globe,
  "piggy-bank": PiggyBank,
  "hand-coins": HandCoins,
};

const PREPAID: PaymentMethod[] = ["transfer", "store", "cod"];
const QUOTED: PaymentMethod[] = ["store", "cod"];

function ServiceIcon({ name }: { name: string }) {
  const Icon = ICONS[name] ?? Receipt;
  return <Icon aria-hidden />;
}

function modeNote(category: BemovilCategory): string {
  switch (category.mode) {
    case "fixed":
      return "Tarifa oficial";
    case "customer":
      return "Tú indicas el valor";
    case "quote":
      return "Te cotizamos por WhatsApp";
    case "in_store":
      return "En la tienda";
    default:
      return "En línea";
  }
}

function RequestForm({ category, onDone }: { category: BemovilCategory; onDone: (order: CreateOrderResponse, method: PaymentMethod, amountDue: number) => void }) {
  const methods = usePaymentMethods();
  const { user } = useAuth();
  const quoted = category.mode === "quote";
  const allowed = quoted ? QUOTED : PREPAID;
  const [productId, setProductId] = useState(category.products[0]?.id ?? "");
  const [reference, setReference] = useState("");
  const [details, setDetails] = useState("");
  const [amount, setAmount] = useState("");
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [paymentChoice, setPaymentChoice] = useState<PaymentMethod | null>(null);
  const [deposit, setDeposit] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = `bemovil-${category.id}`;

  const product = category.products.find((p) => p.id === productId);
  const amountValue = Number(amount.replace(/\D/g, "")) || 0;
  const orderAmount = category.mode === "fixed" ? (product?.price_cop ?? 0) : category.mode === "customer" ? amountValue : 0;
  const paymentMethod = effectivePayment(paymentChoice, methods, allowed, quoted, orderAmount);
  const depositOn = paymentMethod === "transfer" && deposit && requiresPrepayment(methods, orderAmount);
  const phoneValid = isValidColombianMobile(phone);
  const needsReference = !category.reference_optional;
  const amountValid = category.mode !== "customer" || (amountValue >= 1000 && amountValue <= 5_000_000);
  const canSubmit = Boolean(product) && (!needsReference || reference.trim()) && amountValid && name.trim().length >= 2 && phoneValid && !working;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setWorking(true);
    setError(null);
    try {
      const order = await requestBemovilService(
        {
          category_id: category.id,
          product_id: productId,
          reference: reference.trim(),
          details: details.trim() || undefined,
          amount_cop: category.mode === "customer" ? amountValue : undefined,
          customer_name: name.trim(),
          customer_phone: normalizePhone(phone),
          payment_method: paymentMethod,
          deposit: depositOn,
        },
        formId,
      );
      clearIdempotencyKey(formId);
      trackEvent("bemovil_service", category.id);
      onDone(order, paymentMethod, depositOn && order.amount ? depositFor(methods, order.amount) : order.amount);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No pudimos enviar tu solicitud. Intenta de nuevo.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit} noValidate>
      {category.products.length > 1 && (
        <div className="form-row">
          <label htmlFor="svc-product">Servicio</label>
          <select id="svc-product" className="field" value={productId} onChange={(event) => setProductId(event.target.value)}>
            {category.products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.price_cop ? ` · ${formatCOP(p.price_cop)}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}
      {category.products.length === 1 && <p className="muted">{category.products[0].name}</p>}
      {product?.price_cop && (
        <p className="total-line">
          <span>Tarifa</span>
          <strong>{formatCOP(product.price_cop)}</strong>
        </p>
      )}
      {category.reference_label && (
        <div className="form-row">
          <label htmlFor="svc-reference">{category.reference_label}</label>
          <input
            id="svc-reference"
            className="field"
            value={reference}
            placeholder={category.reference_placeholder}
            maxLength={200}
            onChange={(event) => setReference(event.target.value)}
          />
        </div>
      )}
      {category.mode === "customer" && (
        <div className="form-row">
          <label htmlFor="svc-amount">Valor a pagar (COP)</label>
          <input
            id="svc-amount"
            className={`field${amount && !amountValid ? " field--invalid" : ""}`}
            inputMode="numeric"
            placeholder="Ej. 50.000"
            value={amountValue ? amountValue.toLocaleString("es-CO") : ""}
            onChange={(event) => setAmount(event.target.value)}
          />
          {amount && !amountValid && <span className="field-error">Entre $1.000 y $5.000.000.</span>}
        </div>
      )}
      <div className="form-row">
        <label htmlFor="svc-details">Detalle (opcional)</label>
        <input id="svc-details" className="field" maxLength={500} value={details} onChange={(event) => setDetails(event.target.value)} />
      </div>
      <div className="form-row">
        <label htmlFor="svc-name">Tu nombre</label>
        <input id="svc-name" className="field" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className="form-row">
        <label htmlFor="svc-phone">Tu celular (te avisamos por WhatsApp)</label>
        <input
          id="svc-phone"
          className={`field${phone && !phoneValid ? " field--invalid" : ""}`}
          inputMode="numeric"
          autoComplete="tel-national"
          value={formatPhoneInput(phone)}
          onChange={(event) => setPhone(event.target.value)}
        />
      </div>
      <div className="form-row">
        <span className="label">Cómo pagas</span>
        <PaymentPicker
          value={paymentMethod}
          onChange={setPaymentChoice}
          methods={methods}
          allowed={allowed}
          quoted={quoted}
          name={`pay-${category.id}`}
          codHint="Pagas en efectivo cuando el trámite esté listo."
          amountCop={orderAmount}
          deposit={deposit}
          onDepositChange={setDeposit}
        />
      </div>
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn btn-primary btn-block" disabled={!canSubmit}>
        {working ? "Enviando" : "Solicitar"}
      </button>
    </form>
  );
}

function ServiceDetail({ category, onClose }: { category: BemovilCategory; onClose: () => void }) {
  const info = useStoreInfo();
  const methods = usePaymentMethods();
  const [result, setResult] = useState<{ order: CreateOrderResponse; method: PaymentMethod; amountDue: number } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="drawer svc-drawer" role="dialog" aria-modal="true" aria-labelledby="svc-title">
        <div className="row-between">
          <h2 id="svc-title" className="svc-drawer__title">
            <span className="icon-badge" aria-hidden="true">
              <ServiceIcon name={category.icon} />
            </span>
            {category.name}
          </h2>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X aria-hidden="true" />
          </button>
        </div>
        <p className="muted mt-2">{category.summary}</p>

        {result ? (
          <div className="mt-4">
            <ConfirmationTicket
              trackingCode={result.order.tracking_code}
              amountCop={result.order.amount}
              transfer={result.order.status === "AWAITING_PAYMENT" && result.method === "transfer" ? methods.transfer : null}
              amountDueCop={result.amountDue}
              note={result.order.amount === 0 ? "Te enviamos el valor por WhatsApp para que lo apruebes." : undefined}
            />
          </div>
        ) : (
          <>
            <h3 className="mt-5">Cómo funciona</h3>
            <ol className="svc-steps">
              {category.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>

            {category.mode === "link" && category.link && (
              <Link to={category.link} className="btn btn-primary btn-block mt-4">
                Empezar <ArrowRight aria-hidden="true" />
              </Link>
            )}

            {category.mode === "in_store" && (
              <div className="card mt-4 stack">
                <p>
                  <MapPin aria-hidden="true" className="inline-icon" /> {info?.address ?? "Cra 32 # 10-48, Barrio La Aurora, Pasto, Nariño"}
                </p>
                <p className="muted">{info?.hours}</p>
                {info?.whatsapp && (
                  <a
                    className="btn btn-whatsapp btn-block"
                    href={whatsappLink(info.whatsapp, `Hola Elite Intel, quiero hacer un ${category.name.toLowerCase()}.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent("whatsapp_contact", category.id)}
                  >
                    <MessageCircle aria-hidden="true" /> Pregunta por WhatsApp
                  </a>
                )}
              </div>
            )}

            {(category.mode === "fixed" || category.mode === "customer" || category.mode === "quote") && (
              <div className="mt-4">
                <h3>Solicítalo aquí</h3>
                <RequestForm category={category} onDone={(order, method, amountDue) => setResult({ order, method, amountDue })} />
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

export function Servicios() {
  const [categories, setCategories] = useState<BemovilCategory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const openId = searchParams.get("servicio");

  useEffect(() => {
    listBemovilServices()
      .then((data) => setCategories(data.categories))
      .catch(() => setError("No pudimos cargar los servicios. Intenta de nuevo."));
  }, []);

  const open = useMemo(() => categories.find((c) => c.id === openId) ?? null, [categories, openId]);

  function select(id: string | null) {
    const next = new URLSearchParams(searchParams);
    if (id) next.set("servicio", id);
    else next.delete("servicio");
    setSearchParams(next, { replace: !id });
    if (id) trackEvent("bemovil_service", `ver:${id}`);
  }

  return (
    <div className="container container--site mt-6 mb-6">
      <PageHeader
        title="Conoce todos nuestros servicios Bemóvil"
        subtitle="Recargas, paquetes, SOAT, facturas, Registraduría, pines y más. Pídelos desde aquí y te avisamos por WhatsApp."
      />
      {error && <ErrorNote message={error} />}
      {!error && categories.length === 0 && <Spinner label="Cargando servicios" />}
      <div className="svc-grid mt-4">
        {categories.map((category) => (
          <button key={category.id} type="button" className="svc-card" onClick={() => select(category.id)}>
            <span className="icon-badge" aria-hidden="true">
              <ServiceIcon name={category.icon} />
            </span>
            <strong>{category.name}</strong>
            <span className="muted">{category.summary}</span>
            <span className="svc-card__foot">
              {modeNote(category)} <ArrowRight aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
      {open && <ServiceDetail key={open.id} category={open} onClose={() => select(null)} />}
    </div>
  );
}
