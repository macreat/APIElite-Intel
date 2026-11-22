import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, MessageCircle, Smartphone } from "lucide-react";
import { getChannels, listOutbox, sendTestMessage, unlinkWhatsApp } from "../../api/admin";
import type { ChannelsStatus, OutboxRow } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import { formatPhoneInput, isValidColombianMobile, normalizePhone } from "../../lib/phone";
import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";

const STATE_LABELS: Record<string, string> = {
  disabled: "Sin configurar",
  unreachable: "El bot no responde",
  starting: "Iniciando",
  qr: "Esperando que escanees el código",
  connected: "Conectado",
  reconnecting: "Reconectando",
  logged_out: "Desvinculado",
};

const OUTBOX_LABELS: Record<string, string> = {
  pending: "En cola",
  sent: "Enviado",
  failed: "Falló",
  skipped: "Canal apagado",
};

export function AdminWhatsApp() {
  const { user } = useAuth();
  const [channels, setChannels] = useState<ChannelsStatus | null>(null);
  const [outbox, setOutbox] = useState<OutboxRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [useSms, setUseSms] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const isAdmin = user?.role === "admin";

  const refresh = useCallback(async () => {
    try {
      setChannels(await getChannels());
      if (isAdmin) setOutbox(await listOutbox());
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos consultar los canales.");
    }
  }, [isAdmin]);

  useEffect(() => {
    void refresh();
    // While linking, the QR rotates every ~20 s: keep it fresh.
    const timer = setInterval(() => void refresh(), 4000);
    return () => clearInterval(timer);
  }, [refresh]);

  async function submitTest(event: FormEvent) {
    event.preventDefault();
    if (!isValidColombianMobile(phone)) return;
    setSent(null);
    try {
      const result = await sendTestMessage(normalizePhone(phone), useSms ? ["whatsapp", "sms"] : ["whatsapp"]);
      setSent(result.queued.map((q) => `${q.channel}: ${OUTBOX_LABELS[q.status] ?? q.status}`).join(" · "));
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos enviar la prueba.");
    }
  }

  async function unlink() {
    try {
      await unlinkWhatsApp();
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos desvincular.");
    }
  }

  const wa = channels?.whatsapp;

  return (
    <div>
      <PageHeader title="WhatsApp y SMS" subtitle="El bot envía al WhatsApp de la tienda cada pedido confirmado y avisa a los clientes." />
      {error && <ErrorNote message={error} />}
      {!channels && !error && <Spinner label="Consultando" />}
      {wa && (
        <div className="admin-split mt-4">
          <div className="card stack">
            <h2 className="section-title">
              <MessageCircle aria-hidden="true" className="inline-icon" /> Bot de WhatsApp
            </h2>
            <p>
              <span className={`chip ${wa.state === "connected" ? "chip--done" : wa.state === "qr" ? "chip--waiting" : "chip--neutral"}`}>
                {STATE_LABELS[wa.state] ?? wa.state}
              </span>
            </p>
            {wa.state === "connected" && wa.me && (
              <p>
                <CheckCircle2 aria-hidden="true" className="inline-icon" /> Vinculado al número +{wa.me.id}
                {wa.me.name ? ` (${wa.me.name})` : ""}.
              </p>
            )}
            {wa.state === "qr" && wa.qr && (
              <div className="wa-qr">
                <img src={wa.qr} alt="Código QR para vincular WhatsApp" width={260} height={260} />
                <ol className="muted">
                  <li>En el celular de la tienda abre WhatsApp.</li>
                  <li>Ve a Ajustes, Dispositivos vinculados, Vincular un dispositivo.</li>
                  <li>Escanea este código. El bot queda vinculado como un WhatsApp Web.</li>
                </ol>
              </div>
            )}
            {wa.state === "disabled" && <p className="muted">Configura WHATSAPP_BOT_URL y BOT_TOKEN en el servidor.</p>}
            {isAdmin && wa.state === "connected" && (
              <button type="button" className="btn btn-secondary" onClick={() => void unlink()}>
                Desvincular este WhatsApp
              </button>
            )}
          </div>

          <div className="card stack">
            <h2 className="section-title">
              <Smartphone aria-hidden="true" className="inline-icon" /> SMS
            </h2>
            <p>
              <span className={`chip ${channels?.sms.configured ? "chip--done" : "chip--neutral"}`}>
                {channels?.sms.configured ? "Activo" : "Sin proveedor"}
              </span>
            </p>
            <p className="muted">
              {channels?.sms.configured
                ? "Los clientes reciben por SMS la confirmación de pago y de su recarga."
                : "Para enviar SMS configura un proveedor (Twilio) en el servidor. Mientras tanto los avisos van por WhatsApp."}
            </p>
            {isAdmin && (
              <form className="stack" onSubmit={submitTest} noValidate>
                <div className="form-row">
                  <label htmlFor="testPhone">Enviar una prueba a</label>
                  <input
                    id="testPhone"
                    className="field"
                    inputMode="numeric"
                    value={formatPhoneInput(phone)}
                    onChange={(event) => setPhone(event.target.value)}
                  />
                </div>
                <label className="check-row">
                  <input type="checkbox" checked={useSms} onChange={(event) => setUseSms(event.target.checked)} />
                  <span>También por SMS</span>
                </label>
                <button type="submit" className="btn btn-primary" disabled={!isValidColombianMobile(phone)}>
                  Enviar prueba
                </button>
                {sent && (
                  <p className="callout" role="status">
                    {sent}
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {isAdmin && outbox.length > 0 && (
        <div className="card table-card mt-4">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Canal</th>
                <th>Para</th>
                <th>Tipo</th>
                <th>Estado</th>
                <th>Hora</th>
              </tr>
            </thead>
            <tbody>
              {outbox.map((row) => (
                <tr key={row.id}>
                  <td data-label="Canal">{row.channel === "whatsapp" ? "WhatsApp" : "SMS"}</td>
                  <td data-label="Para">{row.recipient}</td>
                  <td data-label="Tipo">{row.kind}</td>
                  <td data-label="Estado" title={row.last_error ?? undefined}>
                    <span
                      className={`chip ${row.status === "sent" ? "chip--done" : row.status === "failed" ? "chip--failed" : row.status === "pending" ? "chip--waiting" : "chip--neutral"}`}
                    >
                      {OUTBOX_LABELS[row.status] ?? row.status}
                    </span>
                  </td>
                  <td data-label="Hora">{new Date(row.created_at).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
