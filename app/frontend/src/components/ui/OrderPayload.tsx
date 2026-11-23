import { useState } from "react";
import { Download } from "lucide-react";
import type { StaffOrder } from "../../api/types";
import { downloadPrintFile } from "../../api/admin";
import { Money } from "./Money";

type Row = [label: string, value: React.ReactNode];

interface PrintFile {
  file_id?: string;
  filename?: string;
  copies?: number;
  page_range?: string | null;
  color?: boolean;
  size?: string;
  duplex?: boolean;
  print_type?: "laser" | "normal" | "photo";
  paper?: "bond" | "opalina";
}

const PRINT_TYPES: Record<string, string> = { laser: "Láser", normal: "Normal", photo: "Fotográfica" };
const SIZES: Record<string, string> = { carta: "Carta", oficio: "Oficio", "10x15": "10x15 cm" };

interface CatalogItem {
  name?: string;
  sku?: string;
  quantity?: number;
}

function formatPhone(phone: unknown): string {
  const digits = String(phone ?? "");
  return digits.length === 10 ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}` : digits;
}

/** What the operator must check, in the same words the agent uses on the shop PC. */
export function OrderPayload({ order }: { order: StaffOrder }) {
  const payload = order.payload ?? {};

  if (order.service === "topup") {
    const rows: Row[] = [
      ["Operador", String(payload.operator_name ?? payload.operator ?? "")],
      ["Número", formatPhone(payload.phone)],
      ["Plan", String(payload.plan_name ?? "")],
      ["Valor", <Money key="v" amountCop={Number(payload.amount_cop ?? order.amount_cop)} />],
    ];
    return <DetailList rows={rows} />;
  }

  if (order.service === "print") {
    const files = (payload.files as PrintFile[] | undefined) ?? [];
    return (
      <div className="stack">
        {payload.pickup_code != null && <DetailList rows={[["Código de retiro", String(payload.pickup_code)]]} />}
        <p className="muted small">Los archivos también llegan al WhatsApp de la tienda. Se borran a los 7 días.</p>
        {files.map((file, index) => (
          <div key={index} className="stack">
            {file.file_id && <DownloadButton uploadId={file.file_id} filename={file.filename ?? `archivo-${index + 1}`} />}
            <DetailList
              rows={[
                ["Archivo", file.filename ?? `Archivo ${index + 1}`],
                ["Tipo", PRINT_TYPES[file.print_type ?? "normal"]],
                ...(file.print_type === "laser" ? [["Papel", file.paper === "opalina" ? "Opalina" : "Bond"] as Row] : []),
                ["Copias", String(file.copies ?? 1)],
                ["Páginas", file.page_range || "Todas"],
                ["Tinta", file.color ? "Color" : "Blanco y negro"],
                ["Tamaño", SIZES[file.size ?? "carta"] ?? file.size ?? "Carta"],
                ["Caras", file.duplex ? "Doble cara" : "Una cara"],
              ]}
            />
          </div>
        ))}
      </div>
    );
  }

  if (order.service === "bemovil") {
    const amount = Number(payload.amount_cop ?? order.amount_cop);
    const rows: Row[] = [
      ["Servicio", String(payload.category_name ?? "")],
      ["Producto", String(payload.product_name ?? "")],
      ["Referencia", String(payload.reference ?? "Sin referencia")],
      ["Valor", amount > 0 ? <Money key="v" amountCop={amount} /> : "Por cotizar: envía el valor al cliente por WhatsApp"],
    ];
    if (payload.details) rows.push(["Detalle", String(payload.details)]);
    return <DetailList rows={rows} />;
  }

  const items = (payload.items as CatalogItem[] | undefined) ?? [];
  return (
    <div className="stack">
      {payload.pickup_code != null && <DetailList rows={[["Código de retiro", String(payload.pickup_code)]]} />}
      <DetailList rows={items.map((item): Row => [item.name ?? item.sku ?? "Producto", `x ${item.quantity ?? 1}`])} />
    </div>
  );
}

function DownloadButton({ uploadId, filename }: { uploadId: string; filename: string }) {
  const [state, setState] = useState<"idle" | "working" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  async function download() {
    setState("working");
    try {
      await downloadPrintFile(uploadId, filename);
      setState("idle");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos descargar el archivo.");
      setState("error");
    }
  }
  return (
    <div>
      <button type="button" className="btn btn-secondary btn-block" onClick={() => void download()} disabled={state === "working"}>
        <Download aria-hidden="true" />
        {state === "working" ? "Descargando" : `Descargar ${filename}`}
      </button>
      {state === "error" && error && <p className="field-error">{error}</p>}
    </div>
  );
}

function DetailList({ rows }: { rows: Row[] }) {
  return (
    <dl className="detail-list card">
      {rows.map(([label, value]) => (
        <div key={label} className="row-between">
          <dt className="muted">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
