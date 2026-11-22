import pino from "pino";
import { WhatsAppBot } from "./bot.js";
import { createBotServer } from "./server.js";

const log = pino({ level: process.env.LOG_LEVEL ?? "info" });
const token = process.env.BOT_TOKEN ?? "";
const port = Number(process.env.PORT ?? 9310);
const authDir = process.env.AUTH_DIR ?? "/data/auth";

const bot = new WhatsAppBot(authDir, log);
const server = createBotServer(bot, token);

await bot.start();
server.listen(port, () => log.info({ port }, "WhatsApp bot API listening"));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    log.info({ signal }, "shutting down");
    bot.stop();
    server.close(() => process.exit(0));
  });
}
