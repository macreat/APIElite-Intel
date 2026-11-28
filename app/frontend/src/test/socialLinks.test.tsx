import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const trackEvent = vi.fn();
vi.mock("../lib/analytics", () => ({ trackEvent: (...args: unknown[]) => trackEvent(...args) }));

import { SocialLinks } from "../components/ui/SocialLinks";

describe("SocialLinks", () => {
  it("links Instagram and TikTok in a new tab and names both handles", () => {
    render(<SocialLinks source="conocenos" />);
    const instagram = screen.getByRole("link", { name: /Instagram: @elit\.eintel/ });
    const tiktok = screen.getByRole("link", { name: /TikTok: @user7869259690097/ });
    expect(instagram).toHaveAttribute("href", "https://www.instagram.com/elit.eintel/");
    expect(tiktok).toHaveAttribute("href", "https://www.tiktok.com/@user7869259690097");
    for (const link of [instagram, tiktok]) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("counts each click with the network and where the link sits", () => {
    render(<SocialLinks source="footer" variant="icons" />);
    fireEvent.click(screen.getByRole("link", { name: /TikTok/ }));
    expect(trackEvent).toHaveBeenCalledWith("social_follow", "tiktok · footer");
    // Icon-only links keep the accessible name but show no text.
    expect(screen.queryByText("@elit.eintel")).toBeNull();
  });
});
