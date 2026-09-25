import { apiGet, apiPost, apiPostIdempotent } from "./client";
import type {
  CreateOrderResponse,
  CreatePrintJobPayload,
  PrintRate,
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

/** The signed `upload_url` is absolute/pre-signed; upload the raw bytes directly. */
export async function uploadFileBytes(uploadUrl: string, file: File): Promise<UploadResult> {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  const data = await response.json();
  if (!response.ok) {
    const message = data?.error?.message ?? "No se pudo subir el archivo.";
    throw new Error(message);
  }
  return data as UploadResult;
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
