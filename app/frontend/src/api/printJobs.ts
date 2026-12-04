import { apiGet, apiPost, apiPostIdempotent } from "./client";
import type {
  CreateOrderResponse,
  CreatePrintJobPayload,
  PrintPaper,
  PrintRate,
  PrintType,
  QuoteResponse,
  UploadResult,
  UploadTicket,
} from "./types";

export function requestUploadTicket(file: File): Promise<UploadTicket> {
  return apiPost<UploadTicket>("/print-jobs/uploads", {
    filename: file.name,
    content_type: file.type || "application/octet-stream",
    size_bytes: file.size,
  });
}

export const UPLOAD_MESSAGES = {
  unreadable:
    "Tu celular no nos dejó leer este archivo. Si está en Drive, WhatsApp o la nube, descárgalo primero al teléfono y vuelve a elegirlo.",
  network: "Se cortó la conexión mientras subíamos el archivo. Revisa tu internet y toca Reintentar.",
  tooLarge: "El archivo pesa más de 25 MB. Comprímelo o envíalo por WhatsApp.",
  failed: "No pudimos subir el archivo. Toca Reintentar o envíalo por WhatsApp.",
} as const;

const RETRY_DELAY_MS = 1200;

/**
 * The signed link as a path on this same site. The server signs it with its public address,
 * which may differ from the one the customer typed (élité.com, its punycode, the LAN address);
 * a path always goes to the server that served the page.
 */
export function sameOriginPath(uploadUrl: string): string {
  try {
    const url = new URL(uploadUrl, window.location.origin);
    return `${url.pathname}${url.search}`;
  } catch {
    return uploadUrl;
  }
}

async function readBody(response: Response): Promise<{ error?: { message?: string } } | null> {
  const text = await response.text().catch(() => "");
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null; // a proxy's HTML error page
  }
}

/**
 * Uploads the raw bytes to the signed link. The file is read into memory first: phones hand over
 * files from Drive or WhatsApp lazily, and a read failure must not look like a network failure.
 * A dropped connection or a server restart gets one more try before telling the customer.
 */
export async function uploadFileBytes(uploadUrl: string, file: File): Promise<UploadResult> {
  let bytes: ArrayBuffer;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    throw new Error(UPLOAD_MESSAGES.unreadable);
  }
  const url = sameOriginPath(uploadUrl);
  for (let attempt = 1; ; attempt += 1) {
    const last = attempt >= 2;
    let response: Response;
    try {
      response = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: bytes,
      });
    } catch {
      if (!last) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        continue;
      }
      throw new Error(UPLOAD_MESSAGES.network);
    }
    const data = await readBody(response);
    if (response.ok && data) return data as UploadResult;
    if (response.status >= 500 && !last) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      continue;
    }
    if (response.status === 413) throw new Error(data?.error?.message ?? UPLOAD_MESSAGES.tooLarge);
    throw new Error(data?.error?.message ?? UPLOAD_MESSAGES.failed);
  }
}

export function quotePrintJob(payload: CreatePrintJobPayload): Promise<QuoteResponse> {
  return apiPost<QuoteResponse>("/print-jobs/quote", payload);
}

export function createPrintJob(payload: CreatePrintJobPayload, formId = "print-job"): Promise<CreateOrderResponse> {
  return apiPostIdempotent<CreateOrderResponse>("/print-jobs", payload, formId);
}

export function listPrintRates(): Promise<PrintRate[]> {
  return apiGet<PrintRate[]>("/print-rates");
}

export interface WhatsAppIntent {
  reference: string;
  message: string;
  whatsapp: string | null;
}

/** Registers that the file goes over WhatsApp and returns the pre-typed message with its reference. */
export function createWhatsAppIntent(body: { print_type: PrintType; color: boolean; paper: PrintPaper; customer_name?: string }): Promise<WhatsAppIntent> {
  return apiPost<WhatsAppIntent>("/print-jobs/whatsapp", body);
}
