import { useEffect, useState } from "react";
import { getPaymentMethods } from "../api/payments";
import type { PaymentMethods } from "../api/types";

const NONE: PaymentMethods = { store: true, cod: true, online: false, transfer: null };
let cached: Promise<PaymentMethods> | null = null;

/**
 * The payment methods the store offers right now. Starts with only the always-available ones,
 * so online or transfer never flash on screen before the server confirms them.
 */
export function usePaymentMethods(): PaymentMethods {
  const [methods, setMethods] = useState<PaymentMethods>(NONE);
  useEffect(() => {
    let active = true;
    cached ??= getPaymentMethods().catch(() => {
      cached = null;
      return NONE;
    });
    cached.then((value) => active && setMethods(value));
    return () => {
      active = false;
    };
  }, []);
  return methods;
}

/** Whether the store may offer "En línea". */
export function useOnlinePayments(): boolean {
  return usePaymentMethods().online;
}
