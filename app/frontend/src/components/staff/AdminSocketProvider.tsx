import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getStoredAuth, refreshSession } from "../../api/client";
import { SocketContext, type AdminSocketEvent, type ConnectionStatus, type Listener, type SocketContextValue } from "../../hooks/useAdminSocket";

const MIN_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30000;
/** The server closes with 4401 when the token is invalid or expired. */
const AUTH_CLOSE_CODE = 4401;

function backoffDelay(attempt: number): number {
  const base = Math.min(MAX_BACKOFF_MS, MIN_BACKOFF_MS * 2 ** attempt);
  const jitter = base * (0.2 * Math.random());
  return base - base * 0.1 + jitter;
}


/**
 * One live connection to `/admin/ws` for the whole console: authenticates with the stored JWT as
 * the first frame, renews the token when the server rejects it, and reconnects with exponential
 * backoff (1s..30s, jittered). Pages and the notification bell subscribe to its events.
 */
export function AdminSocketProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const listeners = useRef(new Set<Listener>());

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
          for (const listener of listeners.current) listener(parsed);
        } catch {
          // ignore malformed frames
        }
      };

      socket.onclose = async (event) => {
        setStatus("offline");
        if (closedByUnmount) return;
        if (event.code === AUTH_CLOSE_CODE && !(await refreshSession())) return;
        const delay = event.code === AUTH_CLOSE_CODE ? 0 : backoffDelay(attempt);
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

  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);
  const value = useMemo<SocketContextValue>(() => ({ status, subscribe }), [status, subscribe]);

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

