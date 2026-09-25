import { useEffect, useRef, useState } from "react";
import { getStoredAuth } from "../api/client";
import type { AgentStatus, StaffOrder, StockAlert } from "../api/types";

export type AdminSocketEvent =
  | { type: "order.created"; order: StaffOrder }
  | { type: "order.status_changed"; order: StaffOrder }
  | { type: "agent.status"; agent: AgentStatus }
  | { type: "stock.low"; alert: StockAlert };

export type ConnectionStatus = "connecting" | "online" | "offline";

const MIN_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30000;

function backoffDelay(attempt: number): number {
  const base = Math.min(MAX_BACKOFF_MS, MIN_BACKOFF_MS * 2 ** attempt);
  const jitter = base * (0.2 * Math.random());
  return base - base * 0.1 + jitter;
}

/**
 * Live admin queue socket: connects to `/admin/ws`, authenticates with the
 * stored JWT as the first frame, and reconnects with exponential backoff
 * (1s..30s, jittered) if the connection drops.
 */
export function useAdminSocket(onEvent: (event: AdminSocketEvent) => void): ConnectionStatus {
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    let socket: WebSocket | null = null;
    let attempt = 0;
    let closedByUnmount = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    function connect() {
      const auth = getStoredAuth();
      if (!auth?.access_token) {
        setStatus("offline");
        return;
      }
      setStatus("connecting");
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocol}//${window.location.host}/admin/ws`);

      socket.onopen = () => {
        socket?.send(JSON.stringify({ type: "auth", token: auth.access_token }));
        attempt = 0;
        setStatus("online");
      };

      socket.onmessage = (message) => {
        try {
          const parsed = JSON.parse(message.data) as AdminSocketEvent;
          onEventRef.current(parsed);
        } catch {
          // ignore malformed frames
        }
      };

      socket.onclose = () => {
        setStatus("offline");
        if (closedByUnmount) return;
        const delay = backoffDelay(attempt);
        attempt += 1;
        retryTimer = setTimeout(connect, delay);
      };

      socket.onerror = () => {
        socket?.close();
      };
    }

    connect();

    return () => {
      closedByUnmount = true;
      if (retryTimer) clearTimeout(retryTimer);
      socket?.close();
    };
  }, []);

  return status;
}
