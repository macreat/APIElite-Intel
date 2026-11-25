import { useEffect, useState } from "react";
import { Check, Copy, Star } from "lucide-react";
import { useStoreInfo } from "../../hooks/useStoreInfo";
import { trackEvent } from "../../lib/analytics";

/** Short, ready-to-paste reviews. Google does not let a link pre-fill the text, so the page copies it. */
const MESSAGES = [
  "Excelente servicio en Élité Intel: rápidos y muy amables. Recomendados.",
  "Hice mi recarga desde la casa y en minutos estaba lista. ¡Muy buen servicio!",
  "Imprimieron mis documentos rápido y con buena calidad. Todo listo al llegar.",
  "Buena atención y precios justos en papelería, recargas e impresiones.",
];

/**
 * The page behind the review QR on the business card: one tap copies a short review and opens
 * the shop on Google Maps to rate it with five stars.
 */
export function Resena() {
  const info = useStoreInfo();
  const [selected, setSelected] = useState(0);
  const [copied, setCopied] = useState(false);
  const reviewUrl = info?.review_url ?? info?.maps_url ?? "https://www.google.com/maps";

  // Each printed QR carries its own ?src= (qr-mostrador, tarjeta...), so the console counts
  // the scans of every piece separately under "Lo que más tocan".
  useEffect(() => {
    const source = new URLSearchParams(window.location.search).get("src");
    if (source && /^[a-z0-9-]{1,40}$/.test(source)) trackEvent("review_qr_scan", source);
  }, []);

  async function copy(): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(MESSAGES[selected]);
      setCopied(true);
      return true;
    } catch {
      return false; // clipboard blocked: the message stays on screen to copy by hand
    }
  }

  async function rate() {
    await copy();
    trackEvent("review_click", String(selected + 1));
    window.open(reviewUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="container mt-6 mb-6 review">
      <div className="review__stars" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Star key={i} />
        ))}
      </div>
      <h1 className="text-center">¿Cómo te atendimos?</h1>
      <p className="muted text-center">
        Tu reseña en Google ayuda a que más vecinos de Pasto encuentren Élité Intel. Toma 20 segundos.
      </p>

      <fieldset className="review__options">
        <legend className="label">1. Elige un mensaje (o escribe el tuyo en Google)</legend>
        {MESSAGES.map((message, index) => (
          <label key={message} className={`pay-option${selected === index ? " pay-option--selected" : ""}`}>
            <input
              type="radio"
              name="review-message"
              className="sr-only"
              checked={selected === index}
              onChange={() => {
                setSelected(index);
                setCopied(false);
              }}
            />
            <span className="pay-option__text">{message}</span>
          </label>
        ))}
      </fieldset>

      <p className="label mt-4">2. Califícanos con 5 estrellas y pega el mensaje</p>
      <button type="button" className="btn btn-primary btn-block review__cta" onClick={() => void rate()}>
        <Star aria-hidden="true" /> Calificar en Google
      </button>
      <button type="button" className="btn btn-ghost btn-block mt-2" onClick={() => void copy()}>
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        {copied ? "Mensaje copiado: pégalo en Google" : "Solo copiar el mensaje"}
      </button>
    </div>
  );
}
