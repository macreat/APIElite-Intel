import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { readJSON, writeJSON } from "../lib/storage";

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
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const markSeen = () => {
    setSeen(true);
    writeJSON("local", TOUR_KEY, true);
  };

  const value = useMemo<TourContextValue>(
    () => ({
      open,
      stepIndex,
      seen,
      totalSteps: TOTAL_STEPS,
      start: () => {
        setStepIndex(0);
        setOpen(true);
      },
      next: () => {
        if (stepIndex + 1 >= TOTAL_STEPS) {
          setOpen(false);
          markSeen();
          return;
        }
        setStepIndex(stepIndex + 1);
      },
      skip: () => {
        setOpen(false);
        markSeen();
      },
      finish: () => {
        setOpen(false);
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
