import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowLeft, MessageCircle, Navigation } from "lucide-react";
import { useStoreInfo, mapsDirectionsUrl } from "../../hooks/useStoreInfo";
import { scrollToPosition, useReducedMotion, useSmoothScroll } from "../../experience/motion";
import { whatsappLink } from "../../lib/whatsapp";
import { trackEvent } from "../../lib/analytics";
import { SocialLinks } from "../../components/ui/SocialLinks";

const VIDEO_MP4 = "/conocenos/recorrido.mp4";
const VIDEO_WEBM = "/conocenos/recorrido.webm";
const POSTER = "/conocenos/recorrido-inicio.jpg";
const FINAL_FRAME = "/conocenos/recorrido-final.jpg";
/** 4:5, with the plants of the counter window at the top right. */
const PORTRAIT = "/conocenos/personal-retrato.webp";

/** Where the visit is at each point of the scroll (0..1), in the order the video shows it. */
const CHAPTERS = [
  {
    from: 0,
    eyebrow: "Pasto, Nariño",
    title: "Barrio La Aurora",
    body: "Bajo el cielo de Pasto, en diagonal a la Panadería Los Pinos.",
  },
  {
    from: 0.2,
    eyebrow: "Cra 32 # 10-48",
    title: "Aquí estamos",
    body: "Busca el aviso azul de recargas y la puerta de vidrio.",
  },
  {
    from: 0.38,
    eyebrow: "Sigue avanzando",
    title: "Entra sin tocar la puerta",
    body: "Atraviesa el vidrio. Adentro te espera todo lo que necesitas.",
  },
  {
    from: 0.5,
    eyebrow: "Adentro",
    title: "Papelería, impresiones y recargas",
    body: "Computadores, vitrina, accesorios para celular y regalos.",
  },
  {
    from: 0.84,
    eyebrow: "El mostrador",
    title: "Te atendemos",
    body: "Al fondo, detrás de la vitrina, está quien te atiende.",
  },
];

/** The scroll length of the visit, in screen heights. */
const TOUR_SCREENS = 6;

function chapterAt(progress: number): number {
  let index = 0;
  CHAPTERS.forEach((chapter, i) => {
    if (progress >= chapter.from) index = i;
  });
  return index;
}

/**
 * A virtual visit: the scroll walks the camera from the street, through the door like a ghost,
 * to the counter; the last frame stays and the person who attends introduces herself.
 * The video is silent and fully downloaded first, so scrubbing never stutters on a phone.
 */
export function Conocenos() {
  const info = useStoreInfo();
  const reducedMotion = useReducedMotion();
  useSmoothScroll(!reducedMotion);
  // Arriving from the middle of the home must not drop the visitor at the end of the walk.
  useEffect(() => {
    scrollToPosition(0, undefined, true);
  }, []);
  const tourRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const backdropRef = useRef<HTMLVideoElement>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(0);
  const [progress, setProgress] = useState(0);

  // A walk-through uploaded from the console (Ajustes > Página de inicio) replaces the built-in one.
  const uploadedVideo = info?.about?.video_url ?? null;

  // Download the whole video before scrubbing: seeking a half-buffered stream stutters.
  useEffect(() => {
    if (reducedMotion) return undefined;
    let url: string | null = null;
    let cancelled = false;
    const canWebm =
      document
        .createElement("video")
        .canPlayType('video/webm; codecs="vp9"') !== "";
    const source = uploadedVideo ?? (canWebm ? VIDEO_WEBM : VIDEO_MP4);
    (async () => {
      try {
        const response = await fetch(source);
        const total = Number(response.headers.get("content-length") ?? 0);
        const reader = response.body?.getReader();
        if (!reader) throw new Error("no stream");
        const chunks: BlobPart[] = [];
        let received = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.length;
          if (total && !cancelled) setLoaded(received / total);
        }
        if (cancelled) return;
        const type = response.headers.get("content-type") ?? (canWebm && !uploadedVideo ? "video/webm" : "video/mp4");
        url = URL.createObjectURL(new Blob(chunks, { type }));
        setSrc(url);
        setLoaded(1);
      } catch {
        if (!cancelled) {
          setSrc(uploadedVideo ?? VIDEO_MP4); // the browser streams it instead
          setLoaded(1);
        }
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [reducedMotion, uploadedVideo]);

  // Scroll -> video time, eased every frame so the camera glides instead of jumping.
  useEffect(() => {
    if (reducedMotion || !src) return undefined;
    const tour = tourRef.current;
    const video = videoRef.current;
    const backdrop = backdropRef.current;
    const portal = portalRef.current;
    if (!tour || !video) return undefined;
    trackEvent("virtual_tour", "inicio");
    let frame = 0;
    let shown = 0;
    let lastProgress = -1;
    let tiltX = 0;
    let tiltY = 0;
    let pointerX = 0;
    let pointerY = 0;

    const onPointer = (event: PointerEvent) => {
      pointerX = event.clientX / window.innerWidth - 0.5;
      pointerY = event.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    const tick = () => {
      const rect = tour.getBoundingClientRect();
      const span = rect.height - window.innerHeight;
      const target = span > 0 ? Math.min(1, Math.max(0, -rect.top / span)) : 0;
      // Eased follow on top of Lenis: smooth at any scroll speed, settles on the exact frame.
      shown += (target - shown) * 0.22;
      if (Math.abs(target - shown) < 0.0005) shown = target;
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      if (duration > 0) {
        const time = Math.min(duration - 0.04, shown * duration);
        if (Math.abs(video.currentTime - time) > 1 / 60) {
          video.currentTime = time;
          if (backdrop && Math.abs(backdrop.currentTime - time) > 0.25)
            backdrop.currentTime = time;
        }
      }
      if (Math.abs(shown - lastProgress) > 0.001) {
        lastProgress = shown;
        setProgress(shown);
      }
      // VR feel: the portal leans a little with the pointer and breathes with the walk.
      tiltX += (pointerY * -6 - tiltX) * 0.08;
      tiltY += (pointerX * 8 - tiltY) * 0.08;
      if (portal) {
        const sway = Math.sin(shown * Math.PI * 6) * 0.6;
        portal.style.transform = `perspective(1400px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${(tiltY + sway).toFixed(2)}deg)`;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [src, reducedMotion]);

  useEffect(() => {
    if (progress > 0.97) trackEvent("virtual_tour", "final");
    // Only the first arrival at the end matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress > 0.97]);

  const about = info?.about;
  const name = about?.employee_name ?? "Nidia Gómez";
  const firstName = name.split(" ")[0];
  const role = about?.employee_role ?? "Te atiende en el mostrador";
  const greeting = about?.employee_message ?? about?.intro;
  const portrait = about?.photo_url ?? PORTRAIT;
  const chapter = chapterAt(progress);
  const ready = loaded >= 1 && src !== null;
  const directions = info?.location
    ? mapsDirectionsUrl(`${info.location.lat},${info.location.lng}`)
    : mapsDirectionsUrl(info?.maps_query ?? "Cra 32 # 10-48, Pasto, Nariño");

  const profile = (
    <section className="tour-meet" aria-labelledby="meet-title">
      <img
        className="tour-meet__frame"
        src={FINAL_FRAME}
        alt=""
        aria-hidden="true"
      />
      <div className="tour-meet__card">
        <img
          className="tour-meet__photo"
          src={portrait}
          alt={`Foto de ${name} en el mostrador, con las plantas de la ventana`}
          width={640}
          height={800}
        />
        <p className="xp-eyebrow">Conoce a quien te atiende</p>
        <h2 id="meet-title">{name}</h2>
        <p className="tour-meet__role">{role}</p>
        {greeting && <blockquote className="tour-meet__quote">{greeting}</blockquote>}
        <div className="tour-meet__actions">
          {info?.whatsapp && (
            <a
              className="btn btn-whatsapp"
              href={whatsappLink(
                info.whatsapp,
                `Hola ${firstName}, vi el recorrido virtual de Élité Intel.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent("whatsapp_contact", "conocenos")}
            >
              <MessageCircle aria-hidden="true" /> Escríbele a {firstName}
            </a>
          )}
          <a
            className="btn btn-primary"
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackEvent("maps_directions", "conocenos")}
          >
            <Navigation aria-hidden="true" /> Cómo llegar
          </a>
          <Link className="btn btn-ghost" to="/">
            <ArrowLeft aria-hidden="true" /> Volver al inicio
          </Link>
        </div>
      </div>
      <aside className="tour-follow" aria-labelledby="follow-title">
        <p className="xp-eyebrow">Síguenos en redes</p>
        <h3 id="follow-title">Élité Intel también está en tu celular</h3>
        <p className="tour-follow__text">
          Promociones, novedades del mostrador y el día a día de la tienda. Síguenos y entérate
          primero.
        </p>
        <SocialLinks source="conocenos" />
      </aside>
    </section>
  );

  if (reducedMotion) {
    return (
      <div className="tour tour--still">
        <section className="container mt-6 mb-6 stack">
          <p className="xp-eyebrow">Recorrido virtual</p>
          <h1>Así se llega a Élité Intel</h1>
          <video
            className="tour-still__video"
            src={VIDEO_MP4}
            poster={POSTER}
            controls
            muted
            playsInline
            preload="metadata"
            aria-label="Recorrido desde la calle hasta el mostrador, sin sonido"
          />
          <ol className="tour-still__steps">
            {CHAPTERS.map((c) => (
              <li key={c.title}>
                <strong>{c.title}.</strong> {c.body}
              </li>
            ))}
          </ol>
        </section>
        {profile}
      </div>
    );
  }

  return (
    <div className="tour">
      <section
        ref={tourRef}
        className="tour-walk"
        style={{ height: `${TOUR_SCREENS * 100}vh` }}
        aria-label="Recorrido virtual hasta el mostrador"
      >
        <div className="tour-stage">
          <video
            ref={backdropRef}
            className="tour-backdrop"
            src={src ?? undefined}
            poster={POSTER}
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
            tabIndex={-1}
          />
          <div className="tour-vignette" aria-hidden="true" />
          <div ref={portalRef} className="tour-portal">
            <video
              ref={videoRef}
              className="tour-video"
              src={src ?? undefined}
              poster={POSTER}
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              aria-label="Recorrido sin sonido desde la calle hasta el mostrador de Élité Intel"
            />
            <span className="tour-portal__glow" aria-hidden="true" />
          </div>

          <div className="tour-captions" aria-live="polite">
            {CHAPTERS.map((c, i) => (
              <div
                key={c.title}
                className={`tour-caption${i === chapter ? " is-active" : ""}`}
                aria-hidden={i !== chapter}
              >
                <p className="xp-eyebrow">{c.eyebrow}</p>
                <h1 className="tour-caption__title">{c.title}</h1>
                <p className="muted">{c.body}</p>
              </div>
            ))}
          </div>

          <div className="tour-progress" aria-hidden="true">
            <span
              className="tour-progress__bar"
              style={{ transform: `scaleY(${progress})` }}
            />
            {CHAPTERS.map((c, i) => (
              <span
                key={c.title}
                className={`tour-progress__dot${i <= chapter ? " is-done" : ""}`}
                style={{ top: `${c.from * 100}%` }}
              />
            ))}
          </div>

          {!ready && (
            <div className="tour-loading" role="status">
              Preparando el recorrido… {Math.round(loaded * 100)} %
            </div>
          )}
          {ready && progress < 0.02 && (
            <p className="tour-hint">
              Desliza para entrar <ArrowDown aria-hidden="true" />
            </p>
          )}
        </div>
      </section>
      {profile}
    </div>
  );
}
