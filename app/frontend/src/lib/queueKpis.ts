import type { OrderSummary } from "../api/types";

export interface QueueKpis {
  waiting: number;
  inProgress: number;
  readyForPickup: number;
  /** Closed sales (completed or delivered) created on the given local day, in COP. */
  salesToday: number;
}

function sameLocalDay(iso: string, day: Date): boolean {
  const date = new Date(iso);
  return (
    date.getFullYear() === day.getFullYear() && date.getMonth() === day.getMonth() && date.getDate() === day.getDate()
  );
}

export function computeQueueKpis(orders: OrderSummary[], today: Date = new Date()): QueueKpis {
  const kpis: QueueKpis = { waiting: 0, inProgress: 0, readyForPickup: 0, salesToday: 0 };
  for (const order of orders) {
    if (order.status === "PENDING_OPERATOR") kpis.waiting += 1;
    else if (order.status === "IN_PROGRESS") kpis.inProgress += 1;
    else if (order.status === "READY_FOR_PICKUP") kpis.readyForPickup += 1;
    if ((order.status === "COMPLETED" || order.status === "DELIVERED") && sameLocalDay(order.created_at, today)) {
      kpis.salesToday += order.amount_cop;
    }
  }
  return kpis;
}
