/**
 * Page range text like "1-3,5" for print jobs. Validates against a document's
 * total page count and expands to the printed page count for pricing.
 */

export interface PageRangeResult {
  valid: boolean;
  error?: string;
  printedPages?: number;
}

const RANGE_TOKEN = /^(\d+)(-(\d+))?$/;

export function validatePageRange(rangeText: string, totalPages: number): PageRangeResult {
  const trimmed = rangeText.trim();
  if (trimmed === "") {
    return { valid: true, printedPages: totalPages };
  }

  const tokens = trimmed.split(",").map((token) => token.trim());
  const pages = new Set<number>();

  for (const token of tokens) {
    const match = RANGE_TOKEN.exec(token);
    if (!match) {
      return { valid: false, error: `"${token}" no es un rango válido. Usa el formato 1-3,5.` };
    }
    const start = Number(match[1]);
    const end = match[3] ? Number(match[3]) : start;

    if (start < 1 || end < 1) {
      return { valid: false, error: "Las páginas empiezan en 1." };
    }
    if (end < start) {
      return { valid: false, error: `El rango "${token}" está invertido.` };
    }
    if (end > totalPages) {
      return {
        valid: false,
        error: `El documento tiene ${totalPages} páginas; "${token}" se sale del rango.`,
      };
    }
    for (let page = start; page <= end; page += 1) pages.add(page);
  }

  return { valid: true, printedPages: pages.size };
}
