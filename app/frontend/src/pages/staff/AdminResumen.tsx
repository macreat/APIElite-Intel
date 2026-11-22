import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getGrowthMetrics } from "../../api/admin";
import type { GrowthMetrics } from "../../api/types";
import { formatCOP } from "../../lib/money";
import { HIDDEN_AMOUNT, useAmountPrivacy } from "../../state/AmountPrivacy";
import { AdminOnly } from "../../components/auth/RequireStaff";
import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { DailyBars, Delta, PeriodPicker, RankBars } from "../../components/staff/Charts";

const SERVICE_LABELS: Record<string, string> = {
  topup: "Recargas",
  print: "Impresiones",
  catalog: "Papelería",
  bemovil: "Bemóvil",
};

function Metric({ label, value, delta, hint }: { label: string; value: string; delta?: number | null; hint?: string }) {
  return (
    <div className="card metric">
      <p className="muted">{label}</p>
      <strong>{value}</strong>
      {delta !== undefined && <Delta pct={delta} />}
      {hint && <span className="muted small">{hint}</span>}
    </div>
  );
}

function Resumen() {
  const [days, setDays] = useState(30);
  const [metrics, setMetrics] = useState<GrowthMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { hidden } = useAmountPrivacy();
  const money = (value: number) => (hidden ? HIDDEN_AMOUNT : formatCOP(value));

  useEffect(() => {
    setError(null);
    getGrowthMetrics(days)
      .then(setMetrics)
      .catch((err) => setError(err instanceof Error ? err.message : "No pudimos cargar los indicadores."));
  }, [days]);

  return (
    <div>
      <PageHeader
        title="Crecimiento"
        subtitle="Ventas, pedidos, clientes e inventario frente al periodo anterior."
        actions={<PeriodPicker days={days} onChange={setDays} />}
      />
      {error && <ErrorNote message={error} />}
      {!metrics && !error && <Spinner label="Calculando" />}
      {metrics && (
        <>
          <div className="metric-grid mt-4">
            <Metric label="Ventas cerradas" value={money(metrics.revenue)} delta={metrics.revenue_growth_pct} />
            <Metric label="Pedidos confirmados" value={String(metrics.orders)} delta={metrics.orders_growth_pct} />
            <Metric label="Ticket promedio" value={money(metrics.avg_ticket)} hint="por venta cerrada" />
            <Metric label="Clientes nuevos" value={String(metrics.customers_new)} delta={metrics.customers_growth_pct} />
          </div>

          {metrics.awaiting_transfer > 0 && (
            <p className="callout callout--warning mt-4">
              {metrics.awaiting_transfer} pedido(s) esperan que confirmes una transferencia.{" "}
              <Link to="/admin">Ir a la cola</Link>
            </p>
          )}

          <div className="card mt-4">
            <h2 className="section-title">Ventas por día</h2>
            <DailyBars title="Ventas cerradas por día" data={metrics.daily.map((d) => ({ date: d.date, value: d.revenue }))} format={money} />
          </div>

          <div className="admin-split mt-4">
            <div className="card">
              <h2 className="section-title">Por servicio</h2>
              {metrics.by_service.length === 0 ? (
                <p className="muted">Sin pedidos en el periodo.</p>
              ) : (
                <RankBars
                  rows={metrics.by_service.map((s) => ({
                    label: `${SERVICE_LABELS[s.service] ?? s.service} (${s.orders})`,
                    value: s.revenue,
                    display: money(s.revenue),
                  }))}
                />
              )}
            </div>
            <div className="card">
              <h2 className="section-title">Productos más vendidos</h2>
              {metrics.top_products.length === 0 ? (
                <p className="muted">Todavía no hay ventas de papelería en el periodo.</p>
              ) : (
                <RankBars rows={metrics.top_products.map((p) => ({ label: p.name, value: p.quantity, display: `${p.quantity} u.` }))} />
              )}
            </div>
          </div>

          <h2 className="section-title mt-6">Clientes e inventario</h2>
          <div className="metric-grid mt-3">
            <Metric label="Clientes registrados" value={String(metrics.customers_total)} />
            <Metric label="Aceptan ofertas" value={String(metrics.customers_accept_offers)} hint="contactos para campañas" />
            <Metric label="Productos activos" value={String(metrics.products_active)} />
            <Metric label="Unidades en inventario" value={metrics.inventory_units.toLocaleString("es-CO")} hint="productos con existencias registradas" />
            <Metric label="Valor del inventario" value={money(metrics.inventory_value)} hint="a precio de venta" />
            <Metric label="Con pocas unidades" value={String(metrics.low_stock)} />
          </div>
        </>
      )}
    </div>
  );
}

export function AdminResumen() {
  return (
    <AdminOnly>
      <Resumen />
    </AdminOnly>
  );
}
