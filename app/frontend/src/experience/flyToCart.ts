import { gsap } from "./motion";
import { quadraticPoint, type Point } from "./hexMath";

const FLIGHT_SECONDS = 0.7;
const TRAIL_EVERY = 0.045;

/** The cart link that is actually on screen: the header one on desktop, the tab bar one on phones. */
export function findCartTarget(): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>("[data-cart-target]");
  for (const element of candidates) {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return element;
  }
  return null;
}

function center(rect: DOMRect): Point {
  return [rect.left + rect.width / 2, rect.top + rect.height / 2];
}

/**
 * Flies a small clone of `source` along a curve to the cart link, leaving a short mint
 * trail, then bumps the link. Pure DOM + GSAP: everything it adds is removed when it ends
 * (or when the returned function cancels it). Does nothing when no cart link is on screen.
 */
export function flyToCart(source: HTMLElement): () => void {
  const target = findCartTarget();
  if (!target) return () => undefined;

  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const start = center(from);
  const end = center(to);
  const control: Point = [(start[0] + end[0]) / 2, Math.min(start[1], end[1]) - 140];

  // The clone is the swatch itself, so it looks exactly like what the visitor just added.
  const clone = source.cloneNode(true) as HTMLElement;
  clone.classList.add("xp-fly");
  clone.removeAttribute("id");
  clone.style.width = `${from.width}px`;
  clone.style.height = `${from.height}px`;
  document.body.appendChild(clone);
  const trail: HTMLElement[] = [];

  const state = { t: 0, lastDot: 0 };
  const endScale = Math.min(0.2, 28 / Math.max(from.width, 1));
  const tween = gsap.to(state, {
    t: 1,
    duration: FLIGHT_SECONDS,
    ease: "power2.inOut",
    onUpdate: () => {
      const [x, y] = quadraticPoint(start, control, end, state.t);
      const scale = 1 + (endScale - 1) * state.t;
      gsap.set(clone, { x: x - from.width / 2, y: y - from.height / 2, scale, rotate: state.t * 14, opacity: 1 - Math.max(0, state.t - 0.85) * 5 });
      if (state.t - state.lastDot >= TRAIL_EVERY) {
        state.lastDot = state.t;
        const dot = document.createElement("span");
        dot.className = "xp-fly__dot";
        document.body.appendChild(dot);
        trail.push(dot);
        gsap.set(dot, { x: x - 3, y: y - 3 });
        gsap.to(dot, {
          opacity: 0,
          scale: 0.2,
          duration: 0.4,
          ease: "power1.out",
          onComplete: () => {
            dot.remove();
            trail.splice(trail.indexOf(dot), 1);
          },
        });
      }
    },
    onComplete: () => {
      clone.remove();
      gsap.fromTo(target, { scale: 1 }, { scale: 1.22, duration: 0.14, yoyo: true, repeat: 1, ease: "power2.out", clearProps: "transform" });
    },
  });
  gsap.set(clone, { x: start[0] - from.width / 2, y: start[1] - from.height / 2 });

  return () => {
    tween.kill();
    clone.remove();
    for (const dot of trail) {
      gsap.killTweensOf(dot);
      dot.remove();
    }
  };
}
