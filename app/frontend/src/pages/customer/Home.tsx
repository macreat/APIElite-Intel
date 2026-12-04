import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDown, PackageSearch } from "lucide-react";
import { BrandMark } from "../../components/brand/Brand";
import { TRACKING_CODE_PATTERN, normalizeTrackingCode } from "../../lib/navigation";
import { gsap, useReducedMotion, useSmoothScroll } from "../../experience/motion";
import { Intro } from "../../experience/Intro";
import { OperatorDial } from "../../experience/OperatorDial";
import { PrinterScene } from "../../experience/PrinterScene";
import { Conocenos, HomeProducts, RecargaCasa, StoreLocation } from "../../experience/HomeSections";
import { useStoreInfo } from "../../hooks/useStoreInfo";
import { usePaymentMethods } from "../../hooks/useOnlinePayments";
import { listProducts } from "../../api/catalog";
import { StationeryScene } from "../../experience/StationeryScene";
import type { HexSceneHandle } from "../../experience/HexScene";
import "../../styles/experience.css";

// Three.js only loads on the home page, after the first paint.
const HexScene = lazy(() => import("../../experience/HexScene").then((module) => ({ default: module.HexScene })));

const MARQUEE = ["Recargas", "Claro", "Movistar", "Tigo", "WOM", "Impresiones", "SOAT", "Facturas", "Papelería", "Recoge en tienda"];

function HexGlyph() {
  return (
    <svg viewBox="0 0 20 22" className="xp-glyph" aria-hidden="true">
      <path d="M10 1 L19 6 L19 16 L10 21 L1 16 L1 6 Z" />
    </svg>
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

export function Home() {
  const info = useStoreInfo();
  const methods = usePaymentMethods();
  const [productCount, setProductCount] = useState<number | null>(null);
  useEffect(() => {
    listProducts({ pageSize: 1 })
      .then((page) => setProductCount(page.total))
      .catch(() => setProductCount(null));
  }, []);
  const reducedMotion = useReducedMotion();
  useSmoothScroll(!reducedMotion);
  const rootRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HexSceneHandle | null>(null);
  const [webgl, setWebgl] = useState(true);
  const [revealed, setRevealed] = useState(false);
  // 0 until the hero entrance plays, so the mark arrives instead of sitting there during the intro.
  const entranceRef = useRef({ value: reducedMotion ? 1 : 0 });

  const onSceneReady = useCallback((handle: HexSceneHandle) => {
    sceneRef.current = handle;
    handle.setEntrance(entranceRef.current.value);
  }, []);
  const onReveal = useCallback(() => setRevealed(true), []);

  // Hidden before the first paint; the entrance below plays once the intro opens (or at once without one).
  useLayoutEffect(() => {
    if (reducedMotion) return undefined;
    const ctx = gsap.context(() => {
      gsap.set(".xp-word", { yPercent: 110 });
      gsap.set(".xp-hero__lede, .xp-hero__actions", { opacity: 0, y: 24 });
    }, rootRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || reducedMotion || !revealed) return undefined;
    const ctx = gsap.context(() => {
      gsap.to(".xp-word", { yPercent: 0, duration: 1.1, ease: "expo.out", stagger: 0.08, delay: 0.15 });
      gsap.to(".xp-hero__lede, .xp-hero__actions", { opacity: 1, y: 0, duration: 0.9, ease: "power3.out", stagger: 0.1, delay: 0.55 });
      gsap.to(entranceRef.current, {
        value: 1,
        duration: 1.2,
        ease: "power3.out",
        delay: 0.2,
        onUpdate: () => sceneRef.current?.setEntrance(entranceRef.current.value),
      });
    }, root);
    return () => ctx.revert();
  }, [revealed, reducedMotion]);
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

      // Hexagon reveal (Essentia's arch): the hexagon grows until the shop fills the screen.
      gsap.timeline({
        scrollTrigger: { trigger: ".xp-reveal", start: "top top", end: "+=140%", pin: true, scrub: 0.6, refreshPriority: 6 },
      })
        .fromTo(".xp-reveal__stage", { "--r": "13vmax" }, { "--r": "95vmax", ease: "power1.in" })
        .fromTo(".xp-reveal__copy", { opacity: 0, y: 40 }, { opacity: 1, y: 0, ease: "power2.out" }, 0.55);

      // Services: the copy of each scene rises in; the scenes themselves are driven by their own triggers.
      gsap.utils.toArray<HTMLElement>(".xp-svc").forEach((svc) => {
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
      <Intro reducedMotion={reducedMotion} onReveal={onReveal} />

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
            <Link to="/impresiones?tipo=normal&tinta=color" className="btn btn-bubble">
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
          {/* The hexagon clips the media; the twin drifts and a scan line sweeps inside it. */}
          <div className="xp-reveal__media">
            <img
              className="xp-reveal__img"
              src="/experience/counter.webp"
              srcSet="/experience/counter-sm.webp 960w, /experience/counter.webp 1920w, /experience/counter-2x.webp 2752w"
              sizes="100vw"
              alt="Gemelo digital en 3D de la tienda Élité Intel: la vitrina de papelería, el escritorio con el computador de Elite Intel y la impresora, la ventana con plantas y la pared de accesorios, con las líneas menta de la marca"
              loading="lazy"
            />
            <span className="xp-reveal__scan" aria-hidden="true" />
          </div>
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
        <OperatorDial reducedMotion={reducedMotion} />
        <PrinterScene reducedMotion={reducedMotion} />
        <StationeryScene reducedMotion={reducedMotion} />
      </section>

      <RecargaCasa transferReady={Boolean(methods.transfer)} />

      <HomeProducts />

      <section className="xp-bento container container--site" aria-label="Seguimiento y cifras">
        <TrackBox />
        <div className="xp-cell xp-stat">
          <strong>{productCount ?? "+150"}</strong>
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
            <p>Eliges el servicio, completas los datos y pagas por transferencia, contraentrega o en la tienda.</p>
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

      <Conocenos info={info} />

      <StoreLocation info={info} />

      <section className="xp-outro" aria-label="Elite Intel">
        <svg className="xp-outro__word" viewBox="0 0 1000 190" aria-hidden="true">
          <text x="500" y="160" textAnchor="middle">
            ELITE
          </text>
        </svg>
        <div className="xp-outro__row container container--site">
          <BrandMark className="xp-outro__mark" />
          <p>Recargas, impresiones y papelería, listas en el mostrador.</p>
          <Link to="/impresiones?tipo=normal&tinta=color" className="btn btn-primary">
            Hacer un pedido
          </Link>
        </div>
      </section>
    </div>
  );
}
