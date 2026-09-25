/**
 * Structured console logger with timestamps.
 *
 * The agent must never log the device token; callers must pass already
 * redacted messages. See design.md "Agent (app/agent)".
 */

export interface Logger {
  info: (message: string) => void;
  error: (message: string) => void;
}

function formatLine(scope: string, level: string, message: string): string {
  return `${new Date().toISOString()} [${level}] [${scope}] ${message}`;
}

export function createLogger(scope: string): Logger {
  return {
    info(message: string): void {
      console.log(formatLine(scope, "INFO", message));
    },
    error(message: string): void {
      console.error(formatLine(scope, "ERROR", message));
    },
  };
}
