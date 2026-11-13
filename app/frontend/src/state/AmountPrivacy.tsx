import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { readJSON, writeJSON } from "../lib/storage";
import { functionalAllowed } from "../lib/consent";

const KEY = "elite:amounts:hidden";
export const HIDDEN_AMOUNT = "••••••";

interface AmountPrivacyValue {
  hidden: boolean;
  toggle: () => void;
}

// Outside staff pages there is no provider, so amounts are always visible.
const AmountPrivacyContext = createContext<AmountPrivacyValue>({ hidden: false, toggle: () => undefined });

/**
 * Elite Intel's eye toggle: the shop screen faces customers, so staff can hide
 * every amount at once. Remembered per browser only with functional cookies; never affects API data.
 */
export function AmountPrivacyProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState<boolean>(() => readJSON<boolean>("local", KEY) ?? false);
  const value = useMemo(
    () => ({
      hidden,
      toggle: () => {
        if (functionalAllowed()) writeJSON("local", KEY, !hidden);
        setHidden(!hidden);
      },
    }),
    [hidden],
  );
  return <AmountPrivacyContext.Provider value={value}>{children}</AmountPrivacyContext.Provider>;
}

export function useAmountPrivacy(): AmountPrivacyValue {
  return useContext(AmountPrivacyContext);
}

export function AmountPrivacyToggle() {
  const { hidden, toggle } = useAmountPrivacy();
  const label = hidden ? "Mostrar montos" : "Ocultar montos";
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-pressed={hidden} aria-label={label} title={label}>
      {hidden ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
    </button>
  );
}
