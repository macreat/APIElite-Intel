import { createContext, useContext, useEffect, useRef } from "react";
import type { AgentStatus, StaffNotification, StaffOrder, StockAlert } from "../api/types";

export type AdminSocketEvent =
  | { type: "order.created"; order: StaffOrder }
  | { type: "order.status_changed"; order: StaffOrder }
  | { type: "agent.status"; agent: AgentStatus }
  | { type: "stock.low"; alert: StockAlert }
  | { type: "notification"; notification: StaffNotification };

export type ConnectionStatus = "connecting" | "online" | "offline";

export type Listener = (event: AdminSocketEvent) => void;

export interface SocketContextValue {
  status: ConnectionStatus;
  subscribe: (listener: Listener) => () => void;
}

export const SocketContext = createContext<SocketContextValue | null>(null);

/** Subscribes to console events and returns the connection status. */
export function useAdminSocket(onEvent: Listener): ConnectionStatus {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useAdminSocket must be used within AdminSocketProvider");
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const { subscribe } = ctx;
  useEffect(() => subscribe((event) => onEventRef.current(event)), [subscribe]);
  return ctx.status;
}
