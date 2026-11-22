import type { ReactNode } from "react";

interface DailyBarsProps {
  title: string;
  data: Array<{ date: string; value: number }>;
  format: (value: number) => string;
}

function shortDate(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${Number(day)}/${Number(month)}`;
}

/** One series per day as columns, with a data table for screen readers. */
export function DailyBars({ title, data, format }: DailyBarsProps) {
  const max = Math.max(1, ...data.map((d) => d.value));
  // Wide and short: the chart spans the card without towering over the page.
  const width = 1000;
  const height = 170;
  const gap = 2;
  const barWidth = Math.max(2, width / Math.max(1, data.length) - gap);
  const labelEvery = Math.ceil(data.length / 7);
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <figure className="daily-bars">
      <svg viewBox={`0 0 ${width} ${height + 22}`} role="img" aria-label={`${title}: ${format(total)} en ${data.length} días`}>
        <line x1="0" y1={height} x2={width} y2={height} className="daily-bars__axis" />
        {data.map((d, i) => {
          const h = d.value > 0 ? Math.max(2, (d.value / max) * (height - 8)) : 0;
          const x = i * (barWidth + gap);
          return (
            <g key={d.date}>
              <rect x={x} y={height - h} width={barWidth} height={h} rx="2" className="daily-bars__bar">
                <title>{`${shortDate(d.date)}: ${format(d.value)}`}</title>
              </rect>
              {i % labelEvery === 0 && (
                <text
                  x={i === 0 ? x : x + barWidth / 2}
                  y={height + 16}
                  textAnchor={i === 0 ? "start" : "middle"}
                  className="daily-bars__label"
                >
                  {shortDate(d.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="muted small">
        {title}. Máximo en un día: {format(max === 1 && total === 0 ? 0 : max)}.
      </figcaption>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <th scope="row">{d.date}</th>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Horizontal bars for a ranking, reusing the report page's bar styles. */
export function RankBars({ rows }: { rows: Array<{ label: string; value: number; display: ReactNode }> }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="bars">
      {rows.map((row) => (
        <div className="bar-row" key={row.label}>
          <span>{row.label}</span>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${Math.round((row.value / max) * 100)}%` }} />
          </div>
          <span>{row.display}</span>
        </div>
      ))}
    </div>
  );
}

/** "+12,5 %" against the previous period, or "nuevo" when there was nothing before. */
export function Delta({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="delta delta--flat">sin periodo anterior</span>;
  const tone = pct > 0 ? "up" : pct < 0 ? "down" : "flat";
  const sign = pct > 0 ? "+" : "";
  return (
    <span className={`delta delta--${tone}`}>
      {sign}
      {pct.toLocaleString("es-CO", { maximumFractionDigits: 1 })} % vs. periodo anterior
    </span>
  );
}

export function PeriodPicker({ days, onChange }: { days: number; onChange: (days: number) => void }) {
  return (
    <div className="segmented" role="group" aria-label="Periodo">
      {[7, 30, 90].map((option) => (
        <button key={option} type="button" className={days === option ? "is-active" : ""} aria-pressed={days === option} onClick={() => onChange(option)}>
          {option} días
        </button>
      ))}
    </div>
  );
}
