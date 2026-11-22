import { Banknote, CreditCard, Landmark, Store } from "lucide-react";
import type { ComponentType } from "react";
import type { PaymentMethod, PaymentMethods } from "../../api/types";

interface Option {
  method: PaymentMethod;
  title: string;
  hint: string;
  icon: ComponentType<{ "aria-hidden"?: boolean }>;
}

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
}

/** The payment methods as a radio group of cards, with what happens next under each one. */
export function PaymentPicker({ value, onChange, methods, allowed, codHint, quoted = false, name = "payment" }: PaymentPickerProps) {
  const transfer = methods.transfer;
  const options: Option[] = [];
  for (const method of allowed) {
    if (method === "transfer" && transfer && !quoted) {
      options.push({
        method,
        title: "Transferencia",
        hint: `A ${transfer.bank ? `${transfer.bank} ` : "la cuenta "}${transfer.account}. Te confirmamos por WhatsApp y SMS.`,
        icon: Landmark,
      });
    } else if (method === "cod" && methods.cod) {
      options.push({ method, title: "Contraentrega", hint: codHint ?? "Pagas en efectivo al recibir.", icon: Banknote });
    } else if (method === "store" && methods.store) {
      options.push({ method, title: "En la tienda", hint: "Pagas en el mostrador al recoger.", icon: Store });
    } else if (method === "online" && methods.online && !quoted) {
      options.push({ method, title: "En línea", hint: "Tarjeta o PSE en la pasarela de pago.", icon: CreditCard });
    }
  }

  return (
    <div className="pay-picker" role="radiogroup" aria-label="Cómo pagas">
      {options.map(({ method, title, hint, icon: Icon }) => {
        const selected = value === method;
        return (
          <label key={method} className={`pay-option${selected ? " pay-option--selected" : ""}`}>
            <input
              type="radio"
              name={name}
              value={method}
              checked={selected}
              onChange={() => onChange(method)}
              className="sr-only"
            />
            <span className="pay-option__icon" aria-hidden="true">
              <Icon aria-hidden />
            </span>
            <span className="pay-option__text">
              <strong>{title}</strong>
              <span className="muted">{hint}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
