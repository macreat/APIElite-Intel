import type { StaffOrder } from "../../api/types";
import { Money } from "./Money";

type Row = [label: string, value: React.ReactNode];

interface PrintFile {
  filename?: string;
  copies?: number;
  page_range?: string | null;
  color?: boolean;
  size?: string;
  duplex?: boolean;
}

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
        {files.map((file, index) => (
          <DetailList
            key={index}
            rows={[
              ["Archivo", file.filename ?? `Archivo ${index + 1}`],
              ["Copias", String(file.copies ?? 1)],
              ["Páginas", file.page_range || "Todas"],
              ["Tinta", file.color ? "Color" : "Blanco y negro"],
              ["Tamaño", file.size === "oficio" ? "Oficio" : "Carta"],
              ["Caras", file.duplex ? "Doble cara" : "Una cara"],
            ]}
          />
        ))}
      </div>
    );
  }

  const items = (payload.items as CatalogItem[] | undefined) ?? [];
  return (
    <div className="stack">
      {payload.pickup_code != null && <DetailList rows={[["Código de retiro", String(payload.pickup_code)]]} />}
      <DetailList rows={items.map((item): Row => [item.name ?? item.sku ?? "Producto", `x ${item.quantity ?? 1}`])} />
    </div>
  );
}

function DetailList({ rows }: { rows: Row[] }) {
  return (
    <dl className="detail-list ticket">
      {rows.map(([label, value]) => (
        <div key={label} className="row-between">
          <dt className="muted">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
