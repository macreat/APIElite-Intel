import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTour } from "../../state/TourContext";

interface TourStep {
  targetId: string;
  title: string;
  body: string;
}

const STEPS: TourStep[] = [
  {
    targetId: "tour-target-recargas",
    title: "Recargas",
    body: "Elige el operador, el número y el plan. Pagas por transferencia, QR o contraentrega.",
  },
  {
    targetId: "tour-target-impresiones",
    title: "Impresiones",
    body: "Sube tus archivos, revisa el precio al momento y recoge con tu código.",
  },
  {
    targetId: "tour-target-tienda",
    title: "Papelería",
    body: "Busca productos, arma tu carrito y paga en línea o al recoger en tienda.",
  },
];

export function DiscoveryTour() {
  const tour = useTour();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // First visit: open on the home page only, where the three targets live.
  const { seen, open, start } = tour;
  useEffect(() => {
    if (!seen && !open && pathname === "/") start();
  }, [seen, open, pathname, start]);

  useEffect(() => {
    if (!tour.open) return undefined;
    const step = STEPS[tour.stepIndex];
    const target = step ? document.getElementById(step.targetId) : null;
    target?.classList.add("tour-highlight");
    return () => {
      target?.classList.remove("tour-highlight");
    };
  }, [tour.open, tour.stepIndex]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (!tour.open) return;
      if (event.key === "Escape") tour.skip();
      if (event.key === "Enter" || event.key === "ArrowRight") tour.next();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [tour]);

  if (!tour.open) return null;

  const step = STEPS[tour.stepIndex];
  const isLast = tour.stepIndex === tour.totalSteps - 1;

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-label="Descubre cómo funciona">
      <div className="tour-card">
        <p className="muted">
          Paso {tour.stepIndex + 1} de {tour.totalSteps}
        </p>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="tour-card__actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={tour.skip}>
            Saltar
          </button>
          {isLast ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                tour.finish();
                navigate("/recargas");
              }}
            >
              Probar una recarga
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={tour.next}>
              Siguiente
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
