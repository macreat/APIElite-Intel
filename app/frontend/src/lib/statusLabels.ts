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
  CREATED: { label: "Creada", chipClass: "chip--neutral" },
  AWAITING_PAYMENT: { label: "Esperando pago", chipClass: "chip--neutral" },
  PENDING_OPERATOR: { label: "Esperando operador", chipClass: "chip--waiting" },
  IN_PROGRESS: { label: "En preparación", chipClass: "chip--progress" },
  COMPLETED: { label: "Completada", chipClass: "chip--done" },
  READY_FOR_PICKUP: { label: "Lista para recoger", chipClass: "chip--done" },
  DELIVERED: { label: "Entregada", chipClass: "chip--done" },
  FAILED: { label: "Fallida", chipClass: "chip--failed" },
  CANCELLED: { label: "Cancelada", chipClass: "chip--failed" },
  REFUNDED: { label: "Reembolsada", chipClass: "chip--neutral" },
};

export function statusLabel(status: string): string {
  return STATUS_PRESENTATION[status as OrderStatus]?.label ?? status;
}

export function statusChipClass(status: string): string {
  return STATUS_PRESENTATION[status as OrderStatus]?.chipClass ?? "chip--neutral";
}
