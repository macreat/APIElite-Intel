export type KpiTone = "neutral" | "positive" | "waiting" | "progress" | "negative";

/** Elite Intel KpiCard: label, big value, tone-colored wash. */
export function KpiCard({ label, value, tone = "neutral" }: { label: string; value: string; tone?: KpiTone }) {
  return (
    <div className={`card kpi kpi--${tone}`}>
      <p>{label}</p>
      <strong>{value}</strong>
    </div>
  );
}
