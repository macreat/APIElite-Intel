import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { requestOtp, verifyOtp } from "../../api/auth";
import { listMyOrders } from "../../api/orders";
import type { OrderSummary } from "../../api/types";
import { ApiError } from "../../api/client";
import { formatPhoneInput, isValidColombianMobile, normalizePhone } from "../../lib/phone";
import { StatusChip } from "../../components/ui/StatusChip";
import { Money } from "../../components/ui/Money";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { useAuth } from "../../state/AuthContext";
import { PageHeader } from "../../components/ui/PageHeader";

export function Cuenta() {
  const { user, isAuthenticated, login, logout } = useAuth();
  const [phoneInput, setPhoneInput] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    setOrdersLoading(true);
    listMyOrders()
      .then(setOrders)
      .catch(() => setOrders([]))
      .finally(() => setOrdersLoading(false));
  }, [isAuthenticated]);

  const phoneValid = isValidColombianMobile(phoneInput);

  async function handleRequestOtp() {
    if (!phoneValid) return;
    setWorking(true);
    setError(null);
    try {
      const response = await requestOtp(normalizePhone(phoneInput));
      setOtpSent(true);
      setDevCode(response.dev_code ?? null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No pudimos enviar el código.");
    } finally {
      setWorking(false);
    }
  }

  async function handleVerify() {
    if (code.length !== 6) return;
    setWorking(true);
    setError(null);
    try {
      const tokens = await verifyOtp(normalizePhone(phoneInput), code);
      login(tokens);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "El código no es válido.");
    } finally {
      setWorking(false);
    }
  }

  if (isAuthenticated && user) {
    return (
      <div className="container mt-6 mb-6">
        <div className="row-between">
          <h1>Mi cuenta</h1>
          <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
        <p className="muted">{user.phone ?? user.email}</p>

        <h2 className="mt-6">Mis pedidos</h2>
        {ordersLoading && <Spinner label="Cargando pedidos" />}
        {!ordersLoading && orders.length === 0 && <p className="muted mt-3">Todavía no tienes pedidos.</p>}
        <div className="stack mt-3">
          {orders.map((order) => (
            <Link key={order.id} to={`/pedido/${order.tracking_code}`} className="card row-between">
              <div>
                <strong>{order.tracking_code}</strong>
                <p className="muted">{order.service}</p>
              </div>
              <div className="text-center">
                <StatusChip status={order.status} />
                <p className="mt-2">
                  <Money amountCop={order.amount_cop} />
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="container mt-6 mb-6">
      <PageHeader title="Entra con tu celular" subtitle="Te enviamos un código de 6 dígitos para ver tus pedidos." />
      <div className="card mt-4">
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
            {devCode && <p className="callout mt-3">Código de prueba: {devCode}</p>}
            <div className="form-row mt-3">
              <label htmlFor="otpCode">Código de 6 dígitos</label>
              <input
                id="otpCode"
                className="field"
                inputMode="numeric"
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
      </div>
    </div>
  );
}
