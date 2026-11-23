import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { listOperators, listPlans, createTopup } from "../../api/topups";
import type { CreateOrderResponse, Operator, Plan, PaymentMethod } from "../../api/types";
import { ApiError } from "../../api/client";
import { formatPhoneInput, isValidColombianMobile, normalizePhone } from "../../lib/phone";
import { extractCheckoutToken } from "../../lib/checkoutToken";
import { StepIndicator } from "../../components/ui/StepIndicator";
import { formatCOP } from "../../lib/money";
import { Money } from "../../components/ui/Money";
import { Spinner, ErrorNote } from "../../components/ui/Feedback";
import { ConfirmationTicket } from "../../components/ui/ConfirmationTicket";
import { PageHeader } from "../../components/ui/PageHeader";
import { usePaymentMethods } from "../../hooks/useOnlinePayments";
import { PaymentPicker } from "../../components/ui/PaymentPicker";
import { depositFor, effectivePayment, requiresPrepayment } from "../../lib/payments";
import { useAuth } from "../../state/AuthContext";

const STEPS = ["Operador", "Número", "Plan", "Confirmar"];

const ALLOWED_PAYMENTS: PaymentMethod[] = ["transfer", "cod", "store", "online"];

function planDetail(plan: Plan): string {
  if (plan.kind === "recarga") return "Saldo para llamadas y datos";
  return plan.description ?? (plan.validity_days ? `${plan.validity_days} días` : "");
}

export function Recargas() {
  const methods = usePaymentMethods();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // /recargas?operador=<id> (from the home) preselects the operator once the list loads.
  const deepLinkedOperator = useRef(searchParams.get("operador"));
  const [step, setStep] = useState(0);

  const [operators, setOperators] = useState<Operator[]>([]);
  const [operatorsError, setOperatorsError] = useState<string | null>(null);
  const [selectedOperator, setSelectedOperator] = useState<Operator | null>(null);

  const [phoneInput, setPhoneInput] = useState("");

  const [plans, setPlans] = useState<Plan[]>([]);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [planKind, setPlanKind] = useState<"recarga" | "paquete">(() =>
    searchParams.get("tipo") === "paquete" ? "paquete" : "recarga",
  );
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);

  const [customerName, setCustomerName] = useState(user?.name ?? "");
  const [paymentChoice, setPaymentChoice] = useState<PaymentMethod | null>(null);
  const [deposit, setDeposit] = useState(false);
  const planAmount = selectedPlan?.amount_cop ?? null;
  const paymentMethod = effectivePayment(paymentChoice, methods, ALLOWED_PAYMENTS, false, planAmount);
  const depositOn = paymentMethod === "transfer" && deposit && requiresPrepayment(methods, planAmount);
  const amountDue = planAmount && depositOn ? depositFor(methods, planAmount) : planAmount ?? 0;
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateOrderResponse | null>(null);

  useEffect(() => {
    listOperators()
      .then((loaded) => {
        setOperators(loaded);
        const match = loaded.find((operator) => operator.id === deepLinkedOperator.current);
        deepLinkedOperator.current = null;
        if (match) {
          setSelectedOperator(match);
          setStep(1);
        }
      })
      .catch((err) => setOperatorsError(err instanceof Error ? err.message : "No pudimos cargar los operadores."));
  }, []);

  useEffect(() => {
    if (!selectedOperator) return;
    setPlans([]);
    setPlansError(null);
    listPlans(selectedOperator.id)
      .then(setPlans)
      .catch((err) => setPlansError(err instanceof Error ? err.message : "No pudimos cargar los planes."));
  }, [selectedOperator]);

  const phoneValid = isValidColombianMobile(phoneInput);
  const visiblePlans = useMemo(() => plans.filter((plan) => plan.kind === planKind && plan.active), [plans, planKind]);

  async function handleSubmit() {
    if (!selectedOperator || !selectedPlan || !phoneValid) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const response = await createTopup({
        operator: selectedOperator.id,
        phone: normalizePhone(phoneInput),
        plan_id: selectedPlan.id,
        payment_method: paymentMethod,
        deposit: depositOn,
        customer_name: customerName || undefined,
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
      setSubmitError(err instanceof ApiError ? err.message : "No pudimos crear la recarga. Intenta de nuevo.");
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
          transfer={result.status === "AWAITING_PAYMENT" && paymentMethod === "transfer" ? methods.transfer : null}
          amountDueCop={amountDue}
          note={
            paymentMethod === "cod"
              ? "Pagas en efectivo cuando la recarga esté lista. Te avisamos por WhatsApp."
              : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="container mt-6 mb-6">
      <PageHeader
        title="Recarga desde tu casa"
        subtitle="Operador, número y plan con los precios de Bemóvil. Pagas por transferencia o contraentrega y te avisamos por WhatsApp."
      />
      <StepIndicator steps={STEPS} activeIndex={step} />

      {step === 0 && (
        <div className="card">
          <h2>Elige el operador</h2>
          {operatorsError && <ErrorNote message={operatorsError} />}
          {!operatorsError && operators.length === 0 && <Spinner label="Cargando operadores" />}
          <div className="operator-grid mt-4">
            {operators.map((operator) => (
              <button
                key={operator.id}
                type="button"
                className={`operator-tile${selectedOperator?.id === operator.id ? " operator-tile--selected" : ""}`}
                style={{ "--op-color": operator.color } as CSSProperties}
                onClick={() => setSelectedOperator(operator)}
              >
                {operator.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-block mt-5"
            disabled={!selectedOperator}
            onClick={() => setStep(1)}
          >
            Continuar
          </button>
        </div>
      )}

      {step === 1 && (
        <div className="card">
          <h2>Número a recargar</h2>
          <div className="form-row mt-4">
            <label htmlFor="phone">Número celular</label>
            <input
              id="phone"
              className={`field field--big${phoneInput && !phoneValid ? " field--invalid" : ""}`}
              inputMode="numeric"
              placeholder="300 123 4567"
              value={formatPhoneInput(phoneInput)}
              onChange={(event) => setPhoneInput(event.target.value)}
            />
            {phoneInput && !phoneValid && (
              <span className="field-error">Escribe un celular colombiano válido: 10 dígitos y empieza en 3.</span>
            )}
          </div>
          <div className="row">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(0)}>
              Atrás
            </button>
            <button type="button" className="btn btn-primary" disabled={!phoneValid} onClick={() => setStep(2)}>
              Continuar
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <h2>Elige el plan</h2>
          <div className="plan-tabs mt-4">
            <button
              type="button"
              className={`plan-tab${planKind === "recarga" ? " plan-tab--active" : ""}`}
              aria-pressed={planKind === "recarga"}
              onClick={() => setPlanKind("recarga")}
            >
              Recarga
            </button>
            <button
              type="button"
              className={`plan-tab${planKind === "paquete" ? " plan-tab--active" : ""}`}
              aria-pressed={planKind === "paquete"}
              onClick={() => setPlanKind("paquete")}
            >
              Paquete
            </button>
          </div>
          {plansError && <ErrorNote message={plansError} />}
          {!plansError && plans.length === 0 && <Spinner label="Cargando planes" />}
          <div className="plan-list">
            {visiblePlans.map((plan) => (
              <button
                key={plan.id}
                type="button"
                className={`plan-row${selectedPlan?.id === plan.id ? " plan-row--selected" : ""}`}
                onClick={() => setSelectedPlan(plan)}
              >
                <span className="plan-row__main">
                  <strong>{plan.kind === "recarga" ? "Recarga" : plan.name}</strong>
                  <span className="muted">{planDetail(plan)}</span>
                </span>
                <span className="plan-row__price">
                  <strong>{formatCOP(plan.amount_cop)}</strong>
                  {plan.reference && <small className="reference-note">valor de referencia</small>}
                </span>
              </button>
            ))}
          </div>
          <div className="row mt-5">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
              Atrás
            </button>
            <button type="button" className="btn btn-primary" disabled={!selectedPlan} onClick={() => setStep(3)}>
              Continuar
            </button>
          </div>
        </div>
      )}

      {step === 3 && selectedOperator && selectedPlan && (
        <div className="card">
          <h2>Confirma y paga</h2>
          <p className="mt-3">
            {selectedOperator.name}, número {formatPhoneInput(phoneInput)}
          </p>
          <p>
            {selectedPlan.name}: <Money amountCop={selectedPlan.amount_cop} reference={selectedPlan.reference} />
          </p>
          <div className="form-row mt-4">
            <label htmlFor="customerName">Tu nombre (opcional)</label>
            <input
              id="customerName"
              className="field"
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
            />
          </div>
          <div className="form-row">
            <span className="label">Cómo pagas</span>
            <PaymentPicker
              value={paymentMethod}
              onChange={setPaymentChoice}
              methods={methods}
              allowed={ALLOWED_PAYMENTS}
              codHint="Hacemos la recarga y pagas en efectivo al recibir la confirmación."
              amountCop={planAmount}
              deposit={deposit}
              onDepositChange={setDeposit}
            />
          </div>
          {submitError && <ErrorNote message={submitError} />}
          <div className="row mt-5">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(2)} disabled={submitting}>
              Atrás
            </button>
            <button type="button" className="btn btn-primary" disabled={submitting} onClick={handleSubmit}>
              {submitting ? "Enviando" : paymentMethod === "online" ? "Ir a pagar" : "Confirmar recarga"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
