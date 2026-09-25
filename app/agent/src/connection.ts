import WebSocket from "ws";
import {
  ServerMessageSchema,
  type ErrorMessage,
  type OrderDispatchMessage,
  type OrderResultAcceptedMessage,
  type WelcomeMessage,
} from "./protocol.js";
import type { Logger } from "./logger.js";

export const MIN_BACKOFF_MS = 1000;
export const MAX_BACKOFF_MS = 30000;
export const DEFAULT_HEARTBEAT_INTERVAL_S = 15;

/** Doubles the backoff, capped at maxMs. Pure function, easy to unit test. */
export function nextBackoffMs(currentMs: number, maxMs: number = MAX_BACKOFF_MS): number {
  return Math.min(currentMs * 2, maxMs);
}

/** Full jitter: a uniformly random delay in [0, baseMs). */
export function fullJitterDelay(baseMs: number, random: () => number = Math.random): number {
  return Math.floor(random() * baseMs);
}

export interface ConnectionEvents {
  onWelcome?: (message: WelcomeMessage) => void;
  onDispatch?: (message: OrderDispatchMessage) => void;
  onResultAccepted?: (message: OrderResultAcceptedMessage) => void;
  onServerError?: (message: ErrorMessage) => void;
}

export interface ConnectionOptions {
  serverUrl: string;
  token: string;
  agentVersion: string;
  events: ConnectionEvents;
  log: Logger;
  wsFactory?: (url: string) => WebSocket;
  minBackoffMs?: number;
  maxBackoffMs?: number;
  random?: () => number;
}

/**
 * Outbound-only WebSocket client. Never listens on a port.
 * Sends hello on open, waits for welcome, heartbeats every
 * heartbeat_interval_s, and reconnects with exponential backoff (1 s to 30 s,
 * full jitter), resetting the backoff on every welcome.
 */
export class Connection {
  private ws: WebSocket | null = null;
  private backoffMs: number;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private stopped = false;
  private heartbeatIntervalS = DEFAULT_HEARTBEAT_INTERVAL_S;
  private readonly minBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly random: () => number;

  constructor(private readonly opts: ConnectionOptions) {
    this.minBackoffMs = opts.minBackoffMs ?? MIN_BACKOFF_MS;
    this.maxBackoffMs = opts.maxBackoffMs ?? MAX_BACKOFF_MS;
    this.random = opts.random ?? Math.random;
    this.backoffMs = this.minBackoffMs;
  }

  start(): void {
    this.stopped = false;
    this.connect();
  }

  stop(): void {
    this.stopped = true;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
  }

  /** Sends a message if the socket is open. Returns whether it was sent. */
  send(message: unknown): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
      return true;
    }
    return false;
  }

  private connect(): void {
    const factory = this.opts.wsFactory ?? ((url: string) => new WebSocket(url));
    const ws = factory(this.opts.serverUrl);
    this.ws = ws;

    ws.on("open", () => {
      this.opts.log.info("Connected, sending hello");
      this.send({ type: "hello", token: this.opts.token, agent_version: this.opts.agentVersion });
    });

    ws.on("message", (data: WebSocket.RawData) => {
      this.handleMessage(data.toString());
    });

    ws.on("close", () => {
      this.opts.log.info("Connection closed");
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
      this.scheduleReconnect();
    });

    ws.on("error", (err: Error) => {
      this.opts.log.error(`Connection error: ${err.message}`);
    });
  }

  private handleMessage(raw: string): void {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      this.opts.log.error("Received malformed JSON from server");
      return;
    }

    const result = ServerMessageSchema.safeParse(parsedJson);
    if (!result.success) {
      this.opts.log.error(`Received a message that failed validation: ${result.error.message}`);
      return;
    }

    const message = result.data;
    switch (message.type) {
      case "welcome":
        this.handleWelcome(message);
        break;
      case "order.dispatch":
        this.opts.events.onDispatch?.(message);
        break;
      case "order.result.accepted":
        this.opts.events.onResultAccepted?.(message);
        break;
      case "error":
        this.opts.log.error(`Server error ${message.code}: ${message.message}`);
        this.opts.events.onServerError?.(message);
        break;
    }
  }

  private handleWelcome(message: WelcomeMessage): void {
    this.opts.log.info(`Welcome received, device_id=${message.device_id}`);
    this.heartbeatIntervalS = message.heartbeat_interval_s || DEFAULT_HEARTBEAT_INTERVAL_S;
    this.backoffMs = this.minBackoffMs;
    this.startHeartbeat();
    this.opts.events.onWelcome?.(message);
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }
    this.heartbeatTimer = setInterval(() => {
      this.send({ type: "heartbeat", at: new Date().toISOString() });
    }, this.heartbeatIntervalS * 1000);
  }

  private scheduleReconnect(): void {
    if (this.stopped) {
      return;
    }
    const delay = fullJitterDelay(this.backoffMs, this.random);
    this.opts.log.info(`Reconnecting in ${delay}ms`);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delay);
    this.backoffMs = nextBackoffMs(this.backoffMs, this.maxBackoffMs);
  }
}
