import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createBotServer, NotConnectedError, NotOnWhatsAppError, type BotPort } from "../src/server.js";

const TOKEN = "test-token-0123456789";

function fakeBot(overrides: Partial<BotPort> = {}): BotPort & { sent: Array<[string, string, unknown?]> } {
  const sent: Array<[string, string, unknown?]> = [];
  return {
    sent,
    status: async () => ({ state: "connected", qr: null, me: { id: "573012667435", name: "Elite" }, since: "now" }),
    send: async (to, text, document) => {
      sent.push(document ? [to, text, document] : [to, text]);
      return { id: `m${sent.length}` };
    },
    pairingCode: async () => "ABCD1234",
    logout: async () => undefined,
    ...overrides,
  };
}

let close: (() => void) | null = null;

async function start(bot: BotPort): Promise<string> {
  const server = createBotServer(bot, TOKEN);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  close = () => server.close();
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const auth = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" };

afterEach(() => close?.());

describe("bot API", () => {
  it("refuses a short token", () => {
    expect(() => createBotServer(fakeBot(), "short")).toThrow(/BOT_TOKEN/);
  });

  it("serves health without auth and everything else with it", async () => {
    const base = await start(fakeBot());
    expect((await fetch(`${base}/health`)).status).toBe(200);
    expect((await fetch(`${base}/status`)).status).toBe(401);
    expect((await fetch(`${base}/status`, { headers: { Authorization: "Bearer wrong" } })).status).toBe(401);
    const status = await (await fetch(`${base}/status`, { headers: auth })).json();
    expect(status.state).toBe("connected");
  });

  it("sends a message to a full international number", async () => {
    const bot = fakeBot();
    const base = await start(bot);
    const res = await fetch(`${base}/send`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ to: "573245710972", text: "Hola" }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "m1" });
    expect(bot.sent).toEqual([["573245710972", "Hola"]]);
  });

  it("passes a document through, and validates it", async () => {
    const bot = fakeBot();
    const base = await start(bot);
    const doc = { url: "http://commerce:9302/api/v1/agent/files/x?exp=1&sig=s", filename: "tarea.pdf" };
    const ok = await fetch(`${base}/send`, { method: "POST", headers: auth, body: JSON.stringify({ to: "573001208303", text: "Pedido K7M4QX", document: doc }) });
    expect(ok.status).toBe(200);
    expect(bot.sent).toEqual([["573001208303", "Pedido K7M4QX", doc]]);
    const bad = await fetch(`${base}/send`, { method: "POST", headers: auth, body: JSON.stringify({ to: "573001208303", text: "x", document: { url: "file:///etc/passwd", filename: "x" } }) });
    expect(bad.status).toBe(422);
  });

  it("validates input", async () => {
    const base = await start(fakeBot());
    const bad = await fetch(`${base}/send`, { method: "POST", headers: auth, body: JSON.stringify({ to: "32457", text: "x" }) });
    expect(bad.status).toBe(422);
    const notJson = await fetch(`${base}/send`, { method: "POST", headers: auth, body: "{nope" });
    expect(notJson.status).toBe(400);
  });

  it("maps WhatsApp errors to statuses the outbox understands", async () => {
    const offline = await start(
      fakeBot({
        send: async () => {
          throw new NotConnectedError("WhatsApp is qr");
        },
      }),
    );
    const res = await fetch(`${offline}/send`, { method: "POST", headers: auth, body: JSON.stringify({ to: "573245710972", text: "x" }) });
    expect(res.status).toBe(503);
    close?.();

    const missing = await start(
      fakeBot({
        send: async () => {
          throw new NotOnWhatsAppError("no WhatsApp");
        },
      }),
    );
    const res2 = await fetch(`${missing}/send`, { method: "POST", headers: auth, body: JSON.stringify({ to: "573245710972", text: "x" }) });
    expect(res2.status).toBe(404);
  });

  it("returns a pairing code", async () => {
    const base = await start(fakeBot());
    const res = await fetch(`${base}/pair`, { method: "POST", headers: auth, body: JSON.stringify({ phone: "573012667435" }) });
    expect(await res.json()).toEqual({ code: "ABCD1234" });
  });
});
