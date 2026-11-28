import type { ComponentType } from "react";
import { trackEvent } from "../../lib/analytics";
import { SOCIAL_LINKS, type SocialNetwork } from "../../lib/social";

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

function TikTokIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M16.6 3c.3 2.3 1.7 3.9 4 4.1v3.1c-1.5.1-2.8-.4-4-1.2v5.8c0 3.6-2.9 6.2-6.3 6.2S4 18.4 4 15.1c0-3.6 3.2-6.4 7-5.9v3.2c-1.8-.4-3.5.8-3.5 2.6 0 1.5 1.2 2.7 2.8 2.7 1.7 0 2.9-1.2 2.9-3.3V3h3.4Z" />
    </svg>
  );
}

const ICONS: Record<SocialNetwork, ComponentType> = {
  instagram: InstagramIcon,
  tiktok: TikTokIcon,
};

interface SocialLinksProps {
  /** Where the link sits, so the console tells the footer and the tour apart. */
  source: string;
  className?: string;
  /** Pill buttons with the network name, or icon-only round links. */
  variant?: "buttons" | "icons";
}

export function SocialLinks({ source, className, variant = "buttons" }: SocialLinksProps) {
  return (
    <ul className={["social-links", `social-links--${variant}`, className].filter(Boolean).join(" ")}>
      {SOCIAL_LINKS.map((link) => {
        const Icon = ICONS[link.network];
        return (
          <li key={link.network}>
            <a
              className={`social-link social-link--${link.network}`}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${link.label}: ${link.handle} (se abre en otra pestaña)`}
              onClick={() => trackEvent("social_follow", `${link.network} · ${source}`)}
            >
              <Icon />
              {variant === "buttons" && (
                <span className="social-link__text">
                  <strong>{link.label}</strong>
                  <span>{link.handle}</span>
                </span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
