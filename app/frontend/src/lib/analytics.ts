/**
 * Anonymous, first-party visit analytics.
 *
 * The visit id lives only in this page's memory: no cookie, no storage, no fingerprint, and the
 * server never stores the IP. A reload starts a new visit. The admin console sees views, time on
 * site and which services people look for; nobody can be identified.
 */

const ENDPOINT = "/api/v1/analytics/collect";
const PING_EVERY_MS = 15_000;

export type AnalyticsEventName =
  | "cta_recarga_casa"
  | "bemovil_service"
  | "whatsapp_print"
  | "whatsapp_contact"
  | "maps_directions"
  | "product_category"
  | "signup"
  | "review_click"
  | "qr_scan"
  | "virtual_tour"
  | "social_follow";

function newVisitId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const visitId = typeof crypto !== "undefined" && "getRandomValues" in crypto ? newVisitId() : `v${Date.now()}${Math.random().toString(16).slice(2, 12)}`;
let currentPath = "/";
let visibleSince: number | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let started = false;

function device(): "mobile" | "desktop" {
  return window.matchMedia?.("(max-width: 719px)").matches ? "mobile" : "desktop";
}

function send(body: Record<string, unknown>, beacon = false): void {
  const payload = JSON.stringify({ visit_id: visitId, device: device(), ...body });
  try {
    if (beacon && navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: "application/json" }));
      return;
    }
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // analytics never breaks the page
  }
}

/** Seconds visible since the last flush, then restart the clock. */
function flush(beacon = false): void {
  if (visibleSince === null) return;
  const seconds = Math.round((Date.now() - visibleSince) / 1000);
  visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  if (seconds > 0) send({ type: "ping", path: currentPath, seconds }, beacon);
}

function start(): void {
  if (started) return;
  started = true;
  visibleSince = document.visibilityState === "visible" ? Date.now() : null;
  timer = setInterval(() => flush(), PING_EVERY_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush(true);
    else visibleSince = Date.now();
  });
  window.addEventListener("pagehide", () => flush(true));
}

/** Call on every route change of the storefront (never in the console). */
export function trackPageview(path: string): void {
  if (path.startsWith("/admin") || path.startsWith("/sandbox")) return;
  const first = !started;
  start();
  flush();
  currentPath = path;
  // Where the visit came from only matters for its first page.
  send({ type: "pageview", path, referrer: first && document.referrer ? document.referrer : null });
  // Printed QR codes carry ?src= (tarjeta, qr-mostrador...): count each scan with its source and
  // the page it opens, so the card's two codes and the counter's are told apart in the console.
  if (first) {
    const source = new URLSearchParams(window.location.search).get("src");
    if (source && /^[a-z0-9-]{1,40}$/.test(source)) {
      trackEvent("qr_scan", path === "/" ? source : `${source} · ${path}`);
    }
  }
}

export function trackEvent(name: AnalyticsEventName, label?: string): void {
  send({ type: "event", path: currentPath, name, label: label ?? null });
}

/** For tests. */
export function stopTracking(): void {
  if (timer) clearInterval(timer);
  started = false;
}
