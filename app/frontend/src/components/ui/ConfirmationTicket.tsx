import { Link } from "react-router-dom";
import { CircleCheck, Hourglass } from "lucide-react";
import type { TransferDetails } from "../../api/types";
import { Money } from "./Money";
import { TransferInstructions } from "./TransferInstructions";

interface ConfirmationTicketProps {
  trackingCode: string;
  amountCop: number;
  pickupCode?: string | null;
  note?: string;
  /** Set when the order waits for a bank transfer: shows how to pay instead of "confirmed". */
  transfer?: TransferDetails | null;
  /** What to transfer now: the deposit, or the total. */
  amountDueCop?: number;
}

/** The moment an order locks in: a mint check, the codes the customer needs, and the next step. */
export function ConfirmationTicket({ trackingCode, amountCop, pickupCode, note, transfer, amountDueCop }: ConfirmationTicketProps) {
  const awaitingTransfer = Boolean(transfer);
  return (
    <div className="stack">
      <div className="card text-center confirmation">
        <span className={`success-mark${awaitingTransfer ? " success-mark--waiting" : ""}`} aria-hidden="true">
          {awaitingTransfer ? <Hourglass /> : <CircleCheck />}
        </span>
        <h2>{awaitingTransfer ? "Pedido registrado" : "Pedido confirmado"}</h2>
        <p className="muted mt-2">
          {awaitingTransfer
            ? "Transfiere el valor con el código del pedido en la descripción y avísanos aquí abajo."
            : pickupCode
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
          <span>Total del pedido</span>
          {amountCop > 0 ? <Money amountCop={amountCop} /> : <span>Por cotizar</span>}
        </p>
        {note && <p className="muted">{note}</p>}
        <Link to={`/pedido/${trackingCode}`} className={`btn btn-block mt-3 ${awaitingTransfer ? "btn-secondary" : "btn-primary"}`}>
          Seguir mi pedido
        </Link>
      </div>
      {transfer && (
        <TransferInstructions trackingCode={trackingCode} amountCop={amountCop} amountDueCop={amountDueCop ?? amountCop} transfer={transfer} />
      )}
    </div>
  );
}
