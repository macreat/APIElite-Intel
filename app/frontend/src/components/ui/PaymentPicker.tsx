import { Banknote, CreditCard, Landmark, Store } from "lucide-react";
import type { ComponentType } from "react";
import type { PaymentMethod, PaymentMethods } from "../../api/types";
import { formatCOP } from "../../lib/money";
import { depositFor, offeredPayments, requiresPrepayment } from "../../lib/payments";
import { DepositNote } from "./TransferInstructions";

interface PaymentPickerProps {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
  methods: PaymentMethods;
  /** Methods that make sense for this service, in display order. */
  allowed: PaymentMethod[];
  /** Wording for cash on delivery, which differs between a top-up and a pickup order. */
  codHint?: string;
  /** The order has no price yet (quoted service): prepaid methods are hidden. */
  quoted?: boolean;
  name?: string;
  /** Order total: from the store's threshold only prepaid methods are offered. */
  amountCop?: number | null;
  /** Pay a deposit now instead of the whole amount (transfer from the threshold). */
  deposit?: boolean;
  onDepositChange?: (deposit: boolean) => void;
}

const ICONS: Record<PaymentMethod, ComponentType<{ "aria-hidden"?: boolean }>> = {
  transfer: Landmark,
  cod: Banknote,
  store: Store,
  online: CreditCard,
};

/** The payment methods as a radio group of cards, with what happens next under each one. */
export function PaymentPicker({
  value,
  onChange,
  methods,
  allowed,
  codHint,
  quoted = false,
  name = "payment",
  amountCop,
  deposit = false,
  onDepositChange,
}: PaymentPickerProps) {
  const transfer = methods.transfer;
  const prepay = !quoted && requiresPrepayment(methods, amountCop);
  const options = offeredPayments(methods, allowed, quoted, amountCop);
  const titles: Record<PaymentMethod, string> = {
    transfer: transfer?.qr_url ? "Transferencia o QR" : "Transferencia",
    cod: "Contraentrega",
    store: "En la tienda",
    online: "En línea",
  };
  const hints: Record<PaymentMethod, string> = {
    transfer: transfer
      ? `A ${transfer.bank ? `${transfer.bank} ` : "la cuenta "}${transfer.account}. Te confirmamos por WhatsApp y SMS.`
      : "",
    cod: codHint ?? "Pagas en efectivo al recibir.",
    store: "Pagas en el mostrador al recoger.",
    online: "Tarjeta o PSE en la pasarela de pago.",
  };
  const half = amountCop ? depositFor(methods, amountCop) : 0;

  return (
    <div className="stack">
      {prepay && methods.prepay_threshold_cop && (
        <p className="callout" role="note">
          Los pedidos desde {formatCOP(methods.prepay_threshold_cop)} se pagan por transferencia o QR antes de
          prepararlos: todo, o el {methods.deposit_percent ?? 50} % ahora y el resto al recibir.
        </p>
      )}
      <div className="pay-picker" role="radiogroup" aria-label="Cómo pagas">
        {options.map((method) => {
          const selected = value === method;
          const Icon = ICONS[method];
          return (
            <label key={method} className={`pay-option${selected ? " pay-option--selected" : ""}`}>
              <input type="radio" name={name} value={method} checked={selected} onChange={() => onChange(method)} className="sr-only" />
              <span className="pay-option__icon" aria-hidden="true">
                <Icon aria-hidden />
              </span>
              <span className="pay-option__text">
                <strong>{titles[method]}</strong>
                <span className="muted">{hints[method]}</span>
              </span>
            </label>
          );
        })}
      </div>
      {prepay && value === "transfer" && amountCop && onDepositChange && (
        <div className="segmented" role="radiogroup" aria-label="Cuánto pagas ahora">
          <button type="button" role="radio" aria-checked={!deposit} className={!deposit ? "is-active" : ""} onClick={() => onDepositChange(false)}>
            Pagar todo · {formatCOP(amountCop)}
          </button>
          <button type="button" role="radio" aria-checked={deposit} className={deposit ? "is-active" : ""} onClick={() => onDepositChange(true)}>
            Pagar {methods.deposit_percent ?? 50} % ahora · {formatCOP(half)}
          </button>
        </div>
      )}
      {prepay && value === "transfer" && amountCop && onDepositChange && deposit && (
        <DepositNote totalCop={amountCop} dueCop={half} percent={methods.deposit_percent ?? 50} />
      )}
    </div>
  );
}
