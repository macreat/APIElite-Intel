import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readJSON, writeJSON } from "../lib/storage";
import { CONSENT_CHANGE_EVENT, functionalAllowed, readConsent } from "../lib/consent";

const TOUR_KEY = "elite:tour:seen";

interface TourContextValue {
  open: boolean;
  stepIndex: number;
  seen: boolean;
  start: () => void;
  next: () => void;
  skip: () => void;
  finish: () => void;
  totalSteps: number;
}

const TOTAL_STEPS = 3;

const TourContext = createContext<TourContextValue | null>(null);

export function TourProvider({ children }: { children: ReactNode }) {
  const [seen, setSeen] = useState<boolean>(() => readJSON<boolean>("local", TOUR_KEY) ?? false);
  const [requested, setRequested] = useState(false);
  // The tour never competes with the privacy dialog: it opens only once the visitor has chosen.
  const [decided, setDecided] = useState<boolean>(() => readConsent() !== null);
  const open = requested && decided;

  useEffect(() => {
    const update = () => setDecided(readConsent() !== null);
    window.addEventListener(CONSENT_CHANGE_EVENT, update);
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, update);
  }, []);
  const [stepIndex, setStepIndex] = useState(0);

  const markSeen = () => {
    setSeen(true);
    // Remembering across visits is a functional cookie: without consent it only lives in memory.
    if (functionalAllowed()) writeJSON("local", TOUR_KEY, true);
  };

  const value = useMemo<TourContextValue>(
    () => ({
      open,
      stepIndex,
      seen,
      totalSteps: TOTAL_STEPS,
      start: () => {
        setStepIndex(0);
        setRequested(true);
      },
      next: () => {
        if (stepIndex + 1 >= TOTAL_STEPS) {
          setRequested(false);
          markSeen();
          return;
        }
        setStepIndex(stepIndex + 1);
      },
      skip: () => {
        setRequested(false);
        markSeen();
      },
      finish: () => {
        setRequested(false);
        markSeen();
      },
    }),
    [open, stepIndex, seen],
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

export function useTour(): TourContextValue {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error("useTour must be used within TourProvider");
  return ctx;
}
