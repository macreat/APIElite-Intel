import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { sameOriginPath, UPLOAD_MESSAGES, uploadFileBytes } from "../api/printJobs";
import { DepositNote } from "../components/ui/TransferInstructions";

const OK = { upload_id: "u1", kind: "pdf", pages: 3 };

function pdf(): File {
  return new File(["%PDF-1.4 tarea"], "tarea.pdf", { type: "application/pdf" });
}

function reply(status: number, body: string): Response {
  return new Response(body, { status });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("sameOriginPath", () => {
  it("keeps only the path and the signature of the signed link", () => {
    expect(sameOriginPath("https://xn--lit-9lad.com/api/v1/print-jobs/uploads/U1?exp=1&sig=a")).toBe(
      "/api/v1/print-jobs/uploads/U1?exp=1&sig=a",
    );
  });
});

describe("uploadFileBytes", () => {
  it("uploads to this same site", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(200, JSON.stringify(OK)));
    await expect(uploadFileBytes("https://other.example/api/v1/print-jobs/uploads/U1?exp=1&sig=a", pdf())).resolves.toEqual(OK);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/print-jobs/uploads/U1?exp=1&sig=a");
  });

  it("tries again once when the connection drops", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("Load failed"))
      .mockResolvedValueOnce(reply(200, JSON.stringify(OK)));
    await expect(uploadFileBytes("/u?exp=1&sig=a", pdf())).resolves.toEqual(OK);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("explains a lost connection in Spanish instead of the browser's words", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Load failed"));
    await expect(uploadFileBytes("/u?exp=1&sig=a", pdf())).rejects.toThrow(UPLOAD_MESSAGES.network);
  });

  it("never shows a JSON parse error for a plain-text server error", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(500, "Internal Server Error"));
    await expect(uploadFileBytes("/u?exp=1&sig=a", pdf())).rejects.toThrow(UPLOAD_MESSAGES.failed);
  });

  it("shows the server's own message for a refused file", async () => {
    const message = "Ese archivo no es un PDF, Word (.docx), JPG o PNG válido.";
    vi.spyOn(globalThis, "fetch").mockResolvedValue(reply(415, JSON.stringify({ error: { code: "unsupported_media_type", message } })));
    await expect(uploadFileBytes("/u?exp=1&sig=a", pdf())).rejects.toThrow(message);
  });

  it("tells a phone that could not read the file apart from a network problem", async () => {
    const unreadable = pdf();
    Object.defineProperty(unreadable, "arrayBuffer", { value: () => Promise.reject(new DOMException("x", "NotReadableError")) });
    await expect(uploadFileBytes("/u?exp=1&sig=a", unreadable)).rejects.toThrow(UPLOAD_MESSAGES.unreadable);
  });
});

describe("DepositNote", () => {
  it("says the customer agrees to pay half of the full value, which stays whole", () => {
    render(<DepositNote totalCop={50_000} dueCop={25_000} percent={50} />);
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("Aceptas pagar el 50 % del valor total");
    expect(note).toHaveTextContent("$25.000 ahora");
    expect(note).toHaveTextContent("sigue siendo por $50.000 completos");
  });
});
