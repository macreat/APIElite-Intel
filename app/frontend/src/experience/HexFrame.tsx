import { useEffect, useRef } from "react";
import { gsap } from "./motion";

/**
 * The linear signature: a pointy-top hexagon (the logo's geometry) drawn with one
 * mint stroke as its section scrolls into view, plus a dim echo offset behind it.
 */
export function HexFrame({
  reducedMotion,
  className = "",
  drawOnEnter = false,
}: {
  reducedMotion: boolean;
  className?: string;
  /** Draws once, timed, when it enters the screen: for pinned scenes where the scroll never moves past it. */
  drawOnEnter?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    if (!svg || reducedMotion) return undefined;
    const paths = svg.querySelectorAll("path");
    gsap.set(paths, { strokeDasharray: 1, strokeDashoffset: 1 });
    const tween = drawOnEnter
      ? gsap.to(paths, {
          strokeDashoffset: 0,
          duration: 1.4,
          ease: "power2.inOut",
          stagger: 0.2,
          scrollTrigger: { trigger: svg, start: "top 80%", once: true },
        })
      : gsap.to(paths, {
          strokeDashoffset: 0,
          ease: "none",
          stagger: 0.15,
          scrollTrigger: { trigger: svg, start: "top 85%", end: "center 45%", scrub: 0.6 },
        });
    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
    };
  }, [reducedMotion, drawOnEnter]);

  return (
    <svg ref={ref} className={`hexframe ${className}`} viewBox="0 0 200 230" fill="none" aria-hidden="true">
      <path pathLength={1} className="hexframe__echo" d="M108 12 L196 63 L196 165 L108 216 L20 165 L20 63 Z" />
      <path pathLength={1} className="hexframe__main" d="M100 6 L188 57 L188 159 L100 210 L12 159 L12 57 Z" />
    </svg>
  );
}
