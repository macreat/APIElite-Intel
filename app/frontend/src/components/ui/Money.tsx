import { formatCOP } from "../../lib/money";
import { HIDDEN_AMOUNT, useAmountPrivacy } from "../../state/AmountPrivacy";

export function Money({ amountCop, reference = false }: { amountCop: number; reference?: boolean }) {
  const { hidden } = useAmountPrivacy();
  if (hidden) {
    return <span aria-label="Monto oculto">{HIDDEN_AMOUNT}</span>;
  }
  return (
    <span>
      {formatCOP(amountCop)}
      {reference && <span className="reference-note"> (valor de referencia)</span>}
    </span>
  );
}
