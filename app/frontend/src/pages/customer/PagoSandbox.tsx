import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { decideSandboxCheckout, getSandboxCheckout } from "../../api/payments";
import type { SandboxPaymentSummary } from "../../api/types";
import { Money } from "../../components/ui/Money";
import { Spinner, ErrorNote } from "../../components/ui/Feedback";
import { PageHeader } from "../../components/ui/PageHeader";

export function PagoSandbox() {
  const { token } = useParams<{ token: string }>();
  const [summary, setSummary] = useState<SandboxPaymentSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [decision, setDecision] = useState<"approve" | "decline" | null>(null);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!token) return;
    getSandboxCheckout(token)
      .then(setSummary)
      .catch((err) => setError(err instanceof Error ? err.message : "No encontramos este pago."));
  }, [token]);

  async function handleDecision(next: "approve" | "decline") {
    if (!token) return;
    setWorking(true);
    setError(null);
    try {
      const response = await decideSandboxCheckout(token, next);
      setDecision(next);
      setSummary((current) => (current ? { ...current, status: response.status } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos procesar la decisión.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="container mt-6 mb-6">
      <div className="callout">Pasarela de prueba. Ningún cobro real ocurre aquí.</div>

      {error && <ErrorNote message={error} />}
      {!summary && !error && <Spinner label="Cargando el pago" />}

      {summary && (
        <div className="card mt-4">
          <PageHeader title="Confirma el pago" subtitle="Pasarela de prueba: no se cobra dinero real." />
          <p className="mt-3">
            Monto: <Money amountCop={summary.amount_cop} />
          </p>
          {decision ? (
            <p className="mt-4">
              {decision === "approve"
                ? "Pago aprobado. Ya puedes cerrar esta pestaña y seguir tu pedido desde el enlace de seguimiento."
                : "Pago rechazado. Puedes volver a intentarlo desde la tienda."}
            </p>
          ) : (
            <div className="row mt-4">
              <button type="button" className="btn btn-primary" disabled={working} onClick={() => handleDecision("approve")}>
                Aprobar
              </button>
              <button type="button" className="btn btn-danger" disabled={working} onClick={() => handleDecision("decline")}>
                Rechazar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
