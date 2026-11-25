import { useState } from "react";
import { Check, Copy, Landmark, QrCode } from "lucide-react";
import { reportTransfer } from "../../api/orders";
import type { TransferDetails } from "../../api/types";
import { ApiError } from "../../api/client";
import { usePaymentMethods } from "../../hooks/useOnlinePayments";
import { formatCOP } from "../../lib/money";
import { Money } from "./Money";
import { ErrorNote } from "./Feedback";

/**
 * Paying half does not halve the order: a $50.000 top-up is still a $50.000 top-up. The customer
 * agrees to pay that share of the total now and the rest on delivery.
 */
export function DepositNote({ totalCop, dueCop, percent }: { totalCop: number; dueCop: number; percent: number }) {
  return (
    <p className="callout deposit-note" role="note">
      Aceptas pagar el {percent} % del valor total: transfieres {formatCOP(dueCop)} ahora y pagas{" "}
      {formatCOP(totalCop - dueCop)} al recibir. Tu pedido sigue siendo por {formatCOP(totalCop)} completos.
    </p>
  );
}

interface TransferInstructionsProps {
  trackingCode: string;
  amountCop: number;
  /** The deposit when paying half now; the total otherwise. */
  amountDueCop?: number;
  transfer: TransferDetails;
  reportedAt?: string | null;
  onReported?: (reportedAt: string) => void;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked: the value is on screen to copy by hand
    }
  }
  return (
    <button type="button" className="icon-btn" onClick={copy} aria-label={copied ? `${label} copiado` : `Copiar ${label}`}>
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </button>
  );
}

/** How to pay a transfer order, and the "Ya transferí" button that alerts the store. */
export function TransferInstructions({ trackingCode, amountCop, amountDueCop, transfer, reportedAt, onReported }: TransferInstructionsProps) {
  const due = amountDueCop ?? amountCop;
  const isDeposit = due < amountCop;
  const percent = usePaymentMethods().deposit_percent ?? 50;
  const [reported, setReported] = useState<string | null>(reportedAt ?? null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleReport() {
    setWorking(true);
    setError(null);
    try {
      const order = await reportTransfer(trackingCode);
      const at = order.transfer_reported_at ?? new Date().toISOString();
      setReported(at);
      onReported?.(at);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No pudimos avisar a la tienda. Intenta de nuevo.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="transfer card" aria-labelledby={`transfer-${trackingCode}`}>
      <div className="transfer__head">
        <span className="icon-badge" aria-hidden="true">
          <Landmark />
        </span>
        <div>
          <h3 id={`transfer-${trackingCode}`}>Paga por transferencia</h3>
          <p className="muted">
            Preparamos tu pedido apenas confirmemos el dinero. Tienes {transfer.expires_in_hours} horas para transferir.
          </p>
        </div>
      </div>
      <dl className="transfer__list">
        <div>
          <dt>{transfer.bank ?? "Cuenta"}</dt>
          <dd>
            <strong className="transfer__value">{transfer.account}</strong>
            <CopyButton value={transfer.account} label="número de cuenta" />
          </dd>
        </div>
        {transfer.holder && (
          <div>
            <dt>Titular</dt>
            <dd>{transfer.holder}</dd>
          </div>
        )}
        {isDeposit && (
          <div>
            <dt>Valor total del pedido</dt>
            <dd>
              <Money amountCop={amountCop} />
            </dd>
          </div>
        )}
        <div>
          <dt>{isDeposit ? `Anticipo a transferir (${percent} %)` : "Valor"}</dt>
          <dd>
            <strong className="transfer__value">
              <Money amountCop={due} />
            </strong>
          </dd>
        </div>
        {isDeposit && (
          <div>
            <dt>Pagas al recibir</dt>
            <dd>
              <Money amountCop={amountCop - due} />
            </dd>
          </div>
        )}
        <div>
          <dt>Descripción</dt>
          <dd>
            <strong className="transfer__value transfer__code">{trackingCode}</strong>
            <CopyButton value={trackingCode} label="código del pedido" />
          </dd>
        </div>
      </dl>
      {isDeposit && <DepositNote totalCop={amountCop} dueCop={due} percent={percent} />}
      {transfer.qr_url ? (
        <figure className="transfer__qr-image">
          <img src={transfer.qr_url} alt={`Código QR para pagar a ${transfer.bank ?? "la cuenta"} ${transfer.account}`} />
          <figcaption className="muted">Escanéalo desde tu app del banco o Nequi.</figcaption>
        </figure>
      ) : (
        <p className="transfer__qr muted">
          <QrCode aria-hidden="true" /> Muy pronto también podrás pagar con código QR.
        </p>
      )}
      {reported ? (
        <p className="callout" role="status">
          Avisamos a la tienda. Te confirmamos por WhatsApp y SMS apenas veamos el dinero.
        </p>
      ) : (
        <button type="button" className="btn btn-primary btn-block" onClick={handleReport} disabled={working}>
          {working ? "Avisando" : "Ya hice la transferencia"}
        </button>
      )}
      {error && <ErrorNote message={error} />}
    </section>
  );
}
