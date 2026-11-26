import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, Gift } from "lucide-react";
import { getMyBonus } from "../../api/bonus";
import type { Bonus } from "../../api/types";

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
}

/** Mi cuenta: the welcome bonus, while it can still be used. */
export function MyBonusCard() {
  const [bonus, setBonus] = useState<Bonus | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    getMyBonus()
      .then(setBonus)
      .catch(() => setBonus(null));
  }, []);

  if (!bonus || bonus.status !== "active") return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(bonus!.code);
      setCopied(true);
    } catch {
      // clipboard blocked: the code stays on screen
    }
  }

  return (
    <section className="card bonus-card mt-4" aria-labelledby="bonus-title">
      <Gift className="bonus-card__icon" aria-hidden="true" />
      <div className="bonus-card__body">
        <p className="xp-eyebrow" id="bonus-title">
          Tu bonificación de bienvenida
        </p>
        <p className="bonus-card__value">{bonus.percent} % en tu próxima impresión o compra de papelería</p>
        <p className="muted small">
          Se aplica sola cuando pides con tu cuenta. Un solo uso, válida hasta el {shortDate(bonus.expires_at)}.
        </p>
        <div className="bonus-card__actions">
          <button type="button" className="bonus-card__code" onClick={() => void copy()} aria-label={`Copiar el código ${bonus.code}`}>
            <span>{bonus.code}</span>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          </button>
          <Link to="/impresiones?tipo=normal&tinta=color" className="btn btn-primary btn-sm">
            Usarla ahora
          </Link>
        </div>
      </div>
    </section>
  );
}
