import { statusChipClass, statusLabel } from "../../lib/statusLabels";

export function StatusChip({ status }: { status: string }) {
  return <span className={`chip ${statusChipClass(status)}`}>{statusLabel(status)}</span>;
}
