import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Banknote, Clock, Landmark, MapPin, MessageCircle, Navigation, Signpost, Smartphone } from "lucide-react";
import type { StoreInfo } from "../api/types";
import { trackEvent } from "../lib/analytics";
import { whatsappLink } from "../lib/whatsapp";
import { mapsDirectionsUrl } from "../hooks/useStoreInfo";

/* ------------------------------------------------------------------ Recarga desde tu casa */

export function RecargaCasa({ transferReady }: { transferReady: boolean }) {
  return (
    <section className="xp-casa container container--site" aria-labelledby="casa-title">
      <div className="xp-casa__copy">
        <p className="xp-eyebrow">Recarga desde tu casa</p>
        <h2 id="casa-title">Recarga sin salir de casa. Te avisamos por WhatsApp.</h2>
        <p className="muted">
          Eliges operador, número y plan con los precios de Bemóvil. Pagas por transferencia o contraentrega y el
          operador hace la recarga apenas confirma tu pago.
        </p>
        <div className="xp-casa__actions">
          <Link to="/recargas" className="btn btn-bubble" onClick={() => trackEvent("cta_recarga_casa", "recargas")}>
            Recargar ahora
          </Link>
          <Link to="/servicios" className="btn btn-ghost xp-casa__more" onClick={() => trackEvent("cta_recarga_casa", "servicios")}>
            Conoce todos nuestros servicios Bemóvil <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </div>
      <ol className="xp-casa__steps">
        <li>
          <span className="icon-badge" aria-hidden="true">
            <Smartphone />
          </span>
          <div>
            <strong>Elige tu recarga</strong>
            <span className="muted">Claro, Movistar, Tigo, WOM y más, con paquetes todo incluido.</span>
          </div>
        </li>
        <li>
          <span className="icon-badge" aria-hidden="true">
            {transferReady ? <Landmark /> : <Banknote />}
          </span>
          <div>
            <strong>{transferReady ? "Transfiere o paga contraentrega" : "Paga contraentrega"}</strong>
            <span className="muted">
              {transferReady
                ? "Con el código del pedido en la descripción, y nos avisas con un toque."
                : "Pagas en efectivo cuando la recarga esté hecha."}
            </span>
          </div>
        </li>
        <li>
          <span className="icon-badge" aria-hidden="true">
            <MessageCircle />
          </span>
          <div>
            <strong>Listo, te confirmamos</strong>
            <span className="muted">Recibes la confirmación por WhatsApp y SMS con tu código de seguimiento.</span>
          </div>
        </li>
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------ Products */

function Art({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 120 90" className="xp-prod__art" aria-hidden="true">
      {children}
    </svg>
  );
}

const PRODUCTS: Array<{ title: string; hint: string; to: string; label: string; art: ReactNode }> = [
  {
    title: "Bolígrafos",
    hint: "Negros, de colores y retráctiles",
    to: "/tienda?q=boligrafo",
    label: "boligrafos",
    art: (
      <Art>
        <path d="M22 70 L86 18 L96 28 L32 80 L18 84 Z" />
        <path d="M86 18 L92 12 L102 22 L96 28" />
        <path d="M22 70 L32 80" />
        <path d="M40 66 L84 30" className="xp-prod__accent" />
        <path d="M58 76 L104 38" opacity="0.5" />
      </Art>
    ),
  },
  {
    title: "Resmas de papel",
    hint: "Carta y oficio, por resma o caja",
    to: "/tienda?q=resma",
    label: "resmas",
    art: (
      <Art>
        <path d="M20 48 L60 30 L100 48 L60 66 Z" />
        <path d="M20 48 L20 62 L60 80 L100 62 L100 48" />
        <path d="M20 55 L60 73 L100 55" opacity="0.5" />
        <path d="M44 41 L76 55" className="xp-prod__accent" />
        <path d="M30 34 L60 20 L90 34" opacity="0.4" />
      </Art>
    ),
  },
  {
    title: "Sobres de manila",
    hint: "Carta y oficio para tus documentos",
    to: "/tienda?q=sobre%20manila",
    label: "sobres",
    art: (
      <Art>
        <rect x="22" y="22" width="76" height="52" rx="3" />
        <path d="M22 26 L60 52 L98 26" />
        <circle cx="60" cy="52" r="4" className="xp-prod__accent" />
        <path d="M60 56 C 64 62, 56 64, 62 70" className="xp-prod__accent" />
      </Art>
    ),
  },
  {
    title: "Accesorios para celular",
    hint: "Audífonos, cables de datos y cargadores",
    to: "/tienda?categoria=accesorios-celular",
    label: "accesorios-celular",
    art: (
      <Art>
        <rect x="18" y="30" width="26" height="34" rx="5" />
        <path d="M26 64 L26 72 M36 64 L36 72" />
        <path d="M31 30 C 31 14, 66 12, 70 34 C 72 50, 92 52, 96 40" className="xp-prod__accent" />
        <circle cx="84" cy="66" r="9" />
        <circle cx="102" cy="66" r="9" />
        <path d="M84 57 C 86 46, 100 46, 102 57" />
      </Art>
    ),
  },
  {
    title: "Tecnología",
    hint: "Mouse, teclados y memorias USB",
    to: "/tienda?categoria=tecnologia",
    label: "tecnologia",
    art: (
      <Art>
        <rect x="12" y="44" width="64" height="26" rx="4" />
        <path d="M18 51 H70 M18 57 H70 M26 63 H62" opacity="0.6" />
        <rect x="84" y="38" width="22" height="34" rx="11" />
        <path d="M95 38 V50" />
        <rect x="40" y="14" width="14" height="22" rx="2" className="xp-prod__accent" />
        <rect x="43" y="10" width="8" height="5" />
      </Art>
    ),
  },
  {
    title: "Regalos y tarjetas",
    hint: "Tarjetas, bolsas y pines digitales",
    to: "/tienda?categoria=regalos",
    label: "regalos",
    art: (
      <Art>
        <rect x="26" y="38" width="68" height="40" rx="3" />
        <rect x="22" y="28" width="76" height="12" rx="2" />
        <path d="M60 28 V78" className="xp-prod__accent" />
        <path d="M60 28 C 50 10, 34 18, 46 28 M60 28 C 70 10, 86 18, 74 28" className="xp-prod__accent" />
      </Art>
    ),
  },
];

export function HomeProducts() {
  return (
    <section className="xp-prods container container--site" aria-labelledby="prods-title">
      <p className="xp-eyebrow">Productos</p>
      <h2 id="prods-title">Lo que más buscas, listo en el mostrador.</h2>
      <div className="xp-prods__grid">
        {PRODUCTS.map((product) => (
          <Link key={product.label} to={product.to} className="xp-prod" onClick={() => trackEvent("product_category", product.label)}>
            {product.art}
            <strong>{product.title}</strong>
            <span className="muted">{product.hint}</span>
            <span className="xp-prod__go" aria-hidden="true">
              <ArrowRight />
            </span>
          </Link>
        ))}
      </div>
      <p className="muted xp-prods__note">
        ¿Un regalo para gamers? También tenemos <Link to="/servicios?servicio=pines">tarjetas de regalo digitales</Link>.
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ Conócenos */

/** What a visitor sees in the shop photo (public/conocenos/tienda.webp), as % of the image. */
const SHOP_SPOTS: { x: number; y: number; label: string; left?: boolean; minor?: boolean }[] = [
  { x: 21, y: 26, label: "Entrada", minor: true },
  { x: 33, y: 50, label: "Vitrina", left: true },
  { x: 51, y: 31, label: "Puesto de trabajo" },
  { x: 62, y: 38, label: "Impresora", left: true, minor: true },
  { x: 50, y: 50, label: "Quien te atiende" },
  { x: 88, y: 42, label: "Accesorios y regalos", left: true },
  { x: 80, y: 62, label: "Plastificado y anillado", left: true, minor: true },
  { x: 8, y: 60, label: "Papelería", minor: true },
];

export function Conocenos({ info }: { info: StoreInfo | null }) {
  const about = info?.about;
  const name = about?.employee_name ?? "Nuestro equipo";
  return (
    <section className="xp-about container container--site" id="conocenos" aria-labelledby="about-title">
      <Link className="xp-about__media" to="/conocenos" aria-label="Haz el recorrido virtual por la tienda">
        <img
          className="xp-about__photo"
          src="/conocenos/tienda.webp"
          srcSet="/conocenos/tienda-sm.webp 640w, /conocenos/tienda.webp 1200w"
          sizes="(min-width: 900px) 55vw, 100vw"
          width={1200}
          height={1150}
          alt="Adentro de Élité Intel: la vitrina, el puesto de trabajo con el computador y la impresora, y quien te atiende"
          loading="lazy"
        />
        <ul className="xp-about__spots" aria-hidden="true">
          {SHOP_SPOTS.map((spot, i) => (
            <li key={spot.label} className={[spot.left && "is-left", spot.minor && "is-minor"].filter(Boolean).join(" ") || undefined} style={{ left: `${spot.x}%`, top: `${spot.y}%`, animationDelay: `${i * 0.12}s` }}>
              <span>{spot.label}</span>
            </li>
          ))}
        </ul>
        <span className="xp-about__tour">
          Entra en el recorrido virtual <ArrowRight aria-hidden="true" />
        </span>
      </Link>
      <div className="xp-about__copy">
        <p className="xp-eyebrow">Conócenos</p>
        <h2 id="about-title">Una papelería de barrio, con servicio de verdad.</h2>
        <p className="muted">{about?.intro}</p>
        <Link className="xp-about__person" to="/conocenos">
          <img src={about?.photo_url ?? "/conocenos/personal.webp"} alt={`Foto de ${about?.employee_name ?? "quien te atiende"}`} width={72} height={72} />
          <div>
            <strong>{name}</strong>
            <span className="muted">{about?.employee_role ?? "Te atiende en el mostrador"}</span>
            <span className="xp-about__more">
              Conócenos por dentro <ArrowRight aria-hidden="true" />
            </span>
          </div>
        </Link>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Location */

/** A line-drawn map of the blocks around the store, in the spirit of a printed shop card. */
function StreetCard() {
  return (
    <svg className="xp-map__card" viewBox="0 0 400 300" role="img" aria-labelledby="map-svg-title">
      <title id="map-svg-title">
        Mapa: la tienda está sobre la Carrera 32, entre la Calle 10 y la Calle 11, en diagonal a la Panadería Los Pinos, cerca de la Escuela Normal y del Parque San Felipe
      </title>
      <rect x="0" y="0" width="400" height="300" className="xp-map__paper" />
      <g transform="rotate(-24 200 150)">
        {/* Calles run left to right, carreras top to bottom (rotated like the city grid). */}
        <g className="xp-map__roads">
          <rect x="-80" y="212" width="560" height="26" />
          <rect x="-80" y="118" width="560" height="22" />
          <rect x="-80" y="30" width="560" height="22" />
          <rect x="70" y="-80" width="22" height="460" />
          <rect x="210" y="-80" width="28" height="460" />
          <rect x="350" y="-80" width="22" height="460" />
        </g>
        <g className="xp-map__arrows">
          <path d="M20 225 h18 m-6 -5 l6 5 l-6 5" />
          <path d="M300 129 h-18 m6 -5 l-6 5 l6 5" />
          <path d="M224 70 v18 m-5 -6 l5 6 l5 -6" />
        </g>
        <rect x="244" y="146" width="88" height="60" rx="6" className="xp-map__store" />
        <text x="288" y="182" textAnchor="middle" className="xp-map__store-label">
          ELITE
        </text>
        {/* Names sit inside the roads, like the shop's printed card, so none is cut by the frame. */}
        <g className="xp-map__labels">
          <text x="118" y="229">Calle 10</text>
          <text x="118" y="133">Calle 11</text>
          <text x="248" y="45">Calle 12</text>
          <text transform="translate(229 204) rotate(-90)">Carrera 32</text>
          <text transform="translate(85 204) rotate(-90)">Carrera 33</text>
          <text transform="translate(365 116) rotate(-90)">Carrera 31</text>
        </g>
        {/* Landmarks: Panadería Los Pinos is on the corner diagonally across from the shop, at
            Calle 11 and Carrera 32 (across both streets); La Normal lies to the southwest. */}
        <g className="xp-map__poi">
          <rect x="194" y="100" width="12" height="12" rx="3" />
          <text x="188" y="111" textAnchor="end">
            Panadería Los Pinos
          </text>
          <rect x="150" y="250" width="12" height="12" rx="3" />
          <text x="168" y="261">La Normal ↓</text>
        </g>
        {/* Parque San Felipe lies to the southeast, past Calle 10. */}
        <g className="xp-map__park">
          <rect x="252" y="248" width="90" height="56" rx="6" />
          <text x="262" y="268">Parque</text>
          <text x="262" y="282">San Felipe ↘</text>
        </g>
        <circle cx="238" cy="176" r="6" className="xp-map__dot" />
        <path d="M238 176 L244 176" className="xp-map__tick" />
      </g>
    </svg>
  );
}

export function StoreLocation({ info }: { info: StoreInfo | null }) {
  const address = info?.address ?? "Cra 32 # 10-48, Barrio La Aurora, Pasto, Nariño";
  const hours = info?.hours ?? "Lunes a viernes, 8:00 a. m. a 6:00 p. m. · Sábados y festivos, 8:00 a. m. a 3:00 p. m.";
  // The exact spot when known: directions land on the door, not on the street.
  const query = info?.location ? `${info.location.lat},${info.location.lng}` : (info?.maps_query ?? `${address}, Colombia`);
  const searchUrl = info?.maps_url ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  return (
    <section className="xp-map container container--site" id="ubicacion" aria-labelledby="map-title">
      <div className="xp-map__info">
        <p className="xp-eyebrow">Visítanos</p>
        <h2 id="map-title">Estamos en la Carrera 32, en Pasto.</h2>
        <dl className="xp-map__facts">
          <div>
            <dt>
              <Clock aria-hidden="true" /> Horario
            </dt>
            <dd>{hours}</dd>
          </div>
          <div>
            <dt>
              <MapPin aria-hidden="true" /> Ubicación
            </dt>
            <dd>{address}</dd>
          </div>
          <div>
            <dt>
              <Signpost aria-hidden="true" /> Referencias
            </dt>
            <dd className="xp-map__refs">
              {info?.references ?? "En diagonal a la Panadería Los Pinos, cerca de la Escuela Normal Superior y del Parque San Felipe."}
            </dd>
          </div>
        </dl>
        <div className="xp-map__actions">
          <a
            className="btn btn-primary"
            href={mapsDirectionsUrl(query)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent("maps_directions", "directions")}
          >
            <Navigation aria-hidden="true" /> Cómo llegar
          </a>
          {info?.whatsapp && (
            <a
              className="btn btn-whatsapp"
              href={whatsappLink(info.whatsapp, "Hola Elite Intel, tengo una pregunta.")}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent("whatsapp_contact", "home")}
            >
              <MessageCircle aria-hidden="true" /> Escríbenos
            </a>
          )}
        </div>
      </div>
      <a
        className="xp-map__link"
        href={searchUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("maps_directions", "card")}
        aria-label={`Abrir ${address} en Google Maps`}
      >
        <StreetCard />
        <span className="xp-map__open">
          Abrir en Google Maps <ArrowRight aria-hidden="true" />
        </span>
      </a>
    </section>
  );
}
