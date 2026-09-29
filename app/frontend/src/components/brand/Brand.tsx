import { Link } from "react-router-dom";

/**
 * Elite Intel's three-hexagon mark, same paths and colors as
 * repository/elite-intel/frontend/src/components/layout/TopBar.tsx (EliteLogo).
 */
export function BrandMark({ className = "brand__mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="22 22 56 60" fill="none" aria-hidden="true" focusable="false">
      <path
        d="M38 48 L49.5 54.6 L49.5 67.8 L38 74.4 L26.5 67.8 L26.5 54.6 Z"
        stroke="var(--brand-hex-dim)"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M62 48 L73.5 54.6 L73.5 67.8 L62 74.4 L50.5 67.8 L50.5 54.6 Z"
        stroke="var(--brand-hex-dim)"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M50 30 L61.5 36.6 L61.5 49.8 L50 56.4 L38.5 49.8 L38.5 36.6 Z"
        stroke="var(--mint-600)"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <circle cx="38" cy="48" r="3.7" fill="var(--brand-node-dim)" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />
      <circle cx="62" cy="48" r="3.7" fill="var(--brand-node-dim)" stroke="rgba(255,255,255,0.22)" strokeWidth="0.35" />
      <circle cx="50" cy="56.4" r="4" fill="var(--brand-node)" stroke="#ffffff" strokeWidth="0.35" />
    </svg>
  );
}

interface BrandProps {
  /** Which Elite product this is: "Tienda" for customers, "Mostrador" for staff. */
  product?: string;
  to?: string;
  variant?: "bar" | "hero";
}

/** Mark + "ELITE INTEL" wordmark, as in the Elite Intel top bar. */
export function Brand({ product, to = "/", variant = "bar" }: BrandProps) {
  const label = product ? `Elite Intel ${product}, inicio` : "Elite Intel, inicio";
  return (
    <Link to={to} className={`brand${variant === "hero" ? " brand--hero" : ""}`} aria-label={label}>
      <BrandMark />
      <span className="brand__word" aria-hidden="true">
        ELITE <b>INTEL</b>
      </span>
      {product && variant === "bar" && (
        <span className="brand__product" aria-hidden="true">
          {product}
        </span>
      )}
    </Link>
  );
}
