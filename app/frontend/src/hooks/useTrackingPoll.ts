import { useEffect, useState } from "react";
import { trackOrder } from "../api/orders";
import type { TrackedOrder } from "../api/types";

const TERMINAL_STATUSES = new Set(["COMPLETED", "DELIVERED", "FAILED", "CANCELLED", "REFUNDED"]);
const POLL_INTERVAL_MS = 3000;

interface TrackingPollResult {
  order: TrackedOrder | null;
  loading: boolean;
  error: string | null;
}

/** Polls the public tracking endpoint every 3s, stopping once the order reaches a terminal status. */
export function useTrackingPoll(trackingCode: string | undefined): TrackingPollResult {
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trackingCode) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const result = await trackOrder(trackingCode!);
        if (cancelled) return;
        setOrder(result);
        setError(null);
        setLoading(false);
        if (!TERMINAL_STATUSES.has(result.status)) {
          timer = setTimeout(poll, POLL_INTERVAL_MS);
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "No pudimos consultar el pedido.");
        setLoading(false);
      }
    }

    poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [trackingCode]);

  return { order, loading, error };
}
