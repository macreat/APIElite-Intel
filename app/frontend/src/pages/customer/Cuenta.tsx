import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { changePassword, login as loginRequest, register, requestOtp, updateMe, verifyOtp } from "../../api/auth";
import { listMyOrders } from "../../api/orders";
import type { OrderSummary } from "../../api/types";
import { ApiError } from "../../api/client";
import { formatPhoneInput, isValidColombianMobile, normalizePhone } from "../../lib/phone";
import { trackEvent } from "../../lib/analytics";
import { StatusChip } from "../../components/ui/StatusChip";
import { Money } from "../../components/ui/Money";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { useAuth } from "../../state/AuthContext";
import { PageHeader } from "../../components/ui/PageHeader";
import { MyBonusCard } from "../../components/ui/MyBonusCard";

const SERVICE_LABELS: Record<string, string> = {
  topup: "Recarga",
  print: "Impresión",
  catalog: "Papelería",
  bemovil: "Trámite Bemóvil",
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MIN_PASSWORD = 10;

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="form-row">
      <label htmlFor={id}>{label}</label>
      <div className="field-with-action">
        <input
          id={id}
          className="field"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          maxLength={72}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          className="icon-btn"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
      {hint && (
        <span id={`${id}-hint`} className="muted small">
          {hint}
        </span>
      )}
    </div>
  );
}

function LoginForm({ onCode }: { onCode: () => void }) {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!identifier.trim() || !password) return;
    setWorking(true);
    setError(null);
    try {
      login(await loginRequest(identifier.trim(), password));
    } catch (err) {
      setError(errorMessage(err, "No pudimos iniciar sesión."));
    } finally {
      setWorking(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} noValidate>
      <div className="form-row">
        <label htmlFor="loginId">Correo o celular</label>
        <input
          id="loginId"
          className="field"
          autoComplete="username"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
        />
      </div>
      <PasswordField id="loginPassword" label="Contraseña" value={password} onChange={setPassword} autoComplete="current-password" />
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn btn-primary btn-block" disabled={working || !identifier.trim() || !password}>
        {working ? "Entrando" : "Iniciar sesión"}
      </button>
      <button type="button" className="btn btn-ghost btn-block" onClick={onCode}>
        Entrar con un código por WhatsApp
      </button>
    </form>
  );
}

function RegisterForm() {
  const { login } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [offers, setOffers] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const phoneValid = isValidColombianMobile(phone);
  const emailValid = EMAIL_RE.test(email.trim());
  const passwordValid = password.length >= MIN_PASSWORD;
  const canSubmit = name.trim().length >= 2 && phoneValid && emailValid && passwordValid && privacy && !working;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setWorking(true);
    setError(null);
    try {
      const tokens = await register({
        name: name.trim(),
        phone: normalizePhone(phone),
        email: email.trim(),
        password,
        accepts_offers: offers,
        accepts_privacy: privacy,
      });
      trackEvent("signup", offers ? "con-ofertas" : "sin-ofertas");
      login(tokens);
    } catch (err) {
      setError(errorMessage(err, "No pudimos crear tu cuenta."));
    } finally {
      setWorking(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} noValidate>
      <div className="form-row">
        <label htmlFor="regName">Nombre</label>
        <input id="regName" className="field" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className="form-row">
        <label htmlFor="regPhone">Celular</label>
        <input
          id="regPhone"
          className={`field${phone && !phoneValid ? " field--invalid" : ""}`}
          inputMode="numeric"
          autoComplete="tel-national"
          value={formatPhoneInput(phone)}
          onChange={(event) => setPhone(event.target.value)}
        />
        {phone && !phoneValid && <span className="field-error">10 dígitos y empieza en 3.</span>}
      </div>
      <div className="form-row">
        <label htmlFor="regEmail">Correo</label>
        <input
          id="regEmail"
          className={`field${email && !emailValid ? " field--invalid" : ""}`}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <PasswordField
        id="regPassword"
        label="Contraseña"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        hint={`Mínimo ${MIN_PASSWORD} caracteres. Una frase fácil de recordar es más segura que una clave corta.`}
      />
      <label className="check-row">
        <input type="checkbox" checked={offers} onChange={(event) => setOffers(event.target.checked)} />
        <span>Quiero recibir ofertas y novedades por WhatsApp, SMS o correo. Puedo cancelarlas cuando quiera.</span>
      </label>
      <label className="check-row">
        <input type="checkbox" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} />
        <span>
          Acepto la <Link to="/privacidad">política de tratamiento de datos</Link>.
        </span>
      </label>
      {error && <ErrorNote message={error} />}
      <button type="submit" className="btn btn-primary btn-block" disabled={!canSubmit}>
        {working ? "Creando tu cuenta" : "Crear cuenta"}
      </button>
    </form>
  );
}

function CodeLogin({ onBack }: { onBack: () => void }) {
  const { login } = useAuth();
  const [phoneInput, setPhoneInput] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [sentBy, setSentBy] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const phoneValid = isValidColombianMobile(phoneInput);

  async function handleRequestOtp() {
    if (!phoneValid) return;
    setWorking(true);
    setError(null);
    try {
      const response = await requestOtp(normalizePhone(phoneInput));
      if (!response.sent) {
        setError("En este momento no podemos enviar códigos. Inicia sesión con tu contraseña.");
        return;
      }
      setOtpSent(true);
      setSentBy(response.channel);
      setDevCode(response.dev_code ?? null);
    } catch (err) {
      setError(errorMessage(err, "No pudimos enviar el código."));
    } finally {
      setWorking(false);
    }
  }

  async function handleVerify() {
    if (code.length !== 6) return;
    setWorking(true);
    setError(null);
    try {
      login(await verifyOtp(normalizePhone(phoneInput), code));
    } catch (err) {
      setError(errorMessage(err, "El código no es válido."));
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="card stack">
      <div className="form-row">
        <label htmlFor="accountPhone">Celular</label>
        <input
          id="accountPhone"
          className={`field${phoneInput && !phoneValid ? " field--invalid" : ""}`}
          inputMode="numeric"
          value={formatPhoneInput(phoneInput)}
          onChange={(event) => setPhoneInput(event.target.value)}
        />
      </div>
      {!otpSent ? (
        <button type="button" className="btn btn-primary" disabled={!phoneValid || working} onClick={handleRequestOtp}>
          Enviar código
        </button>
      ) : (
        <>
          <p className="muted">
            {sentBy === "whatsapp" ? "Te enviamos el código por WhatsApp." : sentBy === "sms" ? "Te enviamos el código por SMS." : ""}
          </p>
          {devCode && <p className="callout">Código de prueba: {devCode}</p>}
          <div className="form-row">
            <label htmlFor="otpCode">Código de 6 dígitos</label>
            <input
              id="otpCode"
              className="field"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </div>
          <button type="button" className="btn btn-primary" disabled={code.length !== 6 || working} onClick={handleVerify}>
            Entrar
          </button>
        </>
      )}
      {error && <ErrorNote message={error} />}
      <button type="button" className="btn btn-ghost" onClick={onBack}>
        Volver a iniciar sesión con contraseña
      </button>
    </div>
  );
}

function Profile() {
  const { user, logout, updateUser } = useAuth();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [offerError, setOfferError] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    listMyOrders()
      .then(setOrders)
      .catch(() => setOrders([]))
      .finally(() => setOrdersLoading(false));
  }, []);

  if (!user) return null;

  async function toggleOffers(value: boolean) {
    setOfferError(null);
    try {
      updateUser(await updateMe({ accepts_offers: value }));
    } catch (err) {
      setOfferError(errorMessage(err, "No pudimos guardar tu preferencia."));
    }
  }

  async function submitPassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordMessage(null);
    try {
      await changePassword(current, next);
      setCurrent("");
      setNext("");
      setPasswordMessage("Listo. Cerramos la sesión en tus otros dispositivos.");
    } catch (err) {
      setPasswordError(errorMessage(err, "No pudimos cambiar la contraseña."));
    }
  }

  return (
    <div className="container mt-6 mb-6">
      <div className="row-between">
        <h1>Hola{user.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void logout()}>
          Cerrar sesión
        </button>
      </div>
      <p className="muted">{[user.phone && formatPhoneInput(user.phone), user.email].filter(Boolean).join(" · ")}</p>

      <MyBonusCard />

      <div className="card mt-4 stack">
        <label className="check-row">
          <input type="checkbox" checked={Boolean(user.accepts_offers)} onChange={(event) => void toggleOffers(event.target.checked)} />
          <span>Recibir ofertas y novedades de Elite Intel.</span>
        </label>
        {offerError && <ErrorNote message={offerError} />}
      </div>

      <h2 className="mt-6">Mis pedidos</h2>
      {ordersLoading && <Spinner label="Cargando pedidos" />}
      {!ordersLoading && orders.length === 0 && <p className="muted mt-3">Todavía no tienes pedidos.</p>}
      <div className="stack mt-3">
        {orders.map((order) => (
          <Link key={order.id} to={`/pedido/${order.tracking_code}`} className="card row-between">
            <div>
              <strong>{order.tracking_code}</strong>
              <p className="muted">{SERVICE_LABELS[order.service] ?? order.service}</p>
            </div>
            <div className="text-center">
              <StatusChip status={order.status} />
              <p className="mt-2">{order.amount_cop > 0 ? <Money amountCop={order.amount_cop} /> : "Por cotizar"}</p>
            </div>
          </Link>
        ))}
      </div>

      <details className="card mt-6">
        <summary>Cambiar contraseña</summary>
        <form className="stack mt-3" onSubmit={submitPassword} noValidate>
          <PasswordField id="currentPassword" label="Contraseña actual" value={current} onChange={setCurrent} autoComplete="current-password" />
          <PasswordField
            id="newPassword"
            label="Nueva contraseña"
            value={next}
            onChange={setNext}
            autoComplete="new-password"
            hint={`Mínimo ${MIN_PASSWORD} caracteres.`}
          />
          {passwordError && <ErrorNote message={passwordError} />}
          {passwordMessage && (
            <p className="callout" role="status">
              {passwordMessage}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={!current || next.length < MIN_PASSWORD}>
            Guardar contraseña
          </button>
        </form>
      </details>
    </div>
  );
}

export function Cuenta() {
  const { isAuthenticated, user } = useAuth();
  const [mode, setMode] = useState<"login" | "register" | "code">("login");

  if (isAuthenticated && user) return <Profile />;

  return (
    <div className="container mt-6 mb-6">
      <PageHeader
        title={mode === "register" ? "Crea tu cuenta" : "Mi cuenta"}
        subtitle="Sigue tus pedidos, guarda tus datos para pedir más rápido y recibe ofertas si quieres."
      />
      {mode !== "code" && (
        <div className="segmented mt-4" role="tablist" aria-label="Cuenta">
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "is-active" : ""} onClick={() => setMode("login")}>
            Iniciar sesión
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={mode === "register" ? "is-active" : ""}
            onClick={() => setMode("register")}
          >
            Crear cuenta
          </button>
        </div>
      )}
      <div className="mt-4">
        {mode === "login" && <LoginForm onCode={() => setMode("code")} />}
        {mode === "register" && <RegisterForm />}
        {mode === "code" && <CodeLogin onBack={() => setMode("login")} />}
      </div>
    </div>
  );
}
