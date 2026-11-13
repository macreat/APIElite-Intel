import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { CONSENT_KEY, functionalAllowed, openCookiePreferences, readConsent, saveConsent } from "../lib/consent";
import { ConsentDialog } from "../components/consent/ConsentDialog";
import { AmountPrivacyProvider, AmountPrivacyToggle } from "../state/AmountPrivacy";
import { TourProvider, useTour } from "../state/TourContext";
import { markIntroDone, markIntroPlaying } from "../lib/introSignal";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem("elite:intro:seen", "1");
});

afterEach(() => {
  markIntroDone();
});

describe("consent storage", () => {
  it("reads null until a choice is saved, then reflects it", () => {
    expect(readConsent()).toBeNull();
    expect(functionalAllowed()).toBe(false);
    saveConsent({ functional: true });
    expect(readConsent()).toEqual({ functional: true });
    expect(functionalAllowed()).toBe(true);
    expect(JSON.parse(localStorage.getItem(CONSENT_KEY)!).version).toBe(1);
  });

  it("ignores a stored value from another version or garbage", () => {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: 99, functional: true }));
    expect(readConsent()).toBeNull();
    localStorage.setItem(CONSENT_KEY, "{not json");
    expect(readConsent()).toBeNull();
  });

  it("removes functional keys when the visitor opts out", () => {
    localStorage.setItem("elite:tour:seen", "true");
    localStorage.setItem("elite:amounts:hidden", "true");
    localStorage.setItem("elite:cart", "{}");
    saveConsent({ functional: false });
    expect(localStorage.getItem("elite:tour:seen")).toBeNull();
    expect(localStorage.getItem("elite:amounts:hidden")).toBeNull();
    expect(localStorage.getItem("elite:cart")).toBe("{}");
  });

  it("never throws when storage is blocked", () => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error("blocked");
    };
    try {
      expect(readConsent()).toBeNull();
      expect(functionalAllowed()).toBe(false);
    } finally {
      Storage.prototype.getItem = original;
    }
  });
});

describe("functional writes are gated", () => {
  it("does not persist the amounts preference without consent, but still toggles in memory", async () => {
    saveConsent({ functional: false });
    render(
      <AmountPrivacyProvider>
        <AmountPrivacyToggle />
      </AmountPrivacyProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Ocultar montos" }));
    expect(screen.getByRole("button", { name: "Mostrar montos" })).toBeTruthy();
    expect(localStorage.getItem("elite:amounts:hidden")).toBeNull();
  });

  function TourProbe() {
    const tour = useTour();
    return (
      <>
        <span data-testid="open">{String(tour.open)}</span>
        <button onClick={tour.start}>start</button>
        <button onClick={tour.skip}>skip</button>
      </>
    );
  }

  it("keeps the tour closed until the visitor chooses, and persists only with consent", async () => {
    render(
      <TourProvider>
        <TourProbe />
      </TourProvider>,
    );
    await userEvent.click(screen.getByText("start"));
    expect(screen.getByTestId("open").textContent).toBe("false");
    act(() => saveConsent({ functional: false }));
    expect(screen.getByTestId("open").textContent).toBe("true");
    await userEvent.click(screen.getByText("skip"));
    expect(screen.getByTestId("open").textContent).toBe("false");
    expect(localStorage.getItem("elite:tour:seen")).toBeNull();
  });

  it("persists the tour when functional is allowed", async () => {
    saveConsent({ functional: true });
    render(
      <TourProvider>
        <TourProbe />
      </TourProvider>,
    );
    await userEvent.click(screen.getByText("start"));
    await userEvent.click(screen.getByText("skip"));
    expect(localStorage.getItem("elite:tour:seen")).toBe("true");
  });
});

describe("ConsentDialog", () => {
  function renderDialog() {
    return render(
      <MemoryRouter initialEntries={["/tienda"]}>
        <ConsentDialog />
      </MemoryRouter>,
    );
  }

  it("opens on a first visit with the contract markup and saves a choice", async () => {
    renderDialog();
    const dialog = screen.getByRole("dialog", { name: "Tu privacidad" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByRole("link", { name: "Macreat" }).getAttribute("href")).toBe("https://github.com/Macreat");
    await userEvent.click(screen.getByRole("button", { name: "Solo necesarias" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(readConsent()).toEqual({ functional: false });
  });

  it("does not open when a choice exists, and reopens on request with two switches", async () => {
    saveConsent({ functional: true });
    renderDialog();
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => openCookiePreferences());
    await userEvent.click(screen.getByRole("button", { name: "Preferencias" }));
    expect(screen.getAllByRole("switch")).toHaveLength(2);
  });

  it("does not close a first-time choice with Escape", async () => {
    renderDialog();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("waits for a playing intro before opening", async () => {
    markIntroPlaying();
    renderDialog();
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => markIntroDone());
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });
});
