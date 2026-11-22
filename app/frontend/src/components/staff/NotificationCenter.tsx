import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Volume2, VolumeX, X } from "lucide-react";
import { listStaffNotifications, markAllNotificationsRead } from "../../api/admin";
import type { StaffNotification } from "../../api/types";
import { useAdminSocket } from "../../hooks/useAdminSocket";
import { announce, setSpeakerEnabled, speakerEnabled, speechSupported, unlockSpeaker } from "../../lib/speaker";
import { relativeTime } from "../../lib/time";

const MAX_ITEMS = 60;

/** The console's bell (confirmed orders, payments, transfers to check) and its loudspeaker. */
export function NotificationCenter() {
  const [items, setItems] = useState<StaffNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [speaker, setSpeaker] = useState(() => speakerEnabled());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const panelRef = useRef<HTMLDivElement>(null);
  const speakerRef = useRef(speaker);
  speakerRef.current = speaker;

  useEffect(() => {
    listStaffNotifications()
      .then((data) => {
        setItems(data.items);
        setUnread(data.unread);
      })
      .catch(() => undefined);
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useAdminSocket((event) => {
    if (event.type !== "notification") return;
    setItems((current) => [event.notification, ...current.filter((n) => n.id !== event.notification.id)].slice(0, MAX_ITEMS));
    setUnread((count) => count + 1);
    if (speakerRef.current && event.notification.speak) announce(event.notification.speak);
  });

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
    if (next) unlockSpeaker();
    else if (speechSupported()) window.speechSynthesis.cancel();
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
          title={speaker ? "Altavoz encendido: lee en voz alta los pagos y pedidos confirmados" : "Altavoz apagado"}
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
            {items.length === 0 && <p className="muted mt-4">Aquí aparecen los pedidos confirmados, pagos y transferencias por revisar.</p>}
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
