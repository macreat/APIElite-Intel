import { WebSocketServer, type WebSocket } from "ws";

export interface FakeServer {
  port: number;
  wss: WebSocketServer;
  sockets: WebSocket[];
  received: any[];
  waitForMessage: (predicate: (msg: any) => boolean, timeoutMs?: number) => Promise<any>;
  broadcast: (msg: unknown) => void;
  close: () => Promise<void>;
}

/**
 * Starts a real, in-process `ws` server on an ephemeral port for tests only.
 * Production code never listens on a port; this is test-side test double for
 * the commerce backend's /agent/ws endpoint.
 */
export function startFakeServer(): Promise<FakeServer> {
  return new Promise((resolve) => {
    const wss = new WebSocketServer({ port: 0 });
    const sockets: WebSocket[] = [];
    const received: any[] = [];
    const waiters: Array<{ predicate: (msg: any) => boolean; resolve: (msg: any) => void }> = [];

    wss.on("connection", (socket) => {
      sockets.push(socket);
      socket.on("message", (data) => {
        const msg = JSON.parse(data.toString());
        received.push(msg);
        for (let i = waiters.length - 1; i >= 0; i--) {
          if (waiters[i].predicate(msg)) {
            waiters[i].resolve(msg);
            waiters.splice(i, 1);
          }
        }
      });
    });

    wss.on("listening", () => {
      const address = wss.address();
      const port = typeof address === "object" && address ? address.port : 0;

      resolve({
        port,
        wss,
        sockets,
        received,
        waitForMessage(predicate, timeoutMs = 3000) {
          const already = received.find(predicate);
          if (already) {
            return Promise.resolve(already);
          }
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error("Timed out waiting for message")), timeoutMs);
            waiters.push({
              predicate,
              resolve: (msg) => {
                clearTimeout(timer);
                res(msg);
              },
            });
          });
        },
        broadcast(msg) {
          for (const socket of sockets) {
            socket.send(JSON.stringify(msg));
          }
        },
        close() {
          return new Promise((res) => {
            for (const socket of sockets) {
              socket.terminate();
            }
            wss.close(() => res());
          });
        },
      });
    });
  });
}
