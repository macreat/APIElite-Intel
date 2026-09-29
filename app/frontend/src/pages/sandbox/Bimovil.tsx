import { useState } from "react";
import type { FormEvent } from "react";

/**
 * Standalone practice page that mimics a generic top-up portal so the local
 * agent's desktop executor can be demonstrated end to end without touching
 * the real Bimovil provider. Field ids match the agent's default selector
 * map (BIMOVIL_SELECTORS in design.md).
 */
export function Bimovil() {
  const [operator, setOperator] = useState("claro");
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    // Deliberately unbranded and light: it stands in for a third-party portal, not for Elite.
    <div className="practice-portal">
      <div className="practice-portal__inner">
        <div className="practice-portal__banner" role="note">
          Página de práctica. No es Bimóvil y no hace recargas reales.
        </div>
        <div className="practice-portal__panel">
          <h1>Recargas</h1>
          <form onSubmit={handleSubmit} className="stack mt-4">
            <div className="form-row">
              <label htmlFor="operator">Operador</label>
              <select id="operator" className="field" value={operator} onChange={(event) => setOperator(event.target.value)}>
                <option value="claro">Claro</option>
                <option value="movistar">Movistar</option>
                <option value="tigo">Tigo</option>
                <option value="wom">WOM</option>
              </select>
            </div>
            <div className="form-row">
              <label htmlFor="phone">Número</label>
              <input
                id="phone"
                className="field"
                inputMode="numeric"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </div>
            <div className="form-row">
              <label htmlFor="amount">Monto</label>
              <input
                id="amount"
                className="field"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Confirmar recarga
            </button>
            {submitted && (
              <p role="status" className="muted" data-testid="practice-submitted">
                Simulación: aquí el operador habría confirmado la recarga en Bimóvil.
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
