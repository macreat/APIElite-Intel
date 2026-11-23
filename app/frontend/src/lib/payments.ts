import type { PaymentMethod, PaymentMethods } from "../api/types";

/** Orders from the store's threshold are paid by transfer or QR before being prepared. */
export function requiresPrepayment(methods: PaymentMethods, amountCop: number | null | undefined): boolean {
  const threshold = methods.prepay_threshold_cop;
  return Boolean(threshold && amountCop && amountCop >= threshold);
}

/** Same rounding as the server: up to the next 100 pesos. */
export function depositFor(methods: PaymentMethods, amountCop: number): number {
  const percent = methods.deposit_percent ?? 50;
  return Math.min(amountCop, Math.ceil((amountCop * percent) / 100 / 100) * 100);
}

function offered(method: PaymentMethod, methods: PaymentMethods, quoted: boolean, prepay: boolean): boolean {
  if (method === "transfer") return Boolean(methods.transfer) && !quoted;
  if (method === "online") return methods.online && !quoted;
  if (prepay) return false; // store and cash on delivery wait until the order is paid first
  return method === "cod" ? methods.cod : methods.store;
}

/** The methods to show, in order, for this order. */
export function offeredPayments(
  methods: PaymentMethods,
  allowed: PaymentMethod[],
  quoted = false,
  amountCop?: number | null,
): PaymentMethod[] {
  const prepay = !quoted && requiresPrepayment(methods, amountCop);
  return allowed.filter((method) => offered(method, methods, quoted, prepay));
}

/** The first allowed method the store offers, to preselect. */
export function defaultPayment(
  methods: PaymentMethods,
  allowed: PaymentMethod[],
  quoted = false,
  amountCop?: number | null,
): PaymentMethod {
  return offeredPayments(methods, allowed, quoted, amountCop)[0] ?? "transfer";
}

/** The chosen method when still offered (the amount may have crossed the threshold), else the default. */
export function effectivePayment(
  choice: PaymentMethod | null,
  methods: PaymentMethods,
  allowed: PaymentMethod[],
  quoted = false,
  amountCop?: number | null,
): PaymentMethod {
  const options = offeredPayments(methods, allowed, quoted, amountCop);
  return choice && options.includes(choice) ? choice : (options[0] ?? "transfer");
}
