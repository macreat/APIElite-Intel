import path from "node:path";

export type AgentMode = "dry-run" | "desktop";

export interface BimovilSelectors {
  operator: string;
  phone: string;
  amount: string;
}

export interface AgentConfig {
  serverUrl: string;
  deviceToken: string;
  mode: AgentMode;
  bimovilUrl: string;
  bimovilSelectors: BimovilSelectors;
  dataDir: string;
  agentVersion: string;
  /** Run the Bemovil browser without a window (selector smoke tests). The operator's PC keeps it visible. */
  browserHeadless: boolean;
  /** Optional Chromium binary; defaults to the one Playwright installs. */
  browserExecutablePath?: string;
}

const DEFAULT_SERVER_URL = "ws://localhost:3300/agent/ws";
const DEFAULT_BIMOVIL_URL = "http://localhost:3300/sandbox/bimovil";
const DEFAULT_BIMOVIL_SELECTORS: BimovilSelectors = {
  operator: "#operator",
  phone: "#phone",
  amount: "#amount",
};
const AGENT_VERSION = "0.1.0";

function parseMode(raw: string | undefined): AgentMode {
  return raw === "desktop" ? "desktop" : "dry-run";
}

function parseSelectors(raw: string | undefined): BimovilSelectors {
  if (!raw) {
    return DEFAULT_BIMOVIL_SELECTORS;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("BIMOVIL_SELECTORS must be valid JSON");
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("BIMOVIL_SELECTORS must be a JSON object");
  }
  return { ...DEFAULT_BIMOVIL_SELECTORS, ...(parsed as Partial<BimovilSelectors>) };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AgentConfig {
  return {
    serverUrl: env.ELITE_SERVER_URL || DEFAULT_SERVER_URL,
    deviceToken: env.ELITE_DEVICE_TOKEN || "",
    mode: parseMode(env.AGENT_MODE),
    bimovilUrl: env.BIMOVIL_URL || DEFAULT_BIMOVIL_URL,
    bimovilSelectors: parseSelectors(env.BIMOVIL_SELECTORS),
    dataDir: env.DATA_DIR || path.resolve(process.cwd(), "data"),
    agentVersion: AGENT_VERSION,
    browserHeadless: env.AGENT_BROWSER_HEADLESS === "true",
    browserExecutablePath: env.AGENT_BROWSER_PATH || undefined,
  };
}
