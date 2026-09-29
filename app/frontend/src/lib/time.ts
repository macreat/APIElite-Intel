/** Human, Spanish relative time for staff screens ("hace 3 minutos"). */
export function relativeTime(iso: string | null, nowMs: number): string {
  if (!iso) return "sin datos";
  const minutes = Math.floor((nowMs - new Date(iso).getTime()) / 60000);
  if (minutes <= 0) return "hace instantes";
  if (minutes === 1) return "hace 1 minuto";
  return `hace ${minutes} minutos`;
}

/** Compact order age for the queue: "8 min", "3 h", "4 d". */
export function formatAge(minutes: number): string {
  if (minutes < 60) return `${Math.max(0, minutes)} min`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} h`;
  return `${Math.floor(minutes / (60 * 24))} d`;
}
