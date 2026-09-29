import { useEffect, useState } from "react";
import { adminListPrintRates, adminUpdatePrintRate } from "../../api/admin";
import type { PrintRate } from "../../api/types";
import { AdminOnly } from "../../components/auth/RequireStaff";
import { Money } from "../../components/ui/Money";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { PageHeader } from "../../components/ui/PageHeader";

const RATE_LABELS: Record<string, string> = {
  bw_carta: "Blanco y negro, carta",
  bw_oficio: "Blanco y negro, oficio",
  color_carta: "Color, carta",
  color_oficio: "Color, oficio",
  duplex_extra: "Extra por doble cara",
};

function TarifasContent() {
  const [rates, setRates] = useState<PrintRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminListPrintRates()
      .then(setRates)
      .catch((err) => setError(err instanceof Error ? err.message : "No pudimos cargar las tarifas."))
      .finally(() => setLoading(false));
  }, []);

  async function saveRate(rate: PrintRate, priceCop: number) {
    try {
      const updated = await adminUpdatePrintRate(rate.key, { price_cop: priceCop });
      setRates((current) => current.map((item) => (item.key === updated.key ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos guardar la tarifa.");
    }
  }

  if (loading) return <Spinner label="Cargando tarifas" />;

  return (
    <div>
      <PageHeader title="Tarifas de impresión" subtitle="Precio por página. Al guardar, deja de mostrarse como valor de referencia." />
      {error && <ErrorNote message={error} />}
      <div className="card table-card mt-4">
        <table className="admin-table">
        <thead>
          <tr>
            <th>Concepto</th>
            <th>Precio</th>
            <th>Referencia</th>
          </tr>
        </thead>
        <tbody>
          {rates.map((rate) => (
            <tr key={rate.key}>
              <td data-label="Concepto">{RATE_LABELS[rate.key] ?? rate.key}</td>
              <td data-label="Precio">
                <input
                  className="field"
                  inputMode="numeric"
                  defaultValue={rate.price_cop}
                  onBlur={(event) => {
                    const value = Number(event.target.value);
                    if (value !== rate.price_cop) saveRate(rate, value);
                  }}
                />
              </td>
              <td data-label="Referencia">
                <Money amountCop={rate.price_cop} reference={rate.reference} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

export function AdminTarifas() {
  return (
    <AdminOnly>
      <TarifasContent />
    </AdminOnly>
  );
}
