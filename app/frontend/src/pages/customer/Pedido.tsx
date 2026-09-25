import { useParams } from "react-router-dom";
import { useTrackingPoll } from "../../hooks/useTrackingPoll";
import { StatusChip } from "../../components/ui/StatusChip";
import { Money } from "../../components/ui/Money";
import { Spinner, ErrorNote } from "../../components/ui/Feedback";
import { statusLabel } from "../../lib/statusLabels";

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
        Total: <Money amountCop={order.amount_cop} />
      </p>
      {order.pickup_code && (
        <p>
          Código de retiro: <span className="big-code">{order.pickup_code}</span>
        </p>
      )}
      {order.customer_phone_masked && <p className="muted">Celular: {order.customer_phone_masked}</p>}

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
              <li key={index} className="ticket">
                <p>{notification}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
