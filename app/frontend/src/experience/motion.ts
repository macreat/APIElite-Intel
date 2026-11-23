import { useEffect, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

let activeLenis: Lenis | null = null;

/**
 * Scrolls the page to a vertical position. Goes through Lenis when the smooth scroll is
 * active so its inertia and ScrollTrigger stay in step; plain scrolling otherwise.
 */
/** Scrolls through Lenis when it runs; `immediate` jumps without animating (keeps a view in place). */
export function scrollToPosition(y: number, onComplete?: () => void, immediate = false): void {
  if (activeLenis) {
    activeLenis.scrollTo(y, immediate ? { immediate: true, force: true, onComplete } : { duration: 0.9, onComplete });
    return;
  }
  window.scrollTo({ top: y, behavior: "auto" });
  onComplete?.();
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * Smooth, inertial scroll for the immersive home only (Lenis), driven by GSAP's
 * ticker so ScrollTrigger scenes stay in sync. Off when the visitor asks for
 * reduced motion: native scroll is then the honest default.
 */
export function useSmoothScroll(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return undefined;
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    activeLenis = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    document.documentElement.classList.add("has-smooth-scroll");
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      if (activeLenis === lenis) activeLenis = null;
      document.documentElement.classList.remove("has-smooth-scroll");
    };
  }, [enabled]);
}
