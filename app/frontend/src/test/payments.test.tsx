import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PaymentPicker } from "../components/ui/PaymentPicker";
import { defaultPayment } from "../lib/payments";
import type { PaymentMethods } from "../api/types";

const WITH_TRANSFER: PaymentMethods = {
  store: true,
  cod: true,
  online: false,
  transfer: { account: "3012667435", bank: "Nequi", holder: null, expires_in_hours: 24 },
};
const WITHOUT_TRANSFER: PaymentMethods = { ...WITH_TRANSFER, transfer: null };

describe("defaultPayment", () => {
  it("prefers the first allowed method the store offers", () => {
    expect(defaultPayment(WITH_TRANSFER, ["transfer", "cod", "store"])).toBe("transfer");
    expect(defaultPayment(WITHOUT_TRANSFER, ["transfer", "cod", "store"])).toBe("cod");
  });

  it("never preselects a prepaid method for a quoted service", () => {
    expect(defaultPayment(WITH_TRANSFER, ["transfer", "store"], true)).toBe("store");
  });
});

describe("PaymentPicker", () => {
  it("shows only what the store offers, with the transfer account", async () => {
    const onChange = vi.fn();
    render(<PaymentPicker value="transfer" onChange={onChange} methods={WITH_TRANSFER} allowed={["transfer", "cod", "online"]} />);
    expect(screen.getByRole("radio", { name: /Transferencia/ })).toBeChecked();
    expect(screen.getByText(/Nequi 3012667435/)).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /En línea/ })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: /Contraentrega/ }));
    expect(onChange).toHaveBeenCalledWith("cod");
  });

  it("hides transfer while the account is not configured", () => {
    render(<PaymentPicker value="cod" onChange={() => undefined} methods={WITHOUT_TRANSFER} allowed={["transfer", "cod"]} />);
    expect(screen.queryByRole("radio", { name: /Transferencia/ })).toBeNull();
  });
});
