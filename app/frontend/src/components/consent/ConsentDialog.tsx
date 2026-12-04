import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { X } from "lucide-react";
import { BrandMark } from "../brand/Brand";
import { CONSENT_CHANGE_EVENT, OPEN_COOKIES_EVENT, readConsent, saveConsent } from "../../lib/consent";
import { isIntroPlaying, whenIntroDone } from "../../lib/introSignal";
import "../../styles/consent.css";

/** The home intro is lazy: wait this long for it to start before assuming it will not. */
const INTRO_START_GRACE_MS = 4000;
const INTRO_SETTLE_MS = 250;

function introExpected(pathname: string): boolean {
  // Same rule as the intro itself: home only, never under reduced motion, once per session.
  if (pathname !== "/" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    return window.sessionStorage.getItem("elite:intro:seen") !== "1";
  } catch {
    return false;
  }
}

/**
 * First-visit privacy dialog. On the home it waits for the intro, so the two never overlap.
 * Mounted once in SiteLayout; the footer and the policy page reopen it with `elite:open-cookies`.
 */
export function ConsentDialog() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [functional, setFunctional] = useState(true);
  const cardRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  // First visit: open once the intro (if any) is over.
  useEffect(() => {
    if (readConsent()) return undefined;
    let cancelled = false;
    let cleanupIntro: () => void = () => undefined;
    let fallback: ReturnType<typeof setTimeout> | undefined;
    let settle: ReturnType<typeof setTimeout> | undefined;
    let observer: MutationObserver | undefined;

    const show = () => {
      if (!cancelled && !readConsent()) setOpen(true);
    };
    const waitForIntro = () => {
      observer?.disconnect();
      clearTimeout(fallback);
      // A short beat after the intro: its layer is removed from the DOM before the dialog appears.
      cleanupIntro = whenIntroDone(() => {
        settle = setTimeout(show, INTRO_SETTLE_MS);
      });
    };

    if (isIntroPlaying()) {
      waitForIntro();
    } else if (introExpected(pathnameRef.current)) {
      observer = new MutationObserver(() => {
        if (isIntroPlaying()) waitForIntro();
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-intro"] });
      fallback = setTimeout(() => {
        observer?.disconnect();
        show();
      }, INTRO_START_GRACE_MS);
    } else {
      show();
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      clearTimeout(fallback);
      clearTimeout(settle);
      cleanupIntro();
    };
  }, []);

  // Reopen on request.
  useEffect(() => {
    const reopen = () => {
      setFunctional(readConsent()?.functional ?? true);
      setShowPreferences(false);
      setOpen(true);
    };
    const closeIfDecided = () => {
      if (readConsent()) setOpen(false);
    };
    window.addEventListener(OPEN_COOKIES_EVENT, reopen);
    window.addEventListener(CONSENT_CHANGE_EVENT, closeIfDecided);
    return () => {
      window.removeEventListener(OPEN_COOKIES_EVENT, reopen);
      window.removeEventListener(CONSENT_CHANGE_EVENT, closeIfDecided);
    };
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setShowPreferences(false);
  }, []);

  // Focus moves into the dialog and returns to where it was.
  useEffect(() => {
    if (!open) return undefined;
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cardRef.current?.focus();
    return () => {
      const target = returnFocusRef.current;
      if (target && document.contains(target)) target.focus();
    };
  }, [open]);

  // Keep Tab inside the card; Escape closes a reopened dialog but never a first-time choice.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (readConsent()) close();
        return;
      }
      if (event.key !== "Tab" || !cardRef.current) return;
      const focusable = Array.from(
        cardRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === cardRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  function decide(choice: { functional: boolean }) {
    saveConsent(choice);
    close();
  }

  if (!open) return null;

  const decided = readConsent() !== null;

  return (
    <div className="consent" role="dialog" aria-modal="true" aria-labelledby="consent-title">
      <div className="consent__backdrop" aria-hidden="true" />
      <div className="consent__card" ref={cardRef} tabIndex={-1}>
        {decided && (
          <button type="button" className="consent__close" onClick={close} aria-label="Cerrar">
            <X aria-hidden="true" />
          </button>
        )}

        <div className="consent__head">
          <BrandMark className="consent__mark" />
          <h2 id="consent-title">Tu privacidad</h2>
        </div>

        <div className="consent__body">
          <p>
            Guardamos en tu navegador lo necesario para que la tienda funcione: tu carrito, tu sesión y el pedido en
            curso. Si lo permites, también recordamos que ya viste el recorrido guiado y tu preferencia de ocultar
            montos. No hay publicidad; las visitas se cuentan de forma anónima y sin cookies.
          </p>
          <Link to="/cookies" className="consent__link" onClick={close}>
            Política de cookies
          </Link>
        </div>

        {showPreferences && (
          <div className="consent__prefs">
            <PreferenceRow
              title="Necesarias"
              description="Carrito, sesión, esta elección y el pedido en curso. Siempre activas."
              checked
              locked
            />
            <PreferenceRow
              title="Funcionales"
              description="Recordar que ya viste el recorrido guiado y tu preferencia de ocultar montos."
              checked={functional}
              onChange={() => setFunctional((value) => !value)}
            />
          </div>
        )}

        <div className="consent__actions">
          {showPreferences ? (
            <button type="button" className="btn btn-primary" onClick={() => decide({ functional })}>
              Guardar preferencias
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-primary" onClick={() => decide({ functional: true })}>
                Aceptar todas
              </button>
              <div className="consent__pair">
                <button type="button" className="btn btn-secondary" onClick={() => decide({ functional: false })}>
                  Solo necesarias
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowPreferences(true)}
                >
                  Preferencias
                </button>
              </div>
            </>
          )}
        </div>

        <div className="consent__sign">
          <span>Diseñado y mantenido por</span>
          <a href="https://github.com/Macreat" target="_blank" rel="noopener noreferrer">
            <img src="/brand/macreat-signature.webp" alt="Macreat" width={124} height={48} />
          </a>
        </div>
      </div>
    </div>
  );
}

function PreferenceRow({
  title,
  description,
  checked,
  locked = false,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  locked?: boolean;
  onChange?: () => void;
}) {
  return (
    <div className="consent__row">
      <div>
        <p className="consent__row-title">{title}</p>
        <p className="consent__row-text">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={`Cookies ${title.toLowerCase()}`}
        disabled={locked}
        className="consent__switch"
        onClick={onChange}
      >
        <span aria-hidden="true" />
      </button>
    </div>
  );
}
