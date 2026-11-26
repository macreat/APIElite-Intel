import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Gift } from "lucide-react";
import { checkBonus, getMyBonus } from "../../api/bonus";
import { ApiError } from "../../api/client";
import type { Bonus, BonusService } from "../../api/types";
import { bonusDiscount } from "../../lib/bonus";
import { useAuth } from "../../state/AuthContext";
import { Money } from "./Money";

export interface AppliedBonus {
  code: string;
  percent: number;
  /** The signed-in customer's own bonus: the API applies it without the code being typed. */
  automatic: boolean;
}

interface Props {
  service: BonusService;
  totalCop: number | null;
  value: AppliedBonus | null;
  onChange: (bonus: AppliedBonus | null) => void;
}

/**
 * The welcome bonus on an order form: applied by itself for a signed-in customer who still has
 * it, otherwise a code field. Guests see how to earn one.
 */
export function BonusField({ service, totalCop, value, onChange }: Props) {
  const { isAuthenticated } = useAuth();
  const [mine, setMine] = useState<Bonus | null>(null);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setMine(null);
      return;
    }
    let alive = true;
    getMyBonus()
      .then((bonus) => {
        if (!alive) return;
        setMine(bonus);
        if (bonus && bonus.status === "active" && bonus.services.includes(service)) {
          onChange({ code: bonus.code, percent: bonus.percent, automatic: true });
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // onChange is a state setter from the parent; re-running on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, service]);

  async function apply(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) return;
    setChecking(true);
    setError(null);
    try {
      const bonus = await checkBonus(code, service);
      onChange({ code: bonus.code, percent: bonus.percent, automatic: false });
      setCode("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No pudimos revisar el código. Intenta de nuevo.");
    } finally {
      setChecking(false);
    }
  }

  const discount = value ? bonusDiscount(totalCop, value.percent) : 0;

  if (value) {
    return (
      <div className="bonus bonus--applied" role="status">
        <Gift aria-hidden="true" />
        <div className="bonus__text">
          <strong>
            Bonificación del {value.percent} %{discount > 0 && <> · −<Money amountCop={discount} /></>}
          </strong>
          <span className="muted small">
            {value.automatic ? "Tu bonificación de bienvenida se aplica sola en este pedido." : `Código ${value.code}`}
          </span>
        </div>
        {!value.automatic && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(null)}>
            Quitar
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bonus">
      <form className="bonus__form" onSubmit={apply} noValidate>
        <label htmlFor={`bonus-${service}`} className="label">
          Código de bonificación (opcional)
        </label>
        <div className="bonus__row">
          <input
            id={`bonus-${service}`}
            className={`field${error ? " field--invalid" : ""}`}
            value={code}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="ELITE-XXXXXX"
            aria-describedby={`bonus-${service}-hint`}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
              setError(null);
            }}
          />
          <button type="submit" className="btn btn-secondary" disabled={checking || !code.trim()}>
            {checking ? "Revisando" : "Aplicar"}
          </button>
        </div>
        <span id={`bonus-${service}-hint`} className={error ? "field-error" : "muted small"}>
          {error ??
            (isAuthenticated
              ? mine && mine.status === "used"
                ? "Ya usaste tu bonificación de bienvenida."
                : "Si tienes un código, escríbelo aquí."
              : null)}
          {!error && !isAuthenticated && (
            <>
              <Link to="/cuenta">Crea tu cuenta</Link> y recibe 10 % en tu próxima impresión o compra de papelería.
            </>
          )}
        </span>
      </form>
    </div>
  );
}
