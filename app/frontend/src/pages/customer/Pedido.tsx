import { useParams } from "react-router-dom";
import { useTrackingPoll } from "../../hooks/useTrackingPoll";
import { StatusChip } from "../../components/ui/StatusChip";
import { Money } from "../../components/ui/Money";
import { Spinner, ErrorNote } from "../../components/ui/Feedback";
import { statusLabel } from "../../lib/statusLabels";
import { TransferInstructions } from "../../components/ui/TransferInstructions";

const PAYMENT_LABELS: Record<string, string> = {
  store: "En la tienda",
  cod: "Contraentrega",
  transfer: "Transferencia",
  online: "En línea",
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}

export function Pedido() {
  const { tracking } = useParams<{ tracking: string }>();
  const { order, loading, error } = useTrackingPoll(tracking);

  if (loading) {
    return (
      <div className="container mt-6">
        <Spinner label="Buscando tu pedido" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="container mt-6">
        <ErrorNote message={error ?? "No encontramos un pedido con ese código."} />
      </div>
    );
  }

  return (
    <div className="container mt-6 mb-6">
      <div className="row-between">
        <h1>Pedido {order.tracking_code}</h1>
        <StatusChip status={order.status} />
      </div>
      <p className="mt-2">
        Total: {order.amount_cop > 0 ? <Money amountCop={order.amount_cop} /> : "por cotizar"}
        <span className="muted"> · {PAYMENT_LABELS[order.payment_method] ?? order.payment_method}</span>
      </p>
      {order.discount_cop ? (
        <p className="muted small">
          Incluye tu bonificación: −<Money amountCop={order.discount_cop} />
        </p>
      ) : null}
      {order.transfer && (
        <div className="mt-4">
          <TransferInstructions
            trackingCode={order.tracking_code}
            amountCop={order.amount_cop}
            amountDueCop={order.amount_due_cop}
            transfer={order.transfer}
            reportedAt={order.transfer_reported_at}
          />
        </div>
      )}
      {order.pickup_code && (
        <p>
          Código de retiro: <span className="big-code">{order.pickup_code}</span>
        </p>
      )}
      {order.customer_phone_masked && <p className="muted">Celular: {order.customer_phone_masked}</p>}

      {order.closing_message && (
        <section className="card closing-message mt-4" aria-labelledby="closing-title">
          <p className="xp-eyebrow" id="closing-title">Mensaje de la tienda</p>
          <p className="closing-message__text">{order.closing_message}</p>
          <p className="muted small">Élité Intel · Cra 32 # 10-48, Pasto</p>
        </section>
      )}

      <h2 className="mt-6">Seguimiento</h2>
      <ol className="timeline mt-4">
        {order.timeline.map((event, index) => (
          <li key={`${event.to_status}-${index}`}>
            <time dateTime={event.at}>{formatTime(event.at)}</time>
            <strong>{statusLabel(event.to_status)}</strong>
            {event.reason && <p className="muted">{event.reason}</p>}
          </li>
        ))}
      </ol>

      {order.notifications.length > 0 && (
        <>
          <h2 className="mt-6">Notificaciones</h2>
          <ul className="stack mt-3">
            {order.notifications.map((notification, index) => (
              <li key={index} className="card">
                <p>{notification}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
