import { rm } from "node:fs/promises";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from "@whiskeysockets/baileys";
import type { Logger } from "pino";
import QRCode from "qrcode";
import {
  NotConnectedError,
  NotOnWhatsAppError,
  type BotPort,
  type BotState,
  type BotStatus,
  type DocumentRef,
} from "./server.js";

/** Minimum gap between two outgoing messages: steady, human-like pacing protects the number. */
const SEND_GAP_MS = 1200;
/** Print files are up to 25 MB; anything bigger is refused before it reaches WhatsApp. */
const MAX_DOCUMENT_BYTES = 30 * 1024 * 1024;

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

async function download(doc: DocumentRef): Promise<{ data: Buffer; mimetype: string }> {
  const response = await fetch(doc.url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`could not download ${doc.filename}: HTTP ${response.status}`);
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_DOCUMENT_BYTES) throw new Error(`${doc.filename} is larger than 30 MB`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > MAX_DOCUMENT_BYTES) throw new Error(`${doc.filename} is larger than 30 MB`);
  const extension = doc.filename.split(".").pop()?.toLowerCase() ?? "";
  return { data, mimetype: MIME_BY_EXTENSION[extension] ?? "application/octet-stream" };
}

interface BoomLike {
  output?: { statusCode?: number };
}

/**
 * One WhatsApp linked device (like WhatsApp Web) for the store's number.
 * Credentials live in `authDir` on a volume, so the link survives restarts;
 * after a logout the folder is wiped and a new QR is offered.
 */
export class WhatsAppBot implements BotPort {
  private sock: WASocket | null = null;
  private state: BotState = "starting";
  private qr: string | null = null;
  private since = new Date();
  private queue: Promise<unknown> = Promise.resolve();
  private stopped = false;
  private retry = 0;

  constructor(
    private readonly authDir: string,
    private readonly log: Logger,
  ) {}

  async start(): Promise<void> {
    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
    const sock = makeWASocket({
      auth: state,
      version,
      logger: this.log.child({ module: "baileys" }, { level: "warn" }) as never,
      browser: Browsers.ubuntu("Elite Intel"),
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });
    this.sock = sock;

    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        this.qr = await QRCode.toDataURL(qr, { margin: 1, width: 320 });
        this.setState("qr");
        this.log.info("waiting for the QR to be scanned from the store's WhatsApp");
      }
      if (connection === "open") {
        this.qr = null;
        this.retry = 0;
        this.setState("connected");
        this.log.info({ me: sock.user?.id }, "WhatsApp linked");
      }
      if (connection === "close") {
        const code = (lastDisconnect?.error as BoomLike | undefined)?.output?.statusCode;
        if (code === DisconnectReason.loggedOut) {
          this.log.warn("device unlinked from the phone; starting over with a new QR");
          await this.reset();
        } else if (!this.stopped) {
          this.setState("reconnecting");
          const delay = Math.min(30_000, 1000 * 2 ** this.retry++);
          this.log.warn({ code, delay }, "connection closed, reconnecting");
          setTimeout(() => void this.start(), delay);
        }
      }
    });
  }

  private setState(state: BotState): void {
    if (state !== this.state) this.since = new Date();
    this.state = state;
  }

  private async reset(): Promise<void> {
    this.sock = null;
    this.qr = null;
    this.setState("logged_out");
    await rm(this.authDir, { recursive: true, force: true });
    if (!this.stopped) setTimeout(() => void this.start(), 1000);
  }

  async status(): Promise<BotStatus> {
    const user = this.sock?.user;
    return {
      state: this.state,
      qr: this.state === "qr" ? this.qr : null,
      me: this.state === "connected" && user ? { id: user.id.split(":")[0].split("@")[0], name: user.name ?? null } : null,
      since: this.since.toISOString(),
    };
  }

  send(to: string, text: string, document?: DocumentRef): Promise<{ id: string }> {
    // Serialize sends with a gap; each caller still gets its own result or error.
    const job = this.queue.then(async () => {
      const result = await this.sendNow(to, text, document);
      await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS));
      return result;
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  private async sendNow(to: string, text: string, document?: DocumentRef): Promise<{ id: string }> {
    const sock = this.sock;
    if (!sock || this.state !== "connected") throw new NotConnectedError(`WhatsApp is ${this.state}`);
    const own = sock.user?.id.split(":")[0].split("@")[0];
    let jid = `${to}@s.whatsapp.net`;
    if (to !== own) {
      const [found] = (await sock.onWhatsApp(to)) ?? [];
      if (!found?.exists) throw new NotOnWhatsAppError(`${to} has no WhatsApp`);
      jid = found.jid;
    }
    if (document) {
      const { data, mimetype } = await download(document);
      const sent = await sock.sendMessage(jid, { document: data, fileName: document.filename, mimetype, caption: text });
      return { id: sent?.key.id ?? "" };
    }
    const sent = await sock.sendMessage(jid, { text });
    return { id: sent?.key.id ?? "" };
  }

  async pairingCode(phone: string): Promise<string> {
    if (!this.sock || this.state === "connected") throw new NotConnectedError("already linked or not started");
    return this.sock.requestPairingCode(phone);
  }

  async logout(): Promise<void> {
    if (this.sock && this.state === "connected") {
      await this.sock.logout().catch(() => undefined);
    }
    await this.reset();
  }

  stop(): void {
    this.stopped = true;
    this.sock?.end(undefined);
  }
}
