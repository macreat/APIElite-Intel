import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Volume2, VolumeX, X } from "lucide-react";
import { listStaffNotifications, markAllNotificationsRead } from "../../api/admin";
import type { StaffNotification } from "../../api/types";
import { useAdminSocket } from "../../hooks/useAdminSocket";
import {
  announce,
  autoplayAllowed,
  setSpeakerEnabled,
  speakerEnabled,
  speakerUnlocked,
  speechSupported,
  unlockSpeaker,
} from "../../lib/speaker";
import { relativeTime } from "../../lib/time";

const MAX_ITEMS = 60;
const MAX_TOASTS = 3;
const TOAST_MS = 15000;

function systemNotificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/** A desktop notification when the console is in a background tab or another window is on top. */
function showSystemNotification(notification: StaffNotification): void {
  if (!systemNotificationsSupported() || Notification.permission !== "granted" || !document.hidden) return;
  try {
    const shown = new Notification(notification.title, {
      body: notification.body || undefined,
      tag: `elite-${notification.id}`,
      icon: "/favicon.svg",
    });
    shown.onclick = () => {
      window.focus();
      if (notification.tracking_code) window.location.assign(`/admin?codigo=${notification.tracking_code}`);
      shown.close();
    };
  } catch {
    // some mobile browsers only allow notifications from a service worker: the toast still shows
  }
}

/**
 * The console's bell (new orders, payments, transfers to check), its loudspeaker and the cards
 * that pop up when something arrives. Every alert is also kept on the server, so whatever arrives
 * while the connection is down shows up as soon as it comes back.
 */
export function NotificationCenter() {
  const [items, setItems] = useState<StaffNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<StaffNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [speaker, setSpeaker] = useState(() => speakerEnabled());
  const [audioReady, setAudioReady] = useState(() => speakerUnlocked());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const panelRef = useRef<HTMLDivElement>(null);
  const speakerRef = useRef(speaker);
  speakerRef.current = speaker;
  /** The newest alert already on screen, so a reload of the list only pops up what is new. */
  const newestSeen = useRef<number | null>(null);

  const pop = useCallback((notification: StaffNotification, speak: boolean) => {
    setToasts((current) => [notification, ...current.filter((t) => t.id !== notification.id)].slice(0, MAX_TOASTS));
    window.setTimeout(() => setToasts((current) => current.filter((t) => t.id !== notification.id)), TOAST_MS);
    if (speak && speakerRef.current && notification.speak) announce(notification.speak);
    showSystemNotification(notification);
  }, []);

  const load = useCallback(async () => {
    try {
      const data = await listStaffNotifications();
      setItems(data.items);
      setUnread(data.unread);
      const previous = newestSeen.current;
      const newest = data.items[0]?.id ?? null;
      if (previous !== null && newest !== null) {
        // Alerts that arrived while the console was offline: show them, say only the latest.
        const missed = data.items.filter((n) => n.id > previous && !n.read_at);
        missed.slice(0, MAX_TOASTS).reverse().forEach((n, i, list) => pop(n, i === list.length - 1));
      }
      if (newest !== null) newestSeen.current = Math.max(newest, previous ?? 0);
      else newestSeen.current ??= 0;
    } catch {
      // offline: the next reconnection loads them
    }
  }, [pop]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [load]);

  const status = useAdminSocket((event) => {
    if (event.type !== "notification") return;
    const notification = event.notification;
    setItems((current) => [notification, ...current.filter((n) => n.id !== notification.id)].slice(0, MAX_ITEMS));
    setUnread((count) => count + 1);
    newestSeen.current = Math.max(notification.id, newestSeen.current ?? 0);
    pop(notification, true);
  });

  // Back online after a drop (the tunnel, the Wi-Fi, a deploy): fetch what was missed.
  const droppedOnce = useRef(false);
  useEffect(() => {
    if (status === "offline") droppedOnce.current = true;
    else if (status === "online" && droppedOnce.current) {
      droppedOnce.current = false;
      void load();
    }
  }, [status, load]);

  // After a reload the speaker is "on". Where the browser allows autoplay for the console (the
  // counter PC) it sounds right away; elsewhere it stays mute until the first touch.
  useEffect(() => {
    if (!speaker || audioReady) return undefined;
    let alive = true;
    void autoplayAllowed().then((allowed) => {
      if (alive && allowed) setAudioReady(true);
    });
    return () => {
      alive = false;
    };
  }, [speaker, audioReady]);

  useEffect(() => {
    if (!speaker || audioReady) return undefined;
    const unlock = () => {
      unlockSpeaker(false);
      setAudioReady(true);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [speaker, audioReady]);

  const markRead = useCallback(async () => {
    setUnread(0);
    setItems((current) => current.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
    try {
      await markAllNotificationsRead();
    } catch {
      // the badge comes back on the next load if this failed
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function toggleSpeaker() {
    const next = !speaker;
    setSpeaker(next);
    setSpeakerEnabled(next);
    if (next) {
      unlockSpeaker();
      setAudioReady(true);
      if (systemNotificationsSupported() && Notification.permission === "default") void Notification.requestPermission();
    } else if (speechSupported()) window.speechSynthesis.cancel();
  }

  function dismiss(id: number) {
    setToasts((current) => current.filter((t) => t.id !== id));
  }

  return (
    <>
      {speechSupported() && (
        <button
          type="button"
          className={`icon-btn${speaker ? " icon-btn--on" : ""}`}
          onClick={toggleSpeaker}
          aria-pressed={speaker}
          aria-label={speaker ? "Apagar el altavoz" : "Encender el altavoz"}
          title={speaker ? "Altavoz encendido: lee en voz alta los pedidos nuevos y los pagos" : "Altavoz apagado"}
        >
          {speaker ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
        </button>
      )}
      <button
        type="button"
        className="icon-btn bell"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={unread ? `Notificaciones, ${unread} sin leer` : "Notificaciones"}
      >
        <Bell aria-hidden="true" />
        {unread > 0 && <span className="bell__count">{unread > 99 ? "99+" : unread}</span>}
      </button>

      <div className="notif-toasts" aria-live="polite">
        {speaker && !audioReady && (
          <p className="notif-toast notif-toast--hint" role="status">
            Toca cualquier parte de la consola para que el altavoz pueda sonar.
          </p>
        )}
        {toasts.map((n) => (
          <div key={n.id} className={`notif-toast notif--${n.kind}`} role="status">
            <div className="notif-toast__head">
              <strong>{n.title}</strong>
              <button type="button" className="icon-btn icon-btn--sm" onClick={() => dismiss(n.id)} aria-label="Cerrar aviso">
                <X aria-hidden="true" />
              </button>
            </div>
            {n.body && <p className="muted">{n.body}</p>}
            {n.tracking_code && (
              <Link to={`/admin?codigo=${n.tracking_code}`} className="btn btn-primary btn-sm mt-2" onClick={() => dismiss(n.id)}>
                Ver pedido
              </Link>
            )}
          </div>
        ))}
      </div>

      {open && (
        <>
          <div className="drawer-backdrop" onClick={() => setOpen(false)} />
          <div className="drawer notif-drawer" role="dialog" aria-modal="true" aria-labelledby="notif-title" ref={panelRef} tabIndex={-1}>
            <div className="row-between">
              <h2 id="notif-title">Notificaciones</h2>
              <div className="row">
                {unread > 0 && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void markRead()}>
                    Marcar leídas
                  </button>
                )}
                <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Cerrar">
                  <X aria-hidden="true" />
                </button>
              </div>
            </div>
            {items.length === 0 && <p className="muted mt-4">Aquí aparecen los pedidos nuevos, los pagos y las transferencias por revisar.</p>}
            <ul className="notif-list mt-3">
              {items.map((n) => (
                <li key={n.id} className={`notif notif--${n.kind}${n.read_at ? "" : " notif--unread"}`}>
                  <div className="row-between">
                    <strong>{n.title}</strong>
                    <time dateTime={n.created_at} className="muted small">
                      {relativeTime(n.created_at, nowMs)}
                    </time>
                  </div>
                  {n.body && <p className="muted">{n.body}</p>}
                  {n.tracking_code && (
                    <Link to={`/admin?codigo=${n.tracking_code}`} className="btn btn-secondary btn-sm mt-2" onClick={() => setOpen(false)}>
                      Ver pedido
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </>
  );
}
