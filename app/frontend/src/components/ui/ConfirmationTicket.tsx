import { Link } from "react-router-dom";
import { CircleCheck } from "lucide-react";
import { Money } from "./Money";

interface ConfirmationTicketProps {
  trackingCode: string;
  amountCop: number;
  pickupCode?: string | null;
  note?: string;
}

/** The moment an order locks in: a mint check, the codes the customer needs, and the next step. */
export function ConfirmationTicket({ trackingCode, amountCop, pickupCode, note }: ConfirmationTicketProps) {
  return (
    <div className="card text-center confirmation">
      <span className="success-mark" aria-hidden="true">
        <CircleCheck />
      </span>
      <h2>Pedido confirmado</h2>
      <p className="muted mt-2">
        {pickupCode
          ? "Con el código de seguimiento ves el estado. El código de retiro lo muestras en el mostrador."
          : "Con este código ves el estado de tu pedido en cualquier momento."}
      </p>
      <div className={`code-grid${pickupCode ? " code-grid--two" : ""}`}>
        <div>
          <p className="muted">Código de seguimiento</p>
          <p className="big-code" data-testid="tracking-code">
            {trackingCode}
          </p>
        </div>
        {pickupCode && (
          <div>
            <p className="muted">Código de retiro</p>
            <p className="big-code big-code--accent" data-testid="pickup-code">
              {pickupCode}
            </p>
          </div>
        )}
      </div>
      <p className="total-line">
        <span>Total</span>
        <Money amountCop={amountCop} />
      </p>
      {note && <p className="muted">{note}</p>}
      <Link to={`/pedido/${trackingCode}`} className="btn btn-primary btn-block mt-3">
        Seguir mi pedido
      </Link>
    </div>
  );
}
