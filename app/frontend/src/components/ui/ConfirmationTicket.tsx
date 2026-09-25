import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Money } from "./Money";

interface ConfirmationTicketProps {
  trackingCode: string;
  amountCop: number;
  pickupCode?: string | null;
  note?: string;
}

/**
 * The order-confirmation headline is the other place (besides the hero) that
 * uses the "out of register" signature effect. Here it animates INTO
 * register on mount to read as the moment the order locks in.
 */
export function ConfirmationTicket({ trackingCode, amountCop, pickupCode, note }: ConfirmationTicketProps) {
  const [registered, setRegistered] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setRegistered(true), 60);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="ticket text-center">
      <h2 className={`signature${registered ? " signature--registered" : ""}`}>Pedido confirmado</h2>
      <p className="mt-3">
        {pickupCode
          ? "Con el código de seguimiento ves el estado de tu pedido. El código de retiro lo muestras en el mostrador."
          : "Con este código ves el estado de tu pedido en cualquier momento."}
      </p>
      <p className="muted mt-3">Código de seguimiento</p>
      <p className="big-code" data-testid="tracking-code">{trackingCode}</p>
      {pickupCode && (
        <p className="mt-3">
          Código de retiro: <span className="big-code" data-testid="pickup-code">{pickupCode}</span>
        </p>
      )}
      <p className="mt-3">
        Total: <Money amountCop={amountCop} />
      </p>
      {note && <p className="muted mt-3">{note}</p>}
      <Link to={`/pedido/${trackingCode}`} className="btn btn-primary mt-4">
        Seguir mi pedido
      </Link>
    </div>
  );
}
