import { formatCOP } from "../../lib/money";

export function Money({ amountCop, reference = false }: { amountCop: number; reference?: boolean }) {
  return (
    <span>
      {formatCOP(amountCop)}
      {reference && <span className="reference-note"> (valor de referencia)</span>}
    </span>
  );
}
