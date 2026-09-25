import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../../state/CartContext";
import { checkoutCart } from "../../api/catalog";
import type { CreateOrderResponse, PaymentMethod } from "../../api/types";
import { ApiError } from "../../api/client";
import { isValidColombianMobile, formatPhoneInput, normalizePhone } from "../../lib/phone";
import { extractCheckoutToken } from "../../lib/checkoutToken";
import { Money } from "../../components/ui/Money";
import { ErrorNote } from "../../components/ui/Feedback";
import { ConfirmationTicket } from "../../components/ui/ConfirmationTicket";

export function Carrito() {
  const { state, dispatch, total } = useCart();
  const navigate = useNavigate();

  const [customerName, setCustomerName] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("store");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateOrderResponse | null>(null);

  const phoneValid = isValidColombianMobile(phoneInput);
  const canCheckout = state.items.length > 0 && customerName.trim().length > 0 && phoneValid && !submitting;

  async function handleCheckout() {
    if (!canCheckout) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await checkoutCart({
        items: state.items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
        payment_method: paymentMethod,
        customer_name: customerName,
        customer_phone: normalizePhone(phoneInput),
      });
      if (paymentMethod === "online" && response.checkout_url) {
        const token = extractCheckoutToken(response.checkout_url);
        if (token) {
          dispatch({ type: "clear" });
          navigate(`/pago/${token}`);
          return;
        }
      }
      dispatch({ type: "clear" });
      setResult(response);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : "No pudimos procesar tu pedido.");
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

  if (state.items.length === 0) {
    return (
      <div className="container mt-6 mb-6">
        <h1>Tu carrito está vacío</h1>
        <Link to="/tienda" className="btn btn-primary mt-4">
          Ir a la tienda
        </Link>
      </div>
    );
  }

  return (
    <div className="container mt-6 mb-6">
      <h1>Tu carrito</h1>
      <div className="stack mt-4">
        {state.items.map((item) => (
          <div className="ticket row-between" key={item.productId}>
            <div>
              <strong>{item.name}</strong>
              <p className="muted">
                <Money amountCop={item.unitPriceCop} /> cada uno
              </p>
            </div>
            <div className="row">
              <div className="stepper">
                <button
                  type="button"
                  onClick={() =>
                    dispatch({ type: "setQuantity", productId: item.productId, quantity: item.quantity - 1 })
                  }
                >
                  -
                </button>
                <span>{item.quantity}</span>
                <button
                  type="button"
                  onClick={() =>
                    dispatch({ type: "setQuantity", productId: item.productId, quantity: item.quantity + 1 })
                  }
                >
                  +
                </button>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => dispatch({ type: "remove", productId: item.productId })}
              >
                Quitar
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="ticket mt-4">
        <p className="total-line">
          <span>Total</span>
          <Money amountCop={total} />
        </p>
        <div className="field mt-3">
          <label htmlFor="cartName">Tu nombre</label>
          <input
            id="cartName"
            className="input"
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="cartPhone">Tu celular</label>
          <input
            id="cartPhone"
            className={`input${phoneInput && !phoneValid ? " input--invalid" : ""}`}
            inputMode="numeric"
            value={formatPhoneInput(phoneInput)}
            onChange={(event) => setPhoneInput(event.target.value)}
          />
        </div>
        <div className="field">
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
            <button
              type="button"
              className={`btn ${paymentMethod === "online" ? "btn-primary" : "btn-secondary"}`}
              aria-pressed={paymentMethod === "online"}
              onClick={() => setPaymentMethod("online")}
            >
              En línea
            </button>
          </div>
        </div>
        {submitError && <ErrorNote message={submitError} />}
        <button type="button" className="btn btn-primary btn-block mt-4" disabled={!canCheckout} onClick={handleCheckout}>
          {submitting ? "Enviando" : "Confirmar pedido"}
        </button>
      </div>
    </div>
  );
}
