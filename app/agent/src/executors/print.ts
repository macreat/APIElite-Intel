import { createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import type { AgentConfig } from "../config.js";
import type { Logger } from "../logger.js";
import type { PrintFile, PrintPayload } from "../protocol.js";

/**
 * Print executor. Downloads every file through its signed URL into
 * DATA_DIR/prepared/<order_id>/, converts DOCX to PDF with soffice when it is
 * on PATH, and opens the print dialog (SumatraPDF on Windows, else the OS
 * default app). In dry-run mode the download and conversion still happen, but
 * opening a dialog is only logged.
 */
export async function runPrintExecutor(
  config: AgentConfig,
  orderId: string,
  payload: PrintPayload,
  log: Logger,
): Promise<string[]> {
  const targetDir = path.join(config.dataDir, "prepared", orderId);
  await fs.mkdir(targetDir, { recursive: true });

  const preparedPaths: string[] = [];
  for (const file of payload.files) {
    const finalPath = await prepareFile(targetDir, file, log);
    preparedPaths.push(finalPath);

    if (config.mode === "desktop") {
      await openPrintDialog(finalPath, log);
    } else {
      log.info(
        `[dry-run] would open the print dialog for ${finalPath} ` +
          `(copies=${file.copies ?? 1}, duplex=${file.duplex ?? false})`,
      );
    }
  }
  return preparedPaths;
}

async function prepareFile(targetDir: string, file: PrintFile, log: Logger): Promise<string> {
  const destPath = path.join(targetDir, file.filename);
  await downloadFile(file.download_url, destPath, log);

  if (destPath.toLowerCase().endsWith(".docx")) {
    const converted = await convertDocxToPdf(destPath, targetDir, log);
    if (converted) {
      return converted;
    }
  }
  return destPath;
}

async function downloadFile(url: string, destPath: string, log: Logger): Promise<void> {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download ${url}: HTTP ${response.status}`);
  }
  const tmpPath = `${destPath}.download-${process.pid}`;
  await pipeline(Readable.fromWeb(response.body as import("node:stream/web").ReadableStream), createWriteStream(tmpPath));
  await fs.rename(tmpPath, destPath);
  log.info(`Downloaded ${url} to ${destPath}`);
}

async function commandExists(command: string): Promise<boolean> {
  return new Promise((resolve) => {
    const checker = process.platform === "win32" ? "where" : "which";
    const child = spawn(checker, [command]);
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

async function convertDocxToPdf(srcPath: string, targetDir: string, log: Logger): Promise<string | null> {
  const hasSoffice = await commandExists("soffice");
  if (!hasSoffice) {
    log.error(`soffice was not found on PATH; cannot convert ${srcPath} to PDF.`);
    return null;
  }
  await runCommand("soffice", ["--headless", "--convert-to", "pdf", "--outdir", targetDir, srcPath]);
  const pdfPath = srcPath.replace(/\.docx$/i, ".pdf");
  log.info(`Converted ${srcPath} to ${pdfPath}`);
  return pdfPath;
}

async function openPrintDialog(filePath: string, log: Logger): Promise<void> {
  if (process.platform === "win32") {
    const hasSumatra = await commandExists("SumatraPDF.exe");
    if (hasSumatra) {
      await runCommand("SumatraPDF.exe", ["-print-dialog", filePath]);
      log.info(`Opened the print dialog for ${filePath} with SumatraPDF.`);
      return;
    }
    await runCommand("cmd", ["/c", "start", "", filePath]);
    log.info(`Opened ${filePath} with the OS default app (start).`);
    return;
  }

  if (process.platform === "darwin") {
    await runCommand("open", [filePath]);
    log.info(`Opened ${filePath} with the OS default app (open).`);
    return;
  }

  await runCommand("xdg-open", [filePath]);
  log.info(`Opened ${filePath} with the OS default app (xdg-open).`);
}

function runCommand(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "ignore" });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} exited with code ${code}`));
      }
    });
  });
}
