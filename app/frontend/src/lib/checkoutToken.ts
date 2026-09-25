/**
 * `checkout_url` from the API is a fully-qualified sandbox checkout link
 * (e.g. `https://host/pago/<token>` or `/pago/<token>`). The SPA renders its
 * own `/pago/:token` route, so we only need the trailing path segment.
 */
export function extractCheckoutToken(checkoutUrl: string): string | null {
  try {
    const path = checkoutUrl.startsWith("http")
      ? new URL(checkoutUrl).pathname
      : checkoutUrl;
    const segments = path.split("/").filter(Boolean);
    return segments.length > 0 ? segments[segments.length - 1] : null;
  } catch {
    return null;
  }
}
