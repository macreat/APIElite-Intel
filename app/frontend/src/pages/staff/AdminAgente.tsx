import { useEffect, useState } from "react";
import { issueAgentDevice, listAgentDevices, revokeAgentDevice } from "../../api/admin";
import type { AgentDevice } from "../../api/types";
import { AdminOnly } from "../../components/auth/RequireStaff";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";
import { relativeTime } from "../../lib/time";
import { PageHeader } from "../../components/ui/PageHeader";

function AgenteContent() {
  const [devices, setDevices] = useState<AgentDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function loadDevices() {
    listAgentDevices()
      .then(setDevices)
      .catch((err) => setError(err instanceof Error ? err.message : "No pudimos cargar los dispositivos."))
      .finally(() => setLoading(false));
  }

  useEffect(loadDevices, []);

  async function handleIssue() {
    if (!newName.trim()) return;
    try {
      const created = await issueAgentDevice(newName.trim());
      setDevices((current) => [created, ...current]);
      setIssuedToken(created.token);
      setNewName("");
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos crear el dispositivo.");
    }
  }

  async function handleRevoke(device: AgentDevice) {
    try {
      await revokeAgentDevice(device.id);
      loadDevices();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos revocar el dispositivo.");
    }
  }

  async function handleCopy() {
    if (!issuedToken) return;
    try {
      await navigator.clipboard.writeText(issuedToken);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (loading) return <Spinner label="Cargando dispositivos" />;

  return (
    <div>
      <PageHeader title="Agente" subtitle="El computador del mostrador que recibe los pedidos. Solo se conecta hacia afuera." />
      {error && <ErrorNote message={error} />}

      <div className="card mt-4">
        <h3>Nuevo dispositivo</h3>
        <div className="row mt-3">
          <input className="field" placeholder="Nombre del equipo" value={newName} onChange={(event) => setNewName(event.target.value)} />
          <button type="button" className="btn btn-primary" onClick={handleIssue}>
            Generar token
          </button>
        </div>
        {issuedToken && (
          <div className="callout mt-3">
            <p>Copia este token ahora; no se vuelve a mostrar.</p>
            <p className="big-code" style={{ fontSize: "1rem", wordBreak: "break-all" }}>
              {issuedToken}
            </p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopy}>
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
        )}
      </div>

      <div className="card table-card mt-4">

        <table className="admin-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Estado</th>
            <th>Última conexión</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {devices.map((device) => (
            <tr key={device.id}>
              <td data-label="Nombre">{device.name}</td>
              <td data-label="Estado">
                <span className={`chip ${device.revoked ? "chip--failed" : "chip--active"}`}>
                  {device.revoked ? "Revocado" : "Activo"}
                </span>
              </td>
              <td data-label="Última conexión">{device.last_seen_at ? relativeTime(device.last_seen_at, Date.now()) : "Nunca"}</td>
              <td data-label="Acción">
                {!device.revoked && (
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => handleRevoke(device)}>
                    Revocar
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

export function AdminAgente() {
  return (
    <AdminOnly>
      <AgenteContent />
    </AdminOnly>
  );
}
