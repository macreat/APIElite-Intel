import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";

/** What the HTTP layer needs from the WhatsApp session; the tests provide a fake. */
/** A file to send as a WhatsApp document; the bot downloads it from `url`. */
export interface DocumentRef {
  url: string;
  filename: string;
}

export interface BotPort {
  status(): Promise<BotStatus>;
  send(to: string, text: string, document?: DocumentRef): Promise<{ id: string }>;
  pairingCode(phone: string): Promise<string>;
  logout(): Promise<void>;
}

export type BotState = "starting" | "qr" | "connected" | "reconnecting" | "logged_out";

export interface BotStatus {
  state: BotState;
  /** PNG data URL of the QR to scan while `state` is "qr". */
  qr: string | null;
  me: { id: string; name: string | null } | null;
  since: string;
}

export class NotOnWhatsAppError extends Error {}
export class NotConnectedError extends Error {}

const MAX_BODY_BYTES = 16 * 1024;
const DIGITS = /^\d{10,15}$/;

function json(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) });
  res.end(payload);
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new SyntaxError("body too large");
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  const parsed: unknown = text ? JSON.parse(text) : {};
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new SyntaxError("not an object");
  return parsed as Record<string, unknown>;
}

function authorized(req: IncomingMessage, token: string): boolean {
  const header = req.headers.authorization ?? "";
  const given = Buffer.from(header.startsWith("Bearer ") ? header.slice(7) : "");
  const expected = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Internal API, reachable only on the compose network (never published):
 *   GET  /health          liveness, no auth
 *   GET  /status          link state and the QR to scan
 *   POST /send            {to: digits with country code, text, document?: {url, filename}}
 *   POST /pair            {phone} -> 8-character pairing code (alternative to the QR)
 *   POST /logout          unlink the device and start a fresh QR
 */
export function createBotServer(bot: BotPort, token: string): Server {
  if (token.length < 16) throw new Error("BOT_TOKEN must have at least 16 characters");

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://bot");
    try {
      if (req.method === "GET" && url.pathname === "/health") {
        return json(res, 200, { ok: true });
      }
      if (!authorized(req, token)) return json(res, 401, { error: "unauthorized" });

      if (req.method === "GET" && url.pathname === "/status") {
        return json(res, 200, await bot.status());
      }
      if (req.method === "POST" && url.pathname === "/send") {
        const body = await readJson(req);
        const to = String(body.to ?? "");
        const text = String(body.text ?? "").trim();
        if (!DIGITS.test(to) || !text || text.length > 4096) {
          return json(res, 422, { error: "to must be 10-15 digits and text 1-4096 characters" });
        }
        const doc = body.document as Record<string, unknown> | undefined;
        if (doc !== undefined) {
          const url = String(doc?.url ?? "");
          const filename = String(doc?.filename ?? "").slice(0, 200);
          if (!/^https?:\/\//.test(url) || !filename) {
            return json(res, 422, { error: "document needs an http(s) url and a filename" });
          }
          return json(res, 200, await bot.send(to, text, { url, filename }));
        }
        return json(res, 200, await bot.send(to, text));
      }
      if (req.method === "POST" && url.pathname === "/pair") {
        const body = await readJson(req);
        const phone = String(body.phone ?? "");
        if (!DIGITS.test(phone)) return json(res, 422, { error: "phone must be 10-15 digits" });
        return json(res, 200, { code: await bot.pairingCode(phone) });
      }
      if (req.method === "POST" && url.pathname === "/logout") {
        await bot.logout();
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: "not found" });
    } catch (err) {
      if (err instanceof SyntaxError) return json(res, 400, { error: "invalid JSON body" });
      if (err instanceof NotOnWhatsAppError) return json(res, 404, { error: err.message });
      if (err instanceof NotConnectedError) return json(res, 503, { error: err.message });
      return json(res, 500, { error: (err as Error).message });
    }
  });
}
