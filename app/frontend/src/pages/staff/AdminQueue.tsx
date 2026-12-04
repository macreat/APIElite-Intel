import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { confirmTransfer, getAgentStatus, listAdminOrders, listStockAlerts, searchAdminOrders, updateOrderStatus } from "../../api/admin";
import type { AgentStatus, OrderService, OrderStatus, StaffOrder, StockAlert } from "../../api/types";
import { useAdminSocket, type ConnectionStatus } from "../../hooks/useAdminSocket";
import { formatPhoneInput } from "../../lib/phone";
import { formatAge, relativeTime } from "../../lib/time";
import { StatusChip } from "../../components/ui/StatusChip";
import { OrderPayload } from "../../components/ui/OrderPayload";
import { Money } from "../../components/ui/Money";
import { ErrorNote } from "../../components/ui/Feedback";
import { PageHeader } from "../../components/ui/PageHeader";
import { KpiCard } from "../../components/ui/KpiCard";
import { EmptyState } from "../../components/ui/EmptyState";
import { BellRing, PackageMinus, Search, X } from "lucide-react";
import { computeQueueKpis } from "../../lib/queueKpis";
import { formatCOP } from "../../lib/money";
import { HIDDEN_AMOUNT, useAmountPrivacy } from "../../state/AmountPrivacy";
import { AGENT_ENABLED } from "../../lib/features";

const SERVICE_LABELS: Record<OrderService, string> = {
  topup: "Recarga",
  print: "Impresión",
  catalog: "Papelería",
  bemovil: "Bemóvil",
};

const PAYMENT_LABELS: Record<string, string> = {
  store: "En la tienda",
  cod: "Contraentrega",
  transfer: "Transferencia",
  online: "En línea",
};

const STALE_MINUTES = 10;

function ageMinutes(createdAt: string, nowMs: number): number {
  return Math.floor((nowMs - new Date(createdAt).getTime()) / 60000);
}


interface NextAction {
  status: OrderStatus;
  label: string;
  needsReason?: boolean;
  needsPickupCode?: boolean;
  /** Finishing the order: the staff may add a farewell message for the customer. */
  allowsMessage?: boolean;
}

function nextActions(order: StaffOrder): NextAction[] {
  switch (order.status) {
    case "PENDING_OPERATOR":
      return [{ status: "IN_PROGRESS", label: "Marcar en preparación" }];
    case "IN_PROGRESS":
      return order.service === "topup" || order.service === "bemovil"
        ? [
            { status: "COMPLETED", label: "Marcar como completada", allowsMessage: true },
            { status: "FAILED", label: "Marcar como fallida", needsReason: true },
          ]
        : [
            { status: "READY_FOR_PICKUP", label: "Marcar lista para recoger", allowsMessage: true },
            { status: "FAILED", label: "Marcar como fallida", needsReason: true },
          ];
    case "READY_FOR_PICKUP":
      return [{ status: "DELIVERED", label: "Marcar como entregada", needsPickupCode: true, allowsMessage: true }];
    case "FAILED":
      return [{ status: "REFUNDED", label: "Marcar como reembolsada" }];
    default:
      return [];
  }
}

function ConnectionIndicator({ status }: { status: ConnectionStatus }) {
  const online = status === "online";
  return (
    <span className="conn-indicator">
      <span className={`conn-dot${online ? " conn-dot--online" : status === "offline" ? " conn-dot--offline" : ""}`} />
      {online ? "Conectado" : status === "connecting" ? "Conectando" : "Sin conexión"}
    </span>
  );
}

export function AdminQueue() {
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [agent, setAgent] = useState<AgentStatus | null>(null);
  const [alerts, setAlerts] = useState<StockAlert[]>([]);
  const [serviceFilter, setServiceFilter] = useState<OrderService | "all">("all");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = useState("");
  const [messageDraft, setMessageDraft] = useState("");
  const [pickupDraft, setPickupDraft] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const { hidden } = useAmountPrivacy();
  // /admin?codigo=K7M4QX (from a notification or the WhatsApp alert) opens that order.
  const [searchParams, setSearchParams] = useSearchParams();
  const [codeQuery, setCodeQuery] = useState(() => searchParams.get("codigo") ?? "");
  const [searchResult, setSearchResult] = useState<StaffOrder[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const loadQueue = useCallback((keepOnError: boolean) => {
    listAdminOrders()
      .then(setOrders)
      .catch(() => !keepOnError && setOrders([]));
    if (AGENT_ENABLED) getAgentStatus().then(setAgent).catch(() => setAgent(null));
    listStockAlerts()
      .then(setAlerts)
      .catch(() => !keepOnError && setAlerts([]));
  }, []);

  useEffect(() => loadQueue(false), [loadQueue]);

  async function runSearch(term: string) {
    const q = term.trim();
    setSearchError(null);
    if (!q) {
      setSearchResult(null);
      return;
    }
    try {
      const found = await searchAdminOrders(q);
      setSearchResult(found);
      setOrders((current) => {
        const known = new Set(current.map((order) => order.id));
        return [...found.filter((order) => !known.has(order.id)), ...current];
      });
      if (found.length === 1) openDrawer(found[0]);
      if (found.length === 0) setSearchError(`No hay pedidos con "${q}".`);
    } catch {
      setSearchError("No pudimos buscar. Intenta de nuevo.");
    }
  }

  useEffect(() => {
    const fromLink = searchParams.get("codigo");
    if (fromLink) {
      setCodeQuery(fromLink);
      void runSearch(fromLink);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (codeQuery.trim()) next.set("codigo", codeQuery.trim().toUpperCase());
    else next.delete("codigo");
    setSearchParams(next, { replace: true });
    if (!codeQuery.trim()) setSearchResult(null);
  }

  async function handleConfirmTransfer(order: StaffOrder) {
    setConfirming(true);
    setActionError(null);
    try {
      const updated = await confirmTransfer(order.id);
      setOrders((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "No pudimos confirmar el pago.");
    } finally {
      setConfirming(false);
    }
  }

  const connectionStatus = useAdminSocket((event) => {
    if (event.type === "order.created") {
      setOrders((current) => [event.order, ...current.filter((order) => order.id !== event.order.id)]);
    } else if (event.type === "order.status_changed") {
      setOrders((current) => current.map((order) => (order.id === event.order.id ? event.order : order)));
    } else if (event.type === "agent.status") {
      setAgent(event.agent);
    } else if (event.type === "stock.low") {
      setAlerts((current) => [event.alert, ...current.filter((alert) => alert.product_id !== event.alert.product_id)]);
    }
  });

  // Orders placed while the connection was down never reach this page as events: reload the
  // queue every time the console reconnects (the first connection is covered by the load above).
  const droppedOnce = useRef(false);
  useEffect(() => {
    if (connectionStatus === "offline") droppedOnce.current = true;
    else if (connectionStatus === "online" && droppedOnce.current) {
      droppedOnce.current = false;
      loadQueue(true);
    }
  }, [connectionStatus, loadQueue]);

  const filteredOrders = useMemo(
    () =>
      (searchResult ? orders.filter((order) => searchResult.some((found) => found.id === order.id)) : orders).filter(
        (order) =>
          (serviceFilter === "all" || order.service === serviceFilter) &&
          (statusFilter === "all" || order.status === statusFilter),
      ),
    [orders, serviceFilter, statusFilter, searchResult],
  );

  const selectedOrder = orders.find((order) => order.id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedId) return undefined;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedId(null);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [selectedId]);

  function openDrawer(order: StaffOrder) {
    setSelectedId(order.id);
    setReasonDraft("");
    setPickupDraft("");
    setMessageDraft("");
    setActionError(null);
  }

  async function applyAction(order: StaffOrder, action: NextAction) {
    if (action.needsReason && reasonDraft.trim().length === 0) {
      setActionError("Escribe el motivo de la falla.");
      return;
    }
    if (action.needsPickupCode && pickupDraft.trim().length === 0) {
      setActionError("Escribe el código de retiro.");
      return;
    }
    try {
      const updated = await updateOrderStatus(order.id, {
        status: action.status,
        reason: action.needsReason ? reasonDraft.trim() : undefined,
        pickup_code: action.needsPickupCode ? pickupDraft.trim() : undefined,
        customer_message: action.allowsMessage && messageDraft.trim() ? messageDraft.trim() : undefined,
      });
      setOrders((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setActionError(null);
      // Clear only what this action used: the live socket may already show the next step,
      // and the operator may be typing its pickup code while this reply arrives.
      if (action.needsReason) setReasonDraft("");
      if (action.needsPickupCode) setPickupDraft("");
      if (action.allowsMessage) setMessageDraft("");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "No pudimos actualizar el pedido.");
    }
  }

  const kpis = computeQueueKpis(orders);

  return (
    <div>
      <PageHeader
        title="Pedidos"
        subtitle="Pedidos de la tienda en tiempo real. Ábrelos para ver qué preparar."
        actions={
          <>
            {AGENT_ENABLED && (
              <span className="conn-indicator">
                <span className={`conn-dot${agent?.online ? " conn-dot--online" : " conn-dot--offline"}`} />
                Agente {agent?.online ? "en línea" : "desconectado"}, {relativeTime(agent?.last_seen_at ?? null, nowMs)}
              </span>
            )}
            <ConnectionIndicator status={connectionStatus} />
          </>
        }
      />

      <div className="kpi-grid">
        <KpiCard label="Esperando operador" value={String(kpis.waiting)} tone="waiting" />
        <KpiCard label="En preparación" value={String(kpis.inProgress)} tone="progress" />
        <KpiCard label="Listos para recoger" value={String(kpis.readyForPickup)} tone="positive" />
        <KpiCard label="Ventas de hoy" value={hidden ? HIDDEN_AMOUNT : formatCOP(kpis.salesToday)} tone="neutral" />
      </div>

      {alerts.length > 0 && (
        <div className="callout callout--warning mt-4" role="status">
          <PackageMinus aria-hidden="true" />
          <span>Pocas unidades: {alerts.map((alert) => `${alert.product_name} (${alert.stock})`).join(", ")}</span>
        </div>
      )}

      <div className="card filter-card mt-4">
        <form className="form-row queue-search" onSubmit={submitSearch} role="search">
          <label htmlFor="codeSearch">Buscar por código o celular</label>
          <div className="field-with-action">
            <input
              id="codeSearch"
              className="field"
              placeholder="K7M4QX"
              value={codeQuery}
              autoComplete="off"
              onChange={(event) => setCodeQuery(event.target.value)}
            />
            <button type="submit" className="icon-btn" aria-label="Buscar">
              <Search aria-hidden="true" />
            </button>
          </div>
          {searchError && <span className="field-error">{searchError}</span>}
        </form>
        <div className="form-row">
          <label htmlFor="serviceFilter">Servicio</label>
          <select
            id="serviceFilter"
            className="field"
            value={serviceFilter}
            onChange={(event) => setServiceFilter(event.target.value as OrderService | "all")}
          >
            <option value="all">Todos</option>
            <option value="topup">Recargas</option>
            <option value="print">Impresiones</option>
            <option value="catalog">Papelería</option>
            <option value="bemovil">Bemóvil</option>
          </select>
        </div>
        <div className="form-row">
          <label htmlFor="statusFilter">Estado</label>
          <select
            id="statusFilter"
            className="field"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as OrderStatus | "all")}
          >
            <option value="all">Todos</option>
            <option value="AWAITING_PAYMENT">Esperando pago</option>
            <option value="PENDING_OPERATOR">Esperando operador</option>
            <option value="IN_PROGRESS">En preparación</option>
            <option value="READY_FOR_PICKUP">Lista para recoger</option>
            <option value="COMPLETED">Completada</option>
            <option value="DELIVERED">Entregada</option>
            <option value="FAILED">Fallida</option>
            <option value="CANCELLED">Cancelada</option>
          </select>
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title={orders.length === 0 ? "Todavía no hay pedidos" : "No hay pedidos con este filtro"}
            hint={orders.length === 0 ? "Los pedidos nuevos aparecen aquí al instante, sin recargar." : "Prueba con otro servicio o estado."}
          />
        </div>
      ) : (
        <div className="card table-card mt-4">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Servicio</th>
              <th>Estado</th>
              <th>Monto</th>
              <th>Edad</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filteredOrders.map((order) => {
              const age = ageMinutes(order.created_at, nowMs);
              const stale = order.status === "PENDING_OPERATOR" && age > STALE_MINUTES;
              return (
                <tr key={order.id} className={stale ? "row--stale" : ""}>
                  <td data-label="Código">{order.tracking_code}</td>
                  <td data-label="Servicio">{SERVICE_LABELS[order.service]}</td>
                  <td data-label="Estado">
                    <StatusChip status={order.status} />
                    {order.status === "AWAITING_PAYMENT" && order.transfer_reported_at && (
                      <span className="chip chip--waiting chip--inline" title="El cliente avisó que ya transfirió">
                        <BellRing aria-hidden="true" /> Revisar transferencia
                      </span>
                    )}
                  </td>
                  <td data-label="Monto">
                    <Money amountCop={order.amount_cop} />
                  </td>
                  <td data-label="Edad">{formatAge(age)}</td>
                  <td data-label="Detalle">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openDrawer(order)}>
                      Ver
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      )}

      {selectedOrder && (
        <>
          <div className="drawer-backdrop" onClick={() => setSelectedId(null)} />
          <div className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
            <div className="row-between">
              <h2 id="drawer-title">{selectedOrder.tracking_code}</h2>
              <button type="button" className="icon-btn" onClick={() => setSelectedId(null)} aria-label="Cerrar detalle">
                <X aria-hidden="true" />
              </button>
            </div>
            <div className="row mt-2">
              <StatusChip status={selectedOrder.status} />
              <span className="muted">
                {SERVICE_LABELS[selectedOrder.service]} · {PAYMENT_LABELS[selectedOrder.payment_method] ?? selectedOrder.payment_method}
              </span>
            </div>
            <p className="drawer__amount">
              <Money amountCop={selectedOrder.amount_cop} />
            </p>
            {selectedOrder.discount_cop ? (
              <p className="muted small">
                Ya tiene descontada la bonificación {selectedOrder.bonus_code} (−{formatCOP(selectedOrder.discount_cop)}). Cobra este valor.
              </p>
            ) : null}
            {selectedOrder.deposit_cop ? (
              <div className="callout mt-2">
                <p>
                  Pagó con anticipo del 50 %: transfiere <strong>{formatCOP(selectedOrder.amount_due_cop)}</strong> y paga{" "}
                  <strong>{formatCOP(selectedOrder.amount_cop - selectedOrder.amount_due_cop)}</strong> al recibir.
                </p>
              </div>
            ) : null}

            <h3>Cliente</h3>
            <dl className="detail-list card">
              <div className="row-between">
                <dt>Nombre</dt>
                <dd>{selectedOrder.customer_name ?? "Sin nombre"}</dd>
              </div>
              <div className="row-between">
                <dt>Celular</dt>
                <dd>{selectedOrder.customer_phone ? formatPhoneInput(selectedOrder.customer_phone) : "Sin celular"}</dd>
              </div>
            </dl>

            <h3>Qué preparar</h3>
            <OrderPayload order={selectedOrder} />

            <h3>Acciones</h3>
            {actionError && <ErrorNote message={actionError} />}
            {selectedOrder.status === "AWAITING_PAYMENT" && selectedOrder.payment_method === "transfer" && (
              <div className="card mt-3 stack">
                <p>
                  {selectedOrder.transfer_reported_at
                    ? `El cliente avisó que ya transfirió. Verifica que lleguen ${formatCOP(selectedOrder.amount_due_cop)} a la cuenta con el código ${selectedOrder.tracking_code} en la descripción.`
                    : `Esperando la transferencia de ${formatCOP(selectedOrder.amount_due_cop)}.`}
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  disabled={confirming}
                  onClick={() => void handleConfirmTransfer(selectedOrder)}
                >
                  {confirming ? "Confirmando" : "Confirmar pago recibido"}
                </button>
              </div>
            )}
            <div className="stack mt-3">
              {nextActions(selectedOrder).map((action) => (
                <div key={action.status} className="card">
                  {action.needsReason && (
                    <div className="form-row">
                      <label htmlFor="reason">Motivo</label>
                      <input
                        id="reason"
                        className="field"
                        value={reasonDraft}
                        onChange={(event) => setReasonDraft(event.target.value)}
                      />
                    </div>
                  )}
                  {action.needsPickupCode && (
                    <div className="form-row">
                      <label htmlFor="pickup">Código de retiro</label>
                      <input
                        id="pickup"
                        className="field"
                        value={pickupDraft}
                        onChange={(event) => setPickupDraft(event.target.value)}
                      />
                    </div>
                  )}
                  {action.allowsMessage && (
                    <div className="form-row">
                      <label htmlFor={`closing-${action.status}`}>Mensaje de despedida y confirmación (opcional)</label>
                      <textarea
                        id={`closing-${action.status}`}
                        className="field"
                        rows={3}
                        maxLength={500}
                        placeholder="¡Gracias por elegir Élité Intel! Tu pedido quedó listo. Te esperamos pronto."
                        value={messageDraft}
                        onChange={(event) => setMessageDraft(event.target.value)}
                      />
                      <span className="muted small">Le llega al cliente por WhatsApp y SMS y lo ve en el estado final de su pedido.</span>
                    </div>
                  )}
                  <button
                    type="button"
                    className={`btn btn-block ${action.status === "FAILED" ? "btn-danger-solid" : "btn-primary"}`}
                    onClick={() => applyAction(selectedOrder, action)}
                  >
                    {action.label}
                  </button>
                </div>
              ))}
              {selectedOrder.closing_message && (
                <div className="callout">
                  <strong>Mensaje enviado al cliente</strong>
                  <p className="mt-1">{selectedOrder.closing_message}</p>
                </div>
              )}
              {nextActions(selectedOrder).length === 0 && selectedOrder.status !== "AWAITING_PAYMENT" && (
                <p className="muted">Este pedido no tiene acciones pendientes.</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
