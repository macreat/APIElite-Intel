import { useEffect, useState } from "react";
import { getVisitAnalytics } from "../../api/admin";
import type { VisitAnalytics } from "../../api/types";
import { AdminOnly } from "../../components/auth/RequireStaff";
import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { DailyBars, PeriodPicker, RankBars } from "../../components/staff/Charts";

const PAGE_LABELS: Record<string, string> = {
  "/": "Inicio",
  "/recargas": "Recargas",
  "/impresiones": "Impresiones",
  "/tienda": "Papelería",
  "/tienda/:producto": "Ficha de producto",
  "/servicios": "Servicios Bemóvil",
  "/carrito": "Carrito",
  "/cuenta": "Mi cuenta",
  "/pedido/:codigo": "Seguimiento de pedido",
  "/pago/:token": "Pago en línea",
  "/cookies": "Cookies",
  "/privacidad": "Tratamiento de datos",
  "/resena": "Reseña (QR de la tarjeta)",
  "/conocenos": "Conócenos (recorrido virtual)",
};

const SERVICE_LABELS: Record<string, string> = {
  topup: "Recargas",
  print: "Impresiones",
  catalog: "Papelería",
  bemovil: "Trámites Bemóvil",
};

const EVENT_LABELS: Record<string, string> = {
  cta_recarga_casa: "Recarga desde tu casa",
  bemovil_service: "Servicio Bemóvil",
  whatsapp_print: "Impresión por WhatsApp",
  whatsapp_contact: "Contacto por WhatsApp",
  maps_directions: "Cómo llegar",
  product_category: "Categoría de producto",
  signup: "Cuenta creada",
  review_click: "Reseña en Google (mensaje)",
  qr_scan: "Escaneo de QR",
  virtual_tour: "Recorrido virtual",
  social_follow: "Redes sociales",
};

function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
}

function Visitas() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<VisitAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    getVisitAnalytics(days)
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "No pudimos cargar las visitas."));
  }, [days]);

  const interest = data
    ? [
        ...data.orders_by_service.map((s) => ({ label: `Pedidos de ${SERVICE_LABELS[s.service] ?? s.service}`, value: s.orders })),
        ...data.bemovil_by_category.map((b) => ({ label: `Bemóvil: ${b.category}`, value: b.orders })),
      ].sort((a, b) => b.value - a.value)
    : [];

  return (
    <div>
      <PageHeader
        title="Visitas a élité.com"
        subtitle="Visitas anónimas, sin cookies: cuántas personas entran, cuánto tiempo se quedan y qué buscan."
        actions={<PeriodPicker days={days} onChange={setDays} />}
      />
      {error && <ErrorNote message={error} />}
      {!data && !error && <Spinner label="Cargando visitas" />}
      {data && (
        <>
          <div className="metric-grid mt-4">
            <div className="card metric">
              <p className="muted">Visitas</p>
              <strong>{data.visits.toLocaleString("es-CO")}</strong>
              <span className="muted small">
                {data.devices.mobile} desde celular, {data.devices.desktop} desde computador
              </span>
            </div>
            <div className="card metric">
              <p className="muted">Páginas vistas</p>
              <strong>{data.pageviews.toLocaleString("es-CO")}</strong>
            </div>
            <div className="card metric">
              <p className="muted">Tiempo promedio por visita</p>
              <strong>{duration(data.avg_visit_seconds)}</strong>
              <span className="muted small">{duration(data.total_seconds)} en total</span>
            </div>
            <div className="card metric">
              <p className="muted">Se van sin ver otra página</p>
              <strong>{Math.round(data.bounce_rate * 100)} %</strong>
            </div>
          </div>

          <div className="card mt-4">
            <h2 className="section-title">Visitas por día</h2>
            <DailyBars title="Visitas por día" data={data.daily.map((d) => ({ date: d.date, value: d.visits }))} format={(v) => `${v} visitas`} />
          </div>

          <div className="admin-split mt-4">
            <div className="card">
              <h2 className="section-title">Servicios más solicitados</h2>
              {interest.length === 0 ? (
                <p className="muted">Sin pedidos en el periodo.</p>
              ) : (
                <RankBars rows={interest.map((r) => ({ label: r.label, value: r.value, display: r.value }))} />
              )}
            </div>
            <div className="card">
              <h2 className="section-title">Lo que más tocan</h2>
              {data.events.length === 0 ? (
                <p className="muted">Todavía no hay interacciones.</p>
              ) : (
                <RankBars
                  rows={data.events.slice(0, 10).map((e) => ({
                    label: `${EVENT_LABELS[e.name] ?? e.name}${e.label ? `: ${e.label}` : ""}`,
                    value: e.count,
                    display: e.count,
                  }))}
                />
              )}
            </div>
          </div>

          <div className="card table-card mt-4">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Página</th>
                  <th>Vistas</th>
                  <th>Tiempo promedio</th>
                </tr>
              </thead>
              <tbody>
                {data.top_pages.map((page) => (
                  <tr key={page.path}>
                    <td data-label="Página">{PAGE_LABELS[page.path] ?? page.path}</td>
                    <td data-label="Vistas">{page.views}</td>
                    <td data-label="Tiempo promedio">{duration(page.avg_seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.referrers.length > 0 && (
            <div className="card mt-4">
              <h2 className="section-title">De dónde llegan</h2>
              <RankBars rows={data.referrers.map((r) => ({ label: r.host, value: r.visits, display: r.visits }))} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function AdminVisitas() {
  return (
    <AdminOnly>
      <Visitas />
    </AdminOnly>
  );
}
