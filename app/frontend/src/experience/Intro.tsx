import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { gsap } from "./motion";
import { hexPath, honeycomb } from "./hexMath";
import { markIntroDone, markIntroPlaying } from "../lib/introSignal";
import { rememberIntroSeen, shouldPlayIntro } from "./introPolicy";

const WORD = "ELITE INTEL".split("");
const RINGS = 3;
// The three logo paths (the same geometry as the TopBar EliteLogo), drawn in a 56x60 box around (50, 52).
const MARK = [
  { d: "M50 30 L61.5 36.6 L61.5 49.8 L50 56.4 L38.5 49.8 L38.5 36.6 Z", color: "#00d4aa" },
  { d: "M38 48 L49.5 54.6 L49.5 67.8 L38 74.4 L26.5 67.8 L26.5 54.6 Z", color: "#2b6cb0" },
  { d: "M62 48 L73.5 54.6 L73.5 67.8 L62 74.4 L50.5 67.8 L50.5 54.6 Z", color: "#2b6cb0" },
];

interface Geometry {
  width: number;
  height: number;
  /** Honeycomb cell radius; also the radius of the iris when it opens. */
  cell: number;
  /** Scale of the mark so it sits inside the center cell. */
  markScale: number;
  /** Iris radius that clears the viewport corners. */
  irisEnd: number;
}

function measure(): Geometry {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const cell = width < 720 ? 44 : 62;
  return {
    width,
    height,
    cell,
    markScale: (cell * 0.866 - 2) / 28,
    irisEnd: Math.hypot(width, height) * 0.64,
  };
}

/**
 * Cinematic opening (after Essentia's logo preloader), about 2.8 s: a honeycomb of thin
 * lines draws outward ring by ring, the Elite mark draws in the center cell, the wordmark
 * and a counter run along the bottom, then a hexagonal iris opens on the hero.
 * Once per browser session; skippable by button, Escape or a click on the layer; it
 * leaves the DOM when done and never traps focus.
 * `onReveal` fires when the iris starts to open (or at once when there is no intro).
 */
export function Intro({ reducedMotion, onReveal }: { reducedMotion: boolean; onReveal: () => void }) {
  const [playing, setPlaying] = useState(() => shouldPlayIntro(reducedMotion));
  const rootRef = useRef<HTMLDivElement>(null);
  const revealRef = useRef(onReveal);
  const skipRef = useRef<() => void>(() => undefined);
  const geometry = useMemo(measure, []);

  useEffect(() => {
    revealRef.current = onReveal;
  }, [onReveal]);

  // Marks the intro as playing before the first paint so first-visit dialogs wait for it.
  useLayoutEffect(() => {
    if (!playing) return undefined;
    markIntroPlaying();
    rememberIntroSeen();
    const root = rootRef.current;
    if (!root) return undefined;

    let revealed = false;
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      revealRef.current();
    };
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      reveal();
      markIntroDone();
      setPlaying(false);
    };

    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root);
      const cells = q(".intro__cell");
      const counter = root.querySelector<HTMLElement>(".intro__count");
      const count = { value: 0 };

      gsap.set(q(".intro__letter"), { yPercent: 115 });
      gsap.set(q(".intro__node"), { scale: 0, svgOrigin: "50 56.4" });
      // The iris is closed until it opens; both shapes are drawn around the origin of their group.
      gsap.set(q(".intro__hole, .intro__rim"), { scale: 0, svgOrigin: "0 0" });
      gsap.set(".intro__rim", { opacity: 0 });

      const iris = gsap.timeline({ paused: true, onComplete: finish });
      iris
        .to(".intro__rim", { opacity: 1, duration: 0.12, ease: "none" }, 0)
        .fromTo(
          q(".intro__hole, .intro__rim"),
          { scale: geometry.cell },
          { scale: geometry.irisEnd, duration: 0.95, ease: "power2.in", svgOrigin: "0 0", immediateRender: false },
          0,
        )
        .to(q(".intro__fade"), { opacity: 0, duration: 0.45, ease: "power1.out" }, 0.05)
        .to(".intro__rim", { opacity: 0, duration: 0.2, ease: "none" }, 0.75);

      const startIris = () => {
        reveal();
        iris.play();
      };

      const tl = gsap.timeline();
      for (let ring = 0; ring <= RINGS; ring += 1) {
        tl.fromTo(
          cells.filter((cell) => cell.getAttribute("data-ring") === String(ring)),
          { strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration: 0.55, ease: "power2.out", stagger: 0.012 },
          ring * 0.17,
        );
      }
      tl.fromTo(q(".intro__mark path"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, ease: "power2.inOut", stagger: 0.14 }, 0.4)
        .to(q(".intro__node"), { scale: 1, duration: 0.4, ease: "back.out(2.4)" }, 1.35)
        .to(q(".intro__letter"), { yPercent: 0, duration: 0.5, ease: "power3.out", stagger: 0.045 }, 0.75)
        .to(".intro__line", { scaleX: 1, duration: 1.8, ease: "power1.inOut" }, 0)
        .to(
          count,
          {
            value: 100,
            duration: 1.8,
            ease: "power1.inOut",
            onUpdate: () => {
              if (counter) counter.textContent = String(Math.round(count.value)).padStart(3, "0");
            },
          },
          0,
        )
        .call(startIris, undefined, 1.85);

      skipRef.current = () => {
        tl.kill();
        reveal();
        // The iris finishes in about 0.4 s whatever it has already done.
        const remaining = iris.paused() && iris.progress() === 0 ? 1 : 1 - iris.progress();
        iris.timeScale(Math.max(1, (iris.duration() * remaining) / 0.4));
        iris.play();
      };
    }, root);

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") skipRef.current();
    };
    // The page does not scroll behind the intro.
    const block = (event: Event) => event.preventDefault();
    window.addEventListener("keydown", onKey);
    root.addEventListener("wheel", block, { passive: false });
    root.addEventListener("touchmove", block, { passive: false });

    return () => {
      window.removeEventListener("keydown", onKey);
      root.removeEventListener("wheel", block);
      root.removeEventListener("touchmove", block);
      ctx.revert();
      markIntroDone();
      skipRef.current = () => undefined;
    };
  }, [playing, geometry]);

  // No intro (seen, reduced motion): the hero may play right away.
  useEffect(() => {
    if (!playing) revealRef.current();
  }, [playing]);

  if (!playing) return null;

  const { width, height, cell, markScale } = geometry;
  const cx = width / 2;
  const cy = height / 2;
  const hexes = honeycomb(RINGS, cell);

  return (
    <div ref={rootRef} className="intro" onClick={() => skipRef.current()}>
      <svg className="intro__svg" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <defs>
          <mask id="intro-iris" maskUnits="userSpaceOnUse" x={-width} y={-height} width={width * 3} height={height * 3}>
            <rect x={-width} y={-height} width={width * 3} height={height * 3} fill="#fff" />
            <g transform={`translate(${cx} ${cy})`}>
              <path className="intro__hole" d={hexPath(0, 0, 1)} fill="#000" />
            </g>
          </mask>
        </defs>
        <rect x={-width} y={-height} width={width * 3} height={height * 3} fill="#0a0e1a" mask="url(#intro-iris)" />
        <g className="intro__fade" transform={`translate(${cx} ${cy})`}>
          {hexes.map((hex) => (
            <path
              key={`${hex.cx}:${hex.cy}`}
              className="intro__cell"
              data-ring={hex.ring}
              pathLength={1}
              d={hexPath(hex.cx, hex.cy, cell)}
            />
          ))}
          <g className="intro__mark" transform={`scale(${markScale}) translate(-50 -52)`}>
            {MARK.map((path) => (
              <path key={path.d} pathLength={1} d={path.d} stroke={path.color} />
            ))}
            <circle className="intro__node" cx="50" cy="56.4" r="3.4" />
          </g>
        </g>
        <g transform={`translate(${cx} ${cy})`}>
          <path className="intro__rim" d={hexPath(0, 0, 1)} />
        </g>
      </svg>
      <div className="intro__hud intro__fade" aria-hidden="true">
        <p className="intro__word">
          {WORD.map((letter, index) => (
            <span key={index} className={`intro__mask${index >= 6 ? " intro__mask--mint" : ""}`}>
              <span className="intro__letter">{letter === " " ? " " : letter}</span>
            </span>
          ))}
        </p>
        <span className="intro__count">000</span>
      </div>
      <span className="intro__line intro__fade" aria-hidden="true" />
      <button
        type="button"
        className="intro__skip intro__fade"
        onClick={(event) => {
          event.stopPropagation();
          skipRef.current();
        }}
      >
        Saltar intro
      </button>
    </div>
  );
}
