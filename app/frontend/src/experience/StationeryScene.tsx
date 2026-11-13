import { useCallback, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { HexFrame } from "./HexFrame";
import { hexPath } from "./hexMath";
import { gsap } from "./motion";
import { SERVICES, ServiceCopy } from "./services";
import { useServiceCta } from "./useServiceCta";

const SERVICE = SERVICES.papeleria;
// Timeline seconds at which each item has landed in the bag.
const LANDINGS = [1.6, 4.3, 7.0];
const TICKS = Array.from({ length: 13 }, (_, i) => i);

/**
 * Papelería as a machine: a line-art tote bag. Scrolling drops a pencil, a notebook and a
 * ruler into it one by one while a hexagon badge counts 0 to 3. "Ver la papelería" lifts the
 * bag toward the top right and then opens the shop.
 */
export function StationeryScene({ reducedMotion }: { reducedMotion: boolean }) {
    const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SVGSVGElement>(null);
  const countRef = useRef<SVGTextElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const scene = sceneRef.current;
    const label = countRef.current;
    if (!stage || !scene || !label || reducedMotion) return undefined;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(scene);
      let shown = -1;
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: stage, start: "top 85%", end: "bottom 30%", scrub: 0.7 },
        onUpdate: () => {
          const landed = LANDINGS.filter((time) => tl.time() >= time).length;
          if (landed !== shown) {
            shown = landed;
            label.textContent = String(landed);
          }
        },
      });
      const items = [".xp-item--pencil", ".xp-item--notebook", ".xp-item--ruler"];
      items.forEach((selector, index) => {
        const land = LANDINGS[index];
        tl.fromTo(q(selector), { y: -340 }, { y: 0, duration: 1.5, ease: "power2.in" }, land - 1.5)
          .to(q(selector), { y: -9, duration: 0.2, ease: "power1.out" }, land)
          .to(q(selector), { y: 0, duration: 0.3, ease: "power1.in" }, land + 0.2)
          .to(q(".xp-bag-body"), { y: 5, duration: 0.15, ease: "power1.out" }, land)
          .to(q(".xp-bag-body"), { y: 0, duration: 0.3, ease: "power1.in" }, land + 0.15);
      });
      tl.to({}, { duration: 1 }, LANDINGS[2] + 0.5);
    }, stage);
    return () => ctx.revert();
  }, [reducedMotion]);

  const lift = useCallback((go: () => void) => {
    const scene = sceneRef.current;
    if (!scene) {
      go();
      return;
    }
    scene.classList.add("xp-scene--leaving");
    gsap.to(scene.querySelector(".xp-bag-lift"), { x: 150, y: -230, rotate: 9, opacity: 0, duration: 0.6, ease: "power2.in", onComplete: go });
  }, []);
  const onCta = useServiceCta(reducedMotion, lift);

  return (
    <article className="xp-svc xp-svc--flip">
      <ServiceCopy service={SERVICE} />
      <div ref={stageRef} className="xp-svc__stage">
        <HexFrame reducedMotion={reducedMotion} />
        <svg ref={sceneRef} className="xp-scene xp-bag" viewBox="0 0 400 460" fill="none" aria-hidden="true">
          <path className="xp-s-dim" d="M60 442 H340" />
          <g className="xp-bag-lift">
            <path className="xp-s-dim" d="M150 228 C150 40 250 40 250 228" />
            <path className="xp-s-line xp-s-line--thin" d="M96 228 Q200 206 304 228" />
            <g transform="rotate(-8 150 300)">
              <g className="xp-item--pencil">
              <rect className="xp-s-item" x="141" y="116" width="18" height="190" rx="2" />
              <path className="xp-s-item" d="M141 116 L150 88 L159 116 M146 102 L154 102 M141 138 H159" />
              </g>
            </g>
            <g className="xp-item--notebook">
              <rect className="xp-s-item" x="172" y="160" width="76" height="150" rx="5" />
              <path className="xp-s-item" d="M186 152 V168 M200 152 V168 M214 152 V168 M228 152 V168 M236 160 V310" />
              <path className="xp-s-dim" d="M184 190 H226 M184 204 H214" />
            </g>
            <g transform="rotate(7 273 300)">
              <g className="xp-item--ruler">
              <rect className="xp-s-item" x="262" y="138" width="24" height="172" rx="2" />
              {TICKS.map((tick) => (
                <path key={tick} className="xp-s-item" d={`M262 ${150 + tick * 12} h${tick % 4 === 0 ? 12 : 7}`} />
              ))}
              </g>
            </g>
            <g className="xp-bag-body">
              <path
                className="xp-s-line"
                d="M96 228 L304 228 L316 424 Q316 434 306 434 H94 Q84 434 84 424 Z"
                fill="#0a0e1a"
              />
              <path className="xp-s-dim" d="M101 246 H299" />
              <path className="xp-s-dim" d={hexPath(208, 338, 38)} />
              <path className="xp-s-line" d={hexPath(200, 332, 38)} fill="#0a0e1a" />
              <text ref={countRef} className="xp-bag__count" x="200" y="344" textAnchor="middle">
                {reducedMotion ? "3" : "0"}
              </text>
            </g>
          </g>
        </svg>
      </div>
      <div className="xp-svc__aside xp-reveal-up">
        <p>{SERVICE.body}</p>
        <Link id={SERVICE.id} to={SERVICE.to} className="btn btn-primary" onClick={(event) => onCta(event, SERVICE.to)}>
          {SERVICE.cta}
        </Link>
      </div>
    </article>
  );
}
