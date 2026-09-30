import { useEffect, useState } from "react";
import { getPaymentMethods } from "../api/payments";

/**
 * Whether the store may offer "En línea". Starts false, so the option never
 * flashes on screen before the server confirms it is available.
 */
export function useOnlinePayments(): boolean {
  const [online, setOnline] = useState(false);
  useEffect(() => {
    let active = true;
    getPaymentMethods()
      .then((methods) => active && setOnline(methods.online))
      .catch(() => active && setOnline(false));
    return () => {
      active = false;
    };
  }, []);
  return online;
}
