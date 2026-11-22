import type { PaymentMethod, PaymentMethods } from "../api/types";

/** The first allowed method the store offers, to preselect. */
export function defaultPayment(methods: PaymentMethods, allowed: PaymentMethod[], quoted = false): PaymentMethod {
  for (const method of allowed) {
    if (method === "transfer" && methods.transfer && !quoted) return method;
    if (method === "cod" && methods.cod) return method;
    if (method === "store" && methods.store) return method;
    if (method === "online" && methods.online && !quoted) return method;
  }
  return "store";
}
