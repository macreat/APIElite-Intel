import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AmountPrivacyProvider, AmountPrivacyToggle } from "../state/AmountPrivacy";
import { Money } from "../components/ui/Money";
import { saveConsent } from "../lib/consent";

function Harness() {
  return (
    <AmountPrivacyProvider>
      <AmountPrivacyToggle />
      <Money amountCop={15000} />
    </AmountPrivacyProvider>
  );
}

describe("amount privacy (spec: Staff SHALL be able to hide amounts on screen)", () => {
  beforeEach(() => {
    localStorage.clear();
    saveConsent({ functional: true });
  });

  it("hides every amount and remembers the choice across reloads", async () => {
    const { unmount } = render(<Harness />);
    expect(screen.getByText("$15.000")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Ocultar montos" }));
    expect(screen.queryByText("$15.000")).toBeNull();
    expect(screen.getByLabelText("Monto oculto").textContent).toBe("••••••");
    unmount();
    render(<Harness />);
    expect(screen.getByLabelText("Monto oculto")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mostrar montos" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("shows amounts outside staff pages, where there is no provider", () => {
    render(<Money amountCop={2500} />);
    expect(screen.getByText("$2.500")).toBeTruthy();
  });
});
