import { useEffect, useState } from "react";
import { adminCreatePlan, adminListPlans, adminUpdatePlan } from "../../api/admin";
import { listOperators } from "../../api/topups";
import type { Operator, Plan } from "../../api/types";
import { AdminOnly } from "../../components/auth/RequireStaff";
import { Money } from "../../components/ui/Money";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { PageHeader } from "../../components/ui/PageHeader";

function PlanesContent() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [newOperator, setNewOperator] = useState("");
  const [newKind, setNewKind] = useState<"recarga" | "paquete">("recarga");

  useEffect(() => {
    Promise.all([adminListPlans(), listOperators()])
      .then(([planList, operatorList]) => {
        setPlans(planList);
        setOperators(operatorList);
        setNewOperator((current) => current || operatorList[0]?.id || "");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "No pudimos cargar los planes."))
      .finally(() => setLoading(false));
  }, []);

  function operatorName(id: string): string {
    return operators.find((operator) => operator.id === id)?.name ?? id;
  }

  async function toggleActive(plan: Plan) {
    try {
      const updated = await adminUpdatePlan(plan.id, { active: !plan.active });
      setPlans((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos actualizar el plan.");
    }
  }

  async function createPlan() {
    if (!newName.trim() || !newAmount || !newOperator) return;
    try {
      const created = await adminCreatePlan({
        name: newName.trim(),
        amount_cop: Number(newAmount),
        operator_id: newOperator,
        kind: newKind,
        reference: true,
        active: true,
      });
      setPlans((current) => [created, ...current]);
      setNewName("");
      setNewAmount("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos crear el plan.");
    }
  }

  if (loading) return <Spinner label="Cargando planes" />;

  return (
    <div>
      <PageHeader title="Planes" subtitle="Recargas y paquetes que ven los clientes, por operador." />
      {error && <ErrorNote message={error} />}

      <div className="card mt-4">
        <h3>Nuevo plan</h3>
        <div className="row mt-3">
          <select className="field" value={newOperator} onChange={(event) => setNewOperator(event.target.value)}>
            {operators.map((operator) => (
              <option key={operator.id} value={operator.id}>
                {operator.name}
              </option>
            ))}
          </select>
          <select className="field" value={newKind} onChange={(event) => setNewKind(event.target.value as "recarga" | "paquete")}>
            <option value="recarga">Recarga</option>
            <option value="paquete">Paquete</option>
          </select>
          <input className="field" placeholder="Nombre" value={newName} onChange={(event) => setNewName(event.target.value)} />
          <input
            className="field"
            placeholder="Monto"
            inputMode="numeric"
            value={newAmount}
            onChange={(event) => setNewAmount(event.target.value)}
          />
          <button type="button" className="btn btn-primary" onClick={createPlan}>
            Crear
          </button>
        </div>
      </div>

      <div className="card table-card mt-4">

        <table className="admin-table">
        <thead>
          <tr>
            <th>Operador</th>
            <th>Nombre</th>
            <th>Tipo</th>
            <th>Monto</th>
            <th>Referencia</th>
            <th>Activo</th>
          </tr>
        </thead>
        <tbody>
          {plans.map((plan) => (
            <tr key={plan.id}>
              <td data-label="Operador">{operatorName(plan.operator_id)}</td>
              <td data-label="Nombre">{plan.name}</td>
              <td data-label="Tipo">{plan.kind}</td>
              <td data-label="Monto">
                <Money amountCop={plan.amount_cop} />
              </td>
              <td data-label="Referencia">{plan.reference ? "Sí" : "No"}</td>
              <td data-label="Activo">
                <button
                  type="button"
                  className={`chip ${plan.active ? "chip--active" : "chip--idle"}`}
                  onClick={() => toggleActive(plan)}
                >
                  {plan.active ? "Activo" : "Inactivo"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

export function AdminPlanes() {
  return (
    <AdminOnly>
      <PlanesContent />
    </AdminOnly>
  );
}
