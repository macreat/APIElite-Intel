import { useCallback, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { useStoreContact } from "../hooks/useStoreContact";
import { whatsappLink } from "../lib/whatsapp";
import { HexFrame } from "./HexFrame";
import { hexPath } from "./hexMath";
import { gsap } from "./motion";
import { SERVICES, ServiceCopy } from "./services";
import { useServiceCta } from "./useServiceCta";

const SERVICE = SERVICES.impresiones;
// Printed text lines: [y, x end] on the sheet, drawn in one after the other.
const LINES: ReadonlyArray<readonly [number, number]> = [
  [346, 232],
  [362, 248],
  [378, 220],
  [394, 244],
  [410, 200],
];
const WHATSAPP_TEXT = "Hola, quiero imprimir un archivo.";

/**
 * Impresiones as a machine: a line-art printer. Scrolling feeds a blank sheet into the top
 * tray, the LED blinks, and a printed sheet slides out of the front slot while its lines
 * draw in. "Subir un archivo" runs a short feed and then opens the upload flow.
 */
export function PrinterScene({ reducedMotion }: { reducedMotion: boolean }) {
  const { whatsapp } = useStoreContact();
    const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const scene = sceneRef.current;
    if (!stage || !scene || reducedMotion) return undefined;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(scene);
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: stage, start: "top 85%", end: "bottom 30%", scrub: 0.7 },
      });
      gsap.set(q(".xp-printed"), { y: -134 });
      gsap.set(q(".xp-printed-line"), { strokeDashoffset: 1 });
      gsap.set(q(".xp-led"), { fillOpacity: 0 });
      tl.to(q(".xp-sheet-in"), { y: 188, duration: 3.4, ease: "power1.inOut" }, 0)
        .to(q(".xp-led"), { fillOpacity: 1, duration: 0.25, repeat: 5, yoyo: true }, 3.2)
        .to(q(".xp-printed"), { y: 0, duration: 2.6, ease: "power1.out" }, 4.7)
        .to(q(".xp-printed-line"), { strokeDashoffset: 0, duration: 0.7, stagger: 0.5 }, 5.6)
        .to(q(".xp-led"), { fillOpacity: 1, duration: 0.1 }, 9.3);
    }, stage);
    return () => ctx.revert();
  }, [reducedMotion]);

  const feed = useCallback((go: () => void) => {
    const scene = sceneRef.current;
    if (!scene) {
      go();
      return;
    }
    const q = gsap.utils.selector(scene);
    gsap
      .timeline({ onComplete: go })
      .to(q(".xp-printer-body"), { x: 1.6, duration: 0.05, repeat: 9, yoyo: true, ease: "none" }, 0)
      .to(q(".xp-led"), { fillOpacity: 0.2, duration: 0.07, repeat: 9, yoyo: true, ease: "none" }, 0)
      .to(q(".xp-printed-push"), { y: 34, duration: 0.85, ease: "power2.inOut" }, 0)
      .to(q(".xp-printed-line"), { strokeDashoffset: 0, duration: 0.2 }, 0)
      .set(q(".xp-printer-body"), { x: 0 }, 0.9);
  }, []);
  const onCta = useServiceCta(reducedMotion, feed);

  return (
    <article className="xp-svc">
      <ServiceCopy service={SERVICE} />
      <div ref={stageRef} className="xp-svc__stage">
        <HexFrame reducedMotion={reducedMotion} />
        <svg ref={sceneRef} className="xp-scene xp-printer" viewBox="0 0 400 460" fill="none" aria-hidden="true">
          <defs>
            <clipPath id="xp-printer-in">
              <rect x="0" y="0" width="400" height="200" />
            </clipPath>
            <clipPath id="xp-printer-out">
              <rect x="0" y="302" width="400" height="160" />
            </clipPath>
          </defs>
          <path className="xp-s-dim" d="M40 442 H360" />
          <g clipPath="url(#xp-printer-in)">
            <g className="xp-sheet-in">
              <rect className="xp-s-sheet" x="135" y="14" width="130" height="170" rx="4" />
            </g>
          </g>
          <g className="xp-printer-body">
            <path className="xp-s-line" d="M112 202 L128 172 L272 172 L288 202" fill="#0a0e1a" />
            <path className="xp-s-dim" d="M138 186 H262" />
            <rect className="xp-s-line" x="60" y="200" width="280" height="122" rx="12" fill="#0a0e1a" />
            <path className="xp-s-dim" d="M60 218 H340" />
            <path className="xp-s-dim" d="M84 238 H128 M84 252 H110" />
            <path className="xp-s-line xp-s-line--thin" d={hexPath(282, 242, 11)} />
            <circle className="xp-s-line xp-s-line--thin" cx="314" cy="242" r="5" />
            <circle className="xp-led" cx="314" cy="242" r="5" />
            <rect className="xp-s-line xp-s-line--thin" x="124" y="296" width="152" height="6" rx="3" fill="#0f1629" />
            <path className="xp-s-line xp-s-line--thin" d="M88 322 V334 H124 V322 M276 322 V334 H312 V322" />
          </g>
          <g clipPath="url(#xp-printer-out)">
            <g className="xp-printed">
              <g className="xp-printed-push">
                <rect className="xp-s-sheet" x="140" y="292" width="120" height="130" rx="3" />
                <path className="xp-s-line xp-s-line--thin" d={hexPath(160, 330, 8)} />
                {LINES.map(([y, end]) => (
                  <path key={y} className="xp-printed-line" pathLength={1} d={`M158 ${y} H${end}`} />
                ))}
              </g>
            </g>
          </g>
        </svg>
      </div>
      <div className="xp-svc__aside xp-reveal-up">
        <p>{SERVICE.body}</p>
        <div className="xp-svc__actions">
          <Link id={SERVICE.id} to={SERVICE.to} className="btn btn-primary" onClick={(event) => onCta(event, SERVICE.to)}>
            {SERVICE.cta}
          </Link>
          {whatsapp && (
            <a className="btn btn-secondary" href={whatsappLink(whatsapp, WHATSAPP_TEXT)} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden="true" />
              Enviar por WhatsApp
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
