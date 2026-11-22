import { useEffect, useState } from "react";
import { CONSENT_CHANGE_EVENT, openCookiePreferences, readConsent } from "../../lib/consent";
import { PageHeader } from "../../components/ui/PageHeader";

interface StoredItem {
  key: string;
  where: string;
  purpose: string;
  lasts: string;
}

// Every key the app writes in the browser. Keep in sync with the storage keys under src/.
const NECESSARY: StoredItem[] = [
  {
    key: "elite:consent",
    where: "localStorage",
    purpose: "Guarda esta elección sobre cookies.",
    lasts: "Hasta que la cambies o borres los datos del sitio",
  },
  {
    key: "elite:cart",
    where: "localStorage",
    purpose: "Tu carrito de papelería.",
    lasts: "Hasta que lo vacíes, hagas el pedido o borres los datos del sitio",
  },
  {
    key: "elite:auth y elite:auth:user",
    where: "localStorage",
    purpose: "Tu sesión cuando entras a Mi cuenta o al panel de la tienda.",
    lasts: "Hasta que cierres sesión",
  },
  {
    key: "elite:idempotency:*",
    where: "sessionStorage",
    purpose: "Evita que un pedido se envíe dos veces si pulsas el botón de nuevo.",
    lasts: "Hasta que cierres la pestaña o termine el pedido",
  },
  {
    key: "elite:intro:seen",
    where: "sessionStorage",
    purpose: "Recuerda que ya viste la animación de entrada para no repetirla.",
    lasts: "Hasta que cierres la pestaña",
  },
];

const FUNCTIONAL: StoredItem[] = [
  {
    key: "elite:tour:seen",
    where: "localStorage",
    purpose: "Recuerda que ya viste el recorrido guiado.",
    lasts: "Hasta que lo desactives o borres los datos del sitio",
  },
  {
    key: "elite:amounts:hidden",
    where: "localStorage",
    purpose: "Recuerda tu preferencia de ocultar montos en el panel.",
    lasts: "Hasta que lo desactives o borres los datos del sitio",
  },
];

function StorageTable({ items, label }: { items: StoredItem[]; label: string }) {
  return (
    <div className="policy__scroll">
      <table className="policy__table">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <th scope="col">Nombre</th>
            <th scope="col">Dónde</th>
            <th scope="col">Para qué</th>
            <th scope="col">Cuánto dura</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.key}>
              <th scope="row">
                <code>{item.key}</code>
              </th>
              <td>{item.where}</td>
              <td>{item.purpose}</td>
              <td>{item.lasts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function useConsentLabel(): string {
  const [label, setLabel] = useState(() => describe());
  useEffect(() => {
    const update = () => setLabel(describe());
    window.addEventListener(CONSENT_CHANGE_EVENT, update);
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, update);
  }, []);
  return label;
}

function describe(): string {
  const consent = readConsent();
  if (!consent) return "Todavía no has elegido.";
  return consent.functional ? "Aceptaste las necesarias y las funcionales." : "Elegiste solo las necesarias.";
}

export function Cookies() {
  const current = useConsentLabel();
  return (
    <div className="container mt-6 mb-6 policy">
      <PageHeader title="Política de cookies" subtitle="Qué guardamos en tu navegador y para qué." />

      <div className="card stack">
        <p>
          Este sitio no usa cookies de analítica ni de publicidad, y no comparte datos con terceros para esos fines.
          Lo que guardamos vive en el almacenamiento de tu navegador y nunca sale de tu equipo salvo lo que envías en
          un pedido. Contamos las visitas de forma anónima (qué páginas se ven y cuánto tiempo), sin cookies, sin
          guardar nada en tu equipo y sin datos que te identifiquen.
        </p>
        <p>
          <strong>Tu elección actual:</strong> {current}
        </p>
        <div>
          <button type="button" className="btn btn-secondary" onClick={openCookiePreferences}>
            Preferencias de cookies
          </button>
        </div>
      </div>

      <section className="card stack mt-4" aria-labelledby="necesarias">
        <h2 id="necesarias">Necesarias</h2>
        <p>Siempre activas, porque sin ellas la tienda no funciona.</p>
        <StorageTable items={NECESSARY} label="Datos necesarios" />
      </section>

      <section className="card stack mt-4" aria-labelledby="funcionales">
        <h2 id="funcionales">Funcionales</h2>
        <p>Opcionales. Solo se guardan si las aceptas, y si las desactivas las borramos.</p>
        <StorageTable items={FUNCTIONAL} label="Datos funcionales" />
      </section>

      <section className="card stack mt-4" aria-labelledby="control">
        <h2 id="control">Cómo borrarlas</h2>
        <p>
          Puedes cambiar tu elección en cualquier momento con el botón de preferencias, en el pie de cada página.
          También puedes borrar los datos del sitio desde los ajustes de tu navegador.
        </p>
      </section>
    </div>
  );
}
