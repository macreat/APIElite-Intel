import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDown, PackageSearch, Plus, ShoppingCart } from "lucide-react";
import { BrandMark } from "../../components/brand/Brand";
import { listProducts } from "../../api/catalog";
import type { Product } from "../../api/types";
import { useCart } from "../../state/CartContext";
import { formatCOP } from "../../lib/money";
import { inkColorFor, initialsFor } from "../../lib/inkColor";
import { TRACKING_CODE_PATTERN, normalizeTrackingCode } from "../../lib/navigation";
import { gsap, useReducedMotion, useSmoothScroll } from "../../experience/motion";
import { Preloader } from "../../experience/Preloader";
import { HexFrame } from "../../experience/HexFrame";
import type { HexSceneHandle } from "../../experience/HexScene";
import "../../styles/experience.css";

// Three.js only loads on the home page, after the first paint.
const HexScene = lazy(() => import("../../experience/HexScene").then((module) => ({ default: module.HexScene })));

const SERVICES = [
  {
    id: "tour-target-recargas",
    to: "/recargas",
    name: "Recargas",
    title: "Tu celular, recargado sin hacer fila.",
    image: "/experience/phone",
    alt: "Celular flotando con la pantalla encendida en menta",
    specs: [
      ["Operadores", "Claro, Movistar, Tigo y WOM"],
      ["Pasos", "Cuatro, desde tu celular"],
      ["Confirmación", "Un operador la ejecuta y te avisa"],
    ],
    body: "Eliges operador, número y plan. La orden llega al computador de la tienda con los datos listos.",
    cta: "Recargar ahora",
  },
  {
    id: "tour-target-impresiones",
    to: "/impresiones",
    name: "Impresiones",
    title: "Sube el archivo. Recoge la hoja.",
    image: "/experience/printer",
    alt: "Impresora blanca con una hoja saliendo, iluminada en menta",
    specs: [
      ["Formatos", "PDF, Word, JPG y PNG"],
      ["Precio", "Lo ves antes de pagar"],
      ["Retiro", "Con tu código de 4 dígitos"],
    ],
    body: "Copias, páginas, color y tamaño desde el celular. Nadie descarga nada de un chat.",
    cta: "Subir un archivo",
  },
  {
    id: "tour-target-tienda",
    to: "/tienda",
    name: "Papelería",
    title: "El mostrador, en tu bolsillo.",
    image: "/experience/stationery",
    alt: "Libreta y bolígrafos flotando con un halo menta",
    specs: [
      ["Productos", "139 a precio de mostrador"],
      ["Pedido", "Lo apartas y lo recoges"],
      ["Existencias", "Al día con la tienda"],
    ],
    body: "Busca, agrega al carrito y pasa por tu pedido cuando esté listo.",
    cta: "Ver la papelería",
  },
] as const;

const MARQUEE = ["Recargas", "Claro", "Movistar", "Tigo", "WOM", "Impresiones", "Papelería", "Recoge en tienda"];

function HexGlyph() {
  return (
    <svg viewBox="0 0 20 22" className="xp-glyph" aria-hidden="true">
      <path d="M10 1 L19 6 L19 16 L10 21 L1 16 L1 6 Z" />
    </svg>
  );
}

function Picture({ base, alt, className }: { base: string; alt: string; className?: string }) {
  return (
    <img
      className={className}
      src={`${base}.webp`}
      srcSet={`${base}-sm.webp 550w, ${base}.webp 1100w`}
      sizes="(max-width: 719px) 80vw, 40vw"
      alt={alt}
      loading="lazy"
      decoding="async"
    />
  );
}

function TrackBox() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeTrackingCode(code);
    if (!TRACKING_CODE_PATTERN.test(normalized)) {
      setError("El código tiene 6 letras y números, como K7M4QX. Está en tu confirmación.");
      return;
    }
    navigate(`/pedido/${normalized}`);
  }

  return (
    <section className="xp-bento__track xp-cell" aria-labelledby="track-title">
      <span className="icon-badge" aria-hidden="true">
        <PackageSearch />
      </span>
      <h2 id="track-title">Sigue tu pedido</h2>
      <p className="muted">Escribe el código de seguimiento que te dimos al confirmar.</p>
      <form onSubmit={submit} noValidate className="xp-track-form">
        <label htmlFor="track-code" className="sr-only">
          Código de seguimiento
        </label>
        <input
          id="track-code"
          className={`field${error ? " field--invalid" : ""}`}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setError(null);
          }}
          placeholder="K7M4QX"
          maxLength={10}
          autoComplete="off"
          autoCapitalize="characters"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "track-error" : undefined}
        />
        <button type="submit" className="btn btn-primary">
          Ver pedido
        </button>
      </form>
      {error && (
        <p id="track-error" className="field-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function ProductFan({ reducedMotion }: { reducedMotion: boolean }) {
  const { dispatch, count } = useCart();
  const [products, setProducts] = useState<Product[]>([]);
  const [added, setAdded] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    listProducts({ pageSize: 10, inStock: false })
      .then((page) => active && setProducts(page.items.filter((product) => product.active)))
      .catch(() => active && setProducts([]));
    return () => {
      active = false;
    };
  }, []);

  // Desktop: the vertical scroll moves the card fan sideways (Rev's reel carousel).
  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track || reducedMotion || products.length === 0) return undefined;
    const media = gsap.matchMedia();
    media.add("(min-width: 900px)", () => {
      const distance = () => Math.max(0, track.scrollWidth - track.clientWidth);
      gsap.to(track, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.8,
          invalidateOnRefresh: true,
        },
      });
    });
    return () => media.revert();
  }, [products.length, reducedMotion]);

  function add(product: Product) {
    dispatch({ type: "add", item: { productId: product.id, name: product.name, unitPriceCop: product.price_cop } });
    setAdded(product.name);
  }

  return (
    <section ref={sectionRef} className="xp-fan" aria-labelledby="fan-title">
      <div className="xp-fan__head">
        <div>
          <p className="xp-eyebrow">Papelería de mostrador</p>
          <h2 id="fan-title">Agrégalo desde aquí.</h2>
        </div>
        <div className="xp-fan__cart">
          <p className="sr-only" aria-live="polite">
            {added ? `Agregaste ${added} al carrito` : ""}
          </p>
          <Link to="/carrito" className="btn btn-secondary">
            <ShoppingCart aria-hidden="true" />
            Carrito{count > 0 ? ` (${count})` : ""}
          </Link>
          <Link to="/tienda" className="btn btn-ghost">
            Ver los 139 productos
          </Link>
        </div>
      </div>
      <div ref={trackRef} className="xp-fan__track">
        {products.map((product, index) => (
          <article
            key={product.id}
            className="xp-card"
            style={{ "--tilt": `${index % 2 === 0 ? -4 : 3}deg` } as CSSProperties}
          >
            <span
              className="product-swatch xp-card__swatch"
              style={{ "--swatch-color": inkColorFor(product.category_id ?? 0) } as CSSProperties}
              aria-hidden="true"
            >
              {initialsFor(product.name)}
            </span>
            <p className="xp-card__cat">{product.category_name ?? "Papelería"}</p>
            <h3>{product.name}</h3>
            <div className="xp-card__foot">
              <strong>{formatCOP(product.price_cop)}</strong>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => add(product)}
                aria-label={`Agregar ${product.name} al carrito`}
              >
                <Plus aria-hidden="true" />
                Agregar
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function Home() {
  const reducedMotion = useReducedMotion();
  useSmoothScroll(!reducedMotion);
  const rootRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HexSceneHandle | null>(null);
  const [webgl, setWebgl] = useState(true);

  const onSceneReady = useCallback((handle: HexSceneHandle) => {
    sceneRef.current = handle;
  }, []);
  const onUnsupported = useCallback(() => setWebgl(false), []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || reducedMotion) return undefined;
    const ctx = gsap.context(() => {
      // Hero: the words part and the mark turns as the hero scrolls away (Hydroflow's rotating can).
      gsap.timeline({
        scrollTrigger: {
          trigger: ".xp-hero",
          start: "top top",
          end: "bottom top",
          scrub: true,
          onUpdate: (self) => sceneRef.current?.setProgress(self.progress),
        },
      })
        .to(".xp-word--left", { xPercent: -18, ease: "none" }, 0)
        .to(".xp-word--right", { xPercent: 18, ease: "none" }, 0)
        .to(".xp-hero__foot", { opacity: 0, y: -40, ease: "none" }, 0);

      gsap.from(".xp-word", { yPercent: 110, duration: 1.1, ease: "expo.out", stagger: 0.08, delay: 0.2 });

      // Hexagon reveal (Essentia's arch): the hexagon grows until the shop fills the screen.
      gsap.timeline({
        scrollTrigger: { trigger: ".xp-reveal", start: "top top", end: "+=140%", pin: true, scrub: 0.6 },
      })
        .fromTo(".xp-reveal__stage", { "--r": "13vmax" }, { "--r": "95vmax", ease: "power1.in" })
        .fromTo(".xp-reveal__copy", { opacity: 0, y: 40 }, { opacity: 1, y: 0, ease: "power2.out" }, 0.55);

      // Services: the object floats up through its hexagon frame.
      gsap.utils.toArray<HTMLElement>(".xp-svc").forEach((svc) => {
        gsap.fromTo(
          svc.querySelector(".xp-svc__img"),
          { yPercent: 14, rotate: -3 },
          { yPercent: -10, rotate: 2, ease: "none", scrollTrigger: { trigger: svc, start: "top bottom", end: "bottom top", scrub: true } },
        );
        gsap.from(svc.querySelectorAll(".xp-reveal-up"), {
          y: 36,
          opacity: 0,
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.08,
          scrollTrigger: { trigger: svc, start: "top 75%" },
        });
      });

      // Essentia's divider lines drawing down between the steps.
      gsap.from(".xp-steps li", {
        "--line": 0,
        duration: 1.2,
        ease: "power2.out",
        stagger: 0.15,
        scrollTrigger: { trigger: ".xp-steps", start: "top 80%" },
      });

      // Giant footer wordmark drawn as a line, then filled faintly.
      gsap.fromTo(
        ".xp-outro__word text",
        // Text has no pathLength, so the dash uses a fixed length longer than the glyph outlines.
        { strokeDashoffset: 2400 },
        { strokeDashoffset: 0, ease: "none", scrollTrigger: { trigger: ".xp-outro", start: "top 90%", end: "bottom bottom", scrub: 0.8 } },
      );
    }, root);
    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <div ref={rootRef} className={`xp${reducedMotion ? " xp--still" : ""}`}>
      <Preloader reducedMotion={reducedMotion} />

      <section className="xp-hero" aria-labelledby="hero-title">
        <div className="xp-grid" aria-hidden="true" />
        <h1 id="hero-title" className="xp-hero__title">
          <span className="sr-only">Elite Intel: recargas, impresiones y papelería</span>
          <span className="xp-word-mask" aria-hidden="true">
            <span className="xp-word xp-word--left">ELITE</span>
          </span>
          <span className="xp-word-mask" aria-hidden="true">
            <span className="xp-word xp-word--right">INTEL</span>
          </span>
        </h1>
        <div className="xp-hero__object">
          {webgl ? (
            <Suspense fallback={<BrandMark className="xp-hero__fallback" />}>
              <HexScene onReady={onSceneReady} onUnsupported={onUnsupported} reducedMotion={reducedMotion} />
            </Suspense>
          ) : (
            <BrandMark className="xp-hero__fallback" />
          )}
        </div>
        <div className="xp-hero__foot">
          <p className="xp-hero__lede">
            Recargas, impresiones y papelería. Pides desde el celular y lo dejamos listo en el mostrador.
          </p>
          <div className="xp-hero__actions">
            <Link to="/recargas" className="btn btn-bubble">
              Hacer un pedido
            </Link>
            <a href="#track-title" className="btn btn-ghost">
              Sigue tu pedido
            </a>
          </div>
          <span className="xp-scrollcue" aria-hidden="true">
            <ArrowDown />
          </span>
        </div>
      </section>

      <div className="xp-marquee" aria-hidden="true">
        <div className="xp-marquee__track">
          {[...MARQUEE, ...MARQUEE].map((item, index) => (
            <span key={index} className="xp-marquee__item">
              {item}
              <HexGlyph />
            </span>
          ))}
        </div>
      </div>

      <section className="xp-reveal" aria-labelledby="reveal-title">
        <div className="xp-reveal__stage">
          <img
            className="xp-reveal__img"
            src="/experience/counter.webp"
            srcSet="/experience/counter-sm.webp 960w, /experience/counter.webp 1920w"
            sizes="100vw"
            alt="Mostrador de la tienda con computador, impresora y estantes de papelería"
            loading="lazy"
          />
          <svg className="xp-reveal__outline" viewBox="-1 -1 2 2" aria-hidden="true">
            <path d="M0 -1 L0.866 -0.5 L0.866 0.5 L0 1 L-0.866 0.5 L-0.866 -0.5 Z" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="xp-reveal__copy">
            <h2 id="reveal-title">Tu pedido llega al mostrador antes que tú.</h2>
            <p>Un operador lo revisa y lo deja listo. Tú solo pasas a recogerlo.</p>
          </div>
        </div>
      </section>

      <section className="xp-services" aria-label="Servicios">
        {SERVICES.map((service, index) => (
          <article key={service.to} className={`xp-svc${index % 2 ? " xp-svc--flip" : ""}`}>
            <div className="xp-svc__copy">
              <p className="xp-eyebrow xp-reveal-up">{service.name}</p>
              <h2 className="xp-reveal-up">{service.title}</h2>
              <dl className="xp-specs xp-reveal-up">
                {service.specs.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="xp-svc__stage">
              <HexFrame reducedMotion={reducedMotion} />
              <Picture base={service.image} alt={service.alt} className="xp-svc__img" />
            </div>
            <div className="xp-svc__aside xp-reveal-up">
              <p>{service.body}</p>
              <Link id={service.id} to={service.to} className="btn btn-primary">
                {service.cta}
              </Link>
            </div>
          </article>
        ))}
      </section>

      <ProductFan reducedMotion={reducedMotion} />

      <section className="xp-bento container container--site" aria-label="Seguimiento y cifras">
        <TrackBox />
        <div className="xp-cell xp-stat">
          <strong>139</strong>
          <span>productos reales a precio de mostrador</span>
        </div>
        <div className="xp-cell xp-stat">
          <strong>&lt; 3 s</strong>
          <span>del celular al computador de la tienda</span>
        </div>
        <div className="xp-cell xp-stat xp-stat--mint">
          <strong>1</strong>
          <span>persona confirma cada pedido antes de ejecutarlo</span>
        </div>
      </section>

      <section className="xp-how container container--site" aria-labelledby="how-title">
        <p className="xp-eyebrow">Cómo funciona</p>
        <h2 id="how-title">Pides. Preparamos. Recoges.</h2>
        <ol className="xp-steps">
          <li>
            <h3>Pides desde el celular</h3>
            <p>Eliges el servicio, completas los datos y pagas en la tienda.</p>
          </li>
          <li>
            <h3>Lo preparamos en el mostrador</h3>
            <p>Tu pedido llega al instante al computador de la tienda y un operador lo revisa.</p>
          </li>
          <li>
            <h3>Recoges con tu código</h3>
            <p>Sigues el estado en tiempo real y pasas cuando esté listo.</p>
          </li>
        </ol>
      </section>

      <section className="xp-outro" aria-label="Elite Intel">
        <svg className="xp-outro__word" viewBox="0 0 1000 190" aria-hidden="true">
          <text x="500" y="160" textAnchor="middle">
            ELITE
          </text>
        </svg>
        <div className="xp-outro__row container container--site">
          <BrandMark className="xp-outro__mark" />
          <p>Recargas, impresiones y papelería, listas en el mostrador.</p>
          <Link to="/recargas" className="btn btn-primary">
            Hacer un pedido
          </Link>
        </div>
      </section>
    </div>
  );
}
