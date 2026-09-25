import { describe, expect, it } from "vitest";
import { statusChipClass, statusLabel } from "../lib/statusLabels";

describe("statusLabel", () => {
  it("maps every documented status to its Spanish label", () => {
    expect(statusLabel("PENDING_OPERATOR")).toBe("Esperando operador");
    expect(statusLabel("IN_PROGRESS")).toBe("En preparación");
    expect(statusLabel("COMPLETED")).toBe("Completada");
    expect(statusLabel("READY_FOR_PICKUP")).toBe("Lista para recoger");
    expect(statusLabel("DELIVERED")).toBe("Entregada");
    expect(statusLabel("FAILED")).toBe("Fallida");
    expect(statusLabel("CANCELLED")).toBe("Cancelada");
    expect(statusLabel("AWAITING_PAYMENT")).toBe("Esperando pago");
    expect(statusLabel("REFUNDED")).toBe("Reembolsada");
  });

  it("falls back to the raw value for an unknown status", () => {
    expect(statusLabel("SOME_UNKNOWN_STATUS")).toBe("SOME_UNKNOWN_STATUS");
  });
});

describe("statusChipClass", () => {
  it("uses a yellow fill for PENDING_OPERATOR", () => {
    expect(statusChipClass("PENDING_OPERATOR")).toBe("chip--fill-yellow");
  });

  it("uses a cyan outline for IN_PROGRESS", () => {
    expect(statusChipClass("IN_PROGRESS")).toBe("chip--outline-cyan");
  });

  it("uses a magenta fill for FAILED and CANCELLED", () => {
    expect(statusChipClass("FAILED")).toBe("chip--fill-magenta");
    expect(statusChipClass("CANCELLED")).toBe("chip--fill-magenta");
  });

  it("uses a cyan fill for the completed-family statuses", () => {
    expect(statusChipClass("COMPLETED")).toBe("chip--fill-cyan");
    expect(statusChipClass("READY_FOR_PICKUP")).toBe("chip--fill-cyan");
    expect(statusChipClass("DELIVERED")).toBe("chip--fill-cyan");
  });
});
