import { useEffect, useState } from "react";
import { getDailyReport } from "../../api/admin";
import type { DailyReport } from "../../api/types";
import { Money } from "../../components/ui/Money";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { PageHeader } from "../../components/ui/PageHeader";

const SERVICE_LABELS: Record<string, string> = {
  topup: "Recargas",
  print: "Impresiones",
  catalog: "Papelería",
  bemovil: "Bemóvil",
};

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function AdminReportes() {
  const [date, setDate] = useState(todayISO());
  const [report, setReport] = useState<DailyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    getDailyReport(date)
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : "No pudimos cargar el reporte."))
      .finally(() => setLoading(false));
  }, [date]);

  const sales = Object.entries(report?.sales_by_service ?? {}) as Array<[string, number]>;
  const maxSales = Math.max(1, ...sales.map(([, amount]) => amount));

  return (
    <div>
      <PageHeader title="Reporte diario" subtitle="Ventas cerradas, fallas y tiempo de atención del día." />
      <div className="form-row mt-4" style={{ maxWidth: 220 }}>
        <label htmlFor="reportDate">Fecha</label>
        <input id="reportDate" type="date" className="field" value={date} onChange={(event) => setDate(event.target.value)} />
      </div>

      {loading && <Spinner label="Cargando reporte" />}
      {error && <ErrorNote message={error} />}

      {report && !loading && (
        <>
          <h2 className="section-title">Ventas por servicio</h2>
          <div className="bars mt-3">
            {sales.length === 0 && <p className="muted">No hubo ventas cerradas este día.</p>}
            {sales.map(([service, amount]) => (
              <div className="bar-row" key={service}>
                <span>{SERVICE_LABELS[service] ?? service}</span>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${Math.round((amount / maxSales) * 100)}%` }} />
                </div>
                <Money amountCop={amount} />
              </div>
            ))}
          </div>

          <h2 className="section-title">Tiempo mediano de atención</h2>
          <p>
            {report.median_minutes_to_close !== null
              ? `${report.median_minutes_to_close.toLocaleString("es-CO", { maximumFractionDigits: 1 })} minutos desde que llega a la tienda hasta que se cierra`
              : "Sin datos suficientes"}
          </p>

          <h2 className="section-title">Pedidos fallidos</h2>
          {report.failed_orders.length === 0 && <p className="muted">Ningún pedido falló este día.</p>}
          {report.failed_orders.length > 0 && (
          <div className="card table-card mt-4">
            <table className="admin-table">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Servicio</th>
                <th>Motivo</th>
              </tr>
            </thead>
            <tbody>
              {report.failed_orders.map((failure) => (
                <tr key={failure.order_id}>
                  <td data-label="Pedido">{failure.order_id}</td>
                  <td data-label="Servicio">{SERVICE_LABELS[failure.service] ?? failure.service}</td>
                  <td data-label="Motivo">{failure.reason ?? "Sin motivo registrado"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          )}
        </>
      )}
    </div>
  );
}
