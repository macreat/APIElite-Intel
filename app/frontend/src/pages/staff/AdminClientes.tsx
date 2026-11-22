import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { downloadOffersCsv, listCustomers } from "../../api/admin";
import type { CustomerRow } from "../../api/types";
import { formatCOP } from "../../lib/money";
import { formatPhoneInput } from "../../lib/phone";
import { HIDDEN_AMOUNT, useAmountPrivacy } from "../../state/AmountPrivacy";
import { AdminOnly } from "../../components/auth/RequireStaff";
import { PageHeader } from "../../components/ui/PageHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorNote } from "../../components/ui/Feedback";

function day(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("es-CO", { dateStyle: "medium" }) : "-";
}

function Clientes() {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<CustomerRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { hidden } = useAmountPrivacy();

  useEffect(() => {
    const timer = setTimeout(() => {
      listCustomers(query)
        .then(setRows)
        .catch((err) => setError(err instanceof Error ? err.message : "No pudimos cargar los clientes."));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  async function exportCsv() {
    try {
      await downloadOffersCsv();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos descargar el archivo.");
    }
  }

  return (
    <div>
      <PageHeader
        title="Clientes"
        subtitle="Cuentas creadas en la tienda en línea. Solo exportas los contactos que aceptaron recibir ofertas."
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => void exportCsv()}>
            <Download aria-hidden="true" /> Contactos para ofertas
          </button>
        }
      />
      <div className="form-row mt-4" style={{ maxWidth: 360 }}>
        <label htmlFor="customerSearch">Buscar</label>
        <input id="customerSearch" className="field" placeholder="Nombre, celular o correo" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {error && <ErrorNote message={error} />}
      {rows && rows.length === 0 && (
        <EmptyState title={query ? "Sin resultados" : "Todavía no hay clientes"} hint="Las cuentas que creen tus clientes aparecen aquí." />
      )}
      {rows && rows.length > 0 && (
        <div className="card table-card mt-4">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Celular</th>
                <th>Correo</th>
                <th>Ofertas</th>
                <th>Compras</th>
                <th>Total</th>
                <th>Desde</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td data-label="Nombre">{row.name ?? "Sin nombre"}</td>
                  <td data-label="Celular">{row.phone ? formatPhoneInput(row.phone) : "-"}</td>
                  <td data-label="Correo">{row.email ?? "-"}</td>
                  <td data-label="Ofertas">
                    <span className={`chip ${row.accepts_offers ? "chip--done" : "chip--neutral"}`}>{row.accepts_offers ? "Sí" : "No"}</span>
                  </td>
                  <td data-label="Compras">{row.orders}</td>
                  <td data-label="Total">{hidden ? HIDDEN_AMOUNT : formatCOP(row.spent)}</td>
                  <td data-label="Desde">{day(row.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminClientes() {
  return (
    <AdminOnly>
      <Clientes />
    </AdminOnly>
  );
}
