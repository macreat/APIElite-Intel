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
import { PageHeader } from "../../components/ui/PageHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { usePaymentMethods } from "../../hooks/useOnlinePayments";
import { PaymentPicker } from "../../components/ui/PaymentPicker";
import { depositFor, effectivePayment, requiresPrepayment } from "../../lib/payments";
import { BonusField, type AppliedBonus } from "../../components/ui/BonusField";
import { bonusDiscount } from "../../lib/bonus";

const ALLOWED_PAYMENTS: PaymentMethod[] = ["store", "transfer", "online"];

export function Carrito() {
  const methods = usePaymentMethods();
  const { state, dispatch, total: subtotal } = useCart();
  const navigate = useNavigate();
  const [bonus, setBonus] = useState<AppliedBonus | null>(null);
  const discount = bonus ? bonusDiscount(subtotal, bonus.percent) : 0;
  const total = subtotal - discount;

  const [customerName, setCustomerName] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [paymentChoice, setPaymentChoice] = useState<PaymentMethod | null>(null);
  const [deposit, setDeposit] = useState(false);
  const paymentMethod = effectivePayment(paymentChoice, methods, ALLOWED_PAYMENTS, false, total);
  const depositOn = paymentMethod === "transfer" && deposit && requiresPrepayment(methods, total);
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
        deposit: depositOn,
        customer_name: customerName,
        customer_phone: normalizePhone(phoneInput),
        bonus_code: bonus && !bonus.automatic ? bonus.code : null,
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
          transfer={result.status === "AWAITING_PAYMENT" && paymentMethod === "transfer" ? methods.transfer : null}
          amountDueCop={result.amount && depositOn ? depositFor(methods, result.amount) : result.amount}
        />
      </div>
    );
  }

  if (state.items.length === 0) {
    return (
      <div className="container mt-6 mb-6">
        <EmptyState
          title="Tu carrito está vacío"
          hint="Agrega productos desde la tienda y confirma aquí para recoger en el mostrador."
          action={
            <Link to="/tienda" className="btn btn-primary">
              Ir a la tienda
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="container mt-6 mb-6">
      <PageHeader title="Tu carrito" subtitle="Revisa cantidades y confirma. Recoges en el mostrador con tu código." />
      <div className="stack mt-4">
        {state.items.map((item) => (
          <div className="card row-between" key={item.productId}>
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

      <div className="card mt-4">
        <BonusField service="catalog" totalCop={subtotal} value={bonus} onChange={setBonus} />
        <p className="total-line mt-3">
          <span>Total</span>
          <span>
            {discount > 0 && (
              <s className="muted small total-line__before">
                <Money amountCop={subtotal} />
              </s>
            )}
            <Money amountCop={total} />
          </span>
        </p>
        <div className="form-row mt-3">
          <label htmlFor="cartName">Tu nombre</label>
          <input
            id="cartName"
            className="field"
            value={customerName}
            onChange={(event) => setCustomerName(event.target.value)}
          />
        </div>
        <div className="form-row">
          <label htmlFor="cartPhone">Tu celular</label>
          <input
            id="cartPhone"
            className={`field${phoneInput && !phoneValid ? " field--invalid" : ""}`}
            inputMode="numeric"
            value={formatPhoneInput(phoneInput)}
            onChange={(event) => setPhoneInput(event.target.value)}
          />
        </div>
        <div className="form-row">
          <span className="label">Cómo pagas</span>
          <PaymentPicker
            value={paymentMethod}
            onChange={setPaymentChoice}
            methods={methods}
            allowed={ALLOWED_PAYMENTS}
            amountCop={total}
            deposit={deposit}
            onDepositChange={setDeposit}
          />
        </div>
        {submitError && <ErrorNote message={submitError} />}
        <button type="button" className="btn btn-primary btn-block mt-4" disabled={!canCheckout} onClick={handleCheckout}>
          {submitting ? "Enviando" : "Confirmar pedido"}
        </button>
      </div>
    </div>
  );
}
