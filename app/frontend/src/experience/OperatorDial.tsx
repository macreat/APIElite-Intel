import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { listOperators } from "../api/topups";
import type { Operator } from "../api/types";
import { HexFrame } from "./HexFrame";
import { hexPath, indexFromProgress } from "./hexMath";
import { gsap, scrollToPosition, ScrollTrigger } from "./motion";
import { SERVICES, ServiceCopy } from "./services";
import { useServiceCta } from "./useServiceCta";

const SERVICE = SERVICES.recargas;
const SKELETON_ROWS = 4;
const BARS = [12, 22, 32, 42];
const IDLE_BARS = 2;
const VH_PER_OPERATOR = 0.5;

function headerHeight(): number {
  return document.querySelector(".site-header")?.getBoundingClientRect().height ?? 64;
}

/** A line-art phone whose screen takes the active operator's color. */
function PhoneScene({ operators, active }: { operators: Operator[] | null; active: number }) {
  return (
    <svg className="xp-scene xp-phone" viewBox="0 0 240 440" fill="none" aria-hidden="true">
      <defs>
        <clipPath id="xp-phone-screen">
          <rect x="34" y="30" width="172" height="380" rx="24" />
        </clipPath>
      </defs>
      <rect className="xp-s-line" x="20" y="10" width="200" height="420" rx="36" fill="#0a0e1a" />
      <path className="xp-s-line xp-s-line--thick" d="M224 118 V172" />
      <path className="xp-s-dim" d="M16 138 V176" />
      <g clipPath="url(#xp-phone-screen)">
        <rect x="34" y="30" width="172" height="380" fill="#0f1629" />
        {operators?.map((operator, index) => (
          <rect
            key={operator.id}
            className="xp-phone__tint"
            x="34"
            y="30"
            width="172"
            height="380"
            style={{ "--tint": operator.color ?? "#2dd4bf", opacity: index === active ? 1 : 0 } as CSSProperties}
          />
        ))}
        <path className="xp-s-dim" d={hexPath(120, 206, 86)} />
        <path className="xp-s-line xp-s-line--thin" d={hexPath(120, 206, 70)} />
        <circle className="xp-phone__pulse" cx="120" cy="206" r="210" />
      </g>
      <rect className="xp-s-dim" x="34" y="30" width="172" height="380" rx="24" />
      <rect className="xp-s-dim" x="94" y="38" width="52" height="12" rx="6" fill="#0a0e1a" />
      {operators ? (
        operators.map((operator, index) => (
          <text
            key={operator.id}
            className="xp-phone__name"
            x="120"
            y="216"
            textAnchor="middle"
            style={{ opacity: index === active ? 1 : 0, transform: `translateY(${index === active ? 0 : 8}px)` }}
          >
            {operator.name}
          </text>
        ))
      ) : (
        <rect className="xp-phone__ghost" x="64" y="198" width="112" height="22" rx="4" />
      )}
      {BARS.map((height, index) => (
        <g key={height}>
          <rect className="xp-s-line xp-s-line--thin" x={86 + index * 19} y={380 - height} width="11" height={height} rx="2" />
          <rect
            className="xp-phone__bar"
            x={86 + index * 19}
            y={380 - height}
            width="11"
            height={height}
            rx="2"
            style={{ fillOpacity: index < IDLE_BARS ? 0.9 : 0 }}
          />
        </g>
      ))}
    </svg>
  );
}

function HexMarker() {
  return (
    <svg className="xp-op__hex" viewBox="0 0 20 22" aria-hidden="true">
      <path d={hexPath(10, 11, 9)} />
      <path className="xp-op__hex-core" d={hexPath(10, 11, 4)} />
    </svg>
  );
}

/**
 * Recargas as a machine: a line-art phone and the operator list. Until the visitor chooses,
 * scroll pins the section (about 50vh per operator) and browses the operators. The first
 * click or arrow key is a choice: it stays put, the pin is released and the page scrolls on
 * normally, so scrolling never changes what the visitor picked. "Recargar con ..." charges
 * the phone and opens the Recargas flow on that operator.
 */
export function OperatorDial({ reducedMotion }: { reducedMotion: boolean }) {
  const [operators, setOperators] = useState<Operator[] | null>(null);
  const [active, setActive] = useState(0);
  const articleRef = useRef<HTMLElement>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<ScrollTrigger | null>(null);
  const pinnedRef = useRef<HTMLElement | null>(null);
  const chosenRef = useRef(false);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    let live = true;
    listOperators()
      .then((list) => live && setOperators(list))
      .catch(() => live && setOperators([]));
    return () => {
      live = false;
    };
  }, []);

  const count = operators?.length ?? 0;

  useEffect(() => {
    const article = articleRef.current;
    const dial = dialRef.current;
    if (!article || !dial || reducedMotion || count === 0) return undefined;
    const media = gsap.matchMedia();
    const pin = (target: HTMLElement) => {
      if (chosenRef.current) return undefined;
      pinnedRef.current = target;
      triggerRef.current = ScrollTrigger.create({
        trigger: target,
        start: () => `top ${headerHeight()}px`,
        end: () => `+=${Math.round(count * window.innerHeight * VH_PER_OPERATOR)}`,
        pin: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        refreshPriority: 5,
        onUpdate: (self) => {
          if (chosenRef.current) return;
          setActive(indexFromProgress(self.progress, count));
        },
      });
      return () => {
        triggerRef.current = null;
      };
    };
    media.add("(min-width: 900px)", () => pin(article));
    media.add("(max-width: 899px)", () => pin(dial));
    // Pins above the later scenes change their positions.
    const refresh = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => {
      cancelAnimationFrame(refresh);
      media.revert();
    };
  }, [count, reducedMotion]);

  /** A click or arrow key is a choice: keep it, and hand the scroll back to the page. */
  const select = useCallback((index: number, focus = false) => {
    setActive(index);
    if (focus) itemRefs.current[index]?.focus();
    if (chosenRef.current) return;
    chosenRef.current = true;
    const trigger = triggerRef.current;
    const pinned = pinnedRef.current;
    if (!trigger || !pinned) return;
    trigger.kill(true);
    triggerRef.current = null;
    ScrollTrigger.refresh();
    // Without the pin spacer the section moves up; keep it where the visitor was looking.
    const top = pinned.getBoundingClientRect().top + window.scrollY - headerHeight();
    scrollToPosition(top, () => undefined, true);
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (count === 0) return;
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    select((active + step + count) % count, true);
  }

  const current = operators?.[active];
  const charge = useCallback((go: () => void) => {
    const dial = dialRef.current;
    if (!dial) {
      go();
      return;
    }
    const q = gsap.utils.selector(dial);
    gsap
      .timeline({ onComplete: go })
      .fromTo(q(".xp-phone__bar"), { fillOpacity: (index: number) => (index < IDLE_BARS ? 0.9 : 0) }, { fillOpacity: 1, duration: 0.16, stagger: 0.09, ease: "none" }, 0)
      .fromTo(q(".xp-phone__pulse"), { scale: 0.04, opacity: 0.9 }, { scale: 1, opacity: 0, duration: 0.55, ease: "power2.out", svgOrigin: "120 206" }, 0.12);
  }, []);
  const onCta = useServiceCta(reducedMotion, charge);
  const to = current ? `/recargas?operador=${current.id}` : SERVICE.to;

  return (
    <article ref={articleRef} className="xp-svc xp-svc--dial">
      <ServiceCopy service={SERVICE}>
        <p className="xp-svc__body xp-reveal-up">{SERVICE.body}</p>
      </ServiceCopy>
      <div ref={dialRef} className="xp-dial">
        <div className="xp-svc__stage">
          <HexFrame reducedMotion={reducedMotion} drawOnEnter />
          <PhoneScene operators={operators} active={active} />
        </div>
        <div className="xp-svc__aside">
          <div
            className="xp-ops"
            role="radiogroup"
            aria-label="Operador"
            aria-busy={operators === null || undefined}
            onKeyDown={onKeyDown}
          >
            {operators === null &&
              Array.from({ length: SKELETON_ROWS }, (_, index) => <span key={index} className="xp-op xp-op--ghost" aria-hidden="true" />)}
            {operators?.map((operator, index) => (
              <button
                key={operator.id}
                ref={(element) => {
                  itemRefs.current[index] = element;
                }}
                type="button"
                role="radio"
                aria-checked={index === active}
                tabIndex={index === active ? 0 : -1}
                className="xp-op"
                onClick={() => select(index)}
              >
                <HexMarker />
                {operator.name}
              </button>
            ))}
          </div>
          <Link id={SERVICE.id} to={to} className="btn btn-primary" onClick={(event) => onCta(event, to)}>
            {current ? `Recargar con ${current.name}` : SERVICE.cta}
          </Link>
        </div>
      </div>
    </article>
  );
}
