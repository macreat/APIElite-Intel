/** The shop's public profiles. One place, so the footer and the tour never drift apart. */
export type SocialNetwork = "instagram" | "tiktok";

export interface SocialLink {
  network: SocialNetwork;
  label: string;
  handle: string;
  url: string;
}

export const SOCIAL_LINKS: readonly SocialLink[] = [
  {
    network: "instagram",
    label: "Instagram",
    handle: "@elit.eintel",
    url: "https://www.instagram.com/elit.eintel/",
  },
  {
    network: "tiktok",
    label: "TikTok",
    handle: "@user7869259690097",
    url: "https://www.tiktok.com/@user7869259690097",
  },
];
