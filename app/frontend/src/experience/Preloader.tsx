import { useEffect, useState } from "react";

const SEEN_KEY = "elite:preloader:seen";

/**
 * Opening moment (after Essentia's preloader): the Elite mark is drawn line by line,
 * the wordmark settles, then the curtain lifts. Once per browser session, about
 * 1.8 s, never blocks input (pointer-events: none), skipped under reduced motion.
 */
export function Preloader({ reducedMotion }: { reducedMotion: boolean }) {
  const [state, setState] = useState<"hidden" | "drawing" | "leaving">(() => {
    if (reducedMotion) return "hidden";
    try {
      return sessionStorage.getItem(SEEN_KEY) ? "hidden" : "drawing";
    } catch {
      return "drawing";
    }
  });

  useEffect(() => {
    if (state !== "drawing") return undefined;
    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* private mode: the preloader simply shows again next time */
    }
    const leave = setTimeout(() => setState("leaving"), 1500);
    const done = setTimeout(() => setState("hidden"), 2300);
    return () => {
      clearTimeout(leave);
      clearTimeout(done);
    };
  }, [state]);

  if (state === "hidden") return null;

  return (
    <div className={`preloader preloader--${state}`} aria-hidden="true">
      <svg className="preloader__mark" viewBox="22 22 56 60" fill="none">
        <path pathLength={1} d="M50 30 L61.5 36.6 L61.5 49.8 L50 56.4 L38.5 49.8 L38.5 36.6 Z" className="draw draw--mint" />
        <path pathLength={1} d="M38 48 L49.5 54.6 L49.5 67.8 L38 74.4 L26.5 67.8 L26.5 54.6 Z" className="draw draw--dim d2" />
        <path pathLength={1} d="M62 48 L73.5 54.6 L73.5 67.8 L62 74.4 L50.5 67.8 L50.5 54.6 Z" className="draw draw--dim d3" />
        <circle cx="50" cy="56.4" r="4" className="preloader__node" />
      </svg>
      <p className="preloader__word">
        ELITE <b>INTEL</b>
      </p>
      <span className="preloader__line" />
    </div>
  );
}
