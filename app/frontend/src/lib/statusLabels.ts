export type OrderStatus =
  | "CREATED"
  | "AWAITING_PAYMENT"
  | "PENDING_OPERATOR"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "READY_FOR_PICKUP"
  | "DELIVERED"
  | "FAILED"
  | "CANCELLED"
  | "REFUNDED";

export interface StatusPresentation {
  label: string;
  /** CSS class from the `chip--*` family in global.css. */
  chipClass: string;
}

export const STATUS_PRESENTATION: Record<OrderStatus, StatusPresentation> = {
  CREATED: { label: "Creada", chipClass: "chip--outline-muted" },
  AWAITING_PAYMENT: { label: "Esperando pago", chipClass: "chip--fill-yellow" },
  PENDING_OPERATOR: { label: "Esperando operador", chipClass: "chip--fill-yellow" },
  IN_PROGRESS: { label: "En preparación", chipClass: "chip--outline-cyan" },
  COMPLETED: { label: "Completada", chipClass: "chip--fill-cyan" },
  READY_FOR_PICKUP: { label: "Lista para recoger", chipClass: "chip--fill-cyan" },
  DELIVERED: { label: "Entregada", chipClass: "chip--fill-cyan" },
  FAILED: { label: "Fallida", chipClass: "chip--fill-magenta" },
  CANCELLED: { label: "Cancelada", chipClass: "chip--fill-magenta" },
  REFUNDED: { label: "Reembolsada", chipClass: "chip--outline-muted" },
};

export function statusLabel(status: string): string {
  return STATUS_PRESENTATION[status as OrderStatus]?.label ?? status;
}

export function statusChipClass(status: string): string {
  return STATUS_PRESENTATION[status as OrderStatus]?.chipClass ?? "chip--outline-muted";
}
