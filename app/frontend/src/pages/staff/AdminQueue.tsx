import { useEffect, useMemo, useState } from "react";
import { getAgentStatus, listAdminOrders, listStockAlerts, updateOrderStatus } from "../../api/admin";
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
import { PackageMinus, X } from "lucide-react";
import { computeQueueKpis } from "../../lib/queueKpis";
import { formatCOP } from "../../lib/money";
import { HIDDEN_AMOUNT, useAmountPrivacy } from "../../state/AmountPrivacy";

const SERVICE_LABELS: Record<OrderService, string> = {
  topup: "Recarga",
  print: "Impresión",
  catalog: "Papelería",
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
}

function nextActions(order: StaffOrder): NextAction[] {
  switch (order.status) {
    case "PENDING_OPERATOR":
      return [{ status: "IN_PROGRESS", label: "Marcar en preparación" }];
    case "IN_PROGRESS":
      return order.service === "topup"
        ? [
            { status: "COMPLETED", label: "Marcar como completada" },
            { status: "FAILED", label: "Marcar como fallida", needsReason: true },
          ]
        : [
            { status: "READY_FOR_PICKUP", label: "Marcar lista para recoger" },
            { status: "FAILED", label: "Marcar como fallida", needsReason: true },
          ];
    case "READY_FOR_PICKUP":
      return [{ status: "DELIVERED", label: "Marcar como entregada", needsPickupCode: true }];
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
  const [pickupDraft, setPickupDraft] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const { hidden } = useAmountPrivacy();

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    listAdminOrders()
      .then(setOrders)
      .catch(() => setOrders([]));
    getAgentStatus().then(setAgent).catch(() => setAgent(null));
    listStockAlerts().then(setAlerts).catch(() => setAlerts([]));
  }, []);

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

  const filteredOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          (serviceFilter === "all" || order.service === serviceFilter) &&
          (statusFilter === "all" || order.status === statusFilter),
      ),
    [orders, serviceFilter, statusFilter],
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
      });
      setOrders((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setActionError(null);
      setReasonDraft("");
      setPickupDraft("");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "No pudimos actualizar el pedido.");
    }
  }

  const kpis = computeQueueKpis(orders);

  return (
    <div>
      <PageHeader
        title="Cola en vivo"
        subtitle="Pedidos de la tienda en tiempo real. Ábrelos para ver qué preparar."
        actions={
          <>
            <span className="conn-indicator">
              <span className={`conn-dot${agent?.online ? " conn-dot--online" : " conn-dot--offline"}`} />
              Agente {agent?.online ? "en línea" : "desconectado"}, {relativeTime(agent?.last_seen_at ?? null, nowMs)}
            </span>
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
              <span className="muted">{SERVICE_LABELS[selectedOrder.service]}</span>
            </div>
            <p className="drawer__amount">
              <Money amountCop={selectedOrder.amount_cop} />
            </p>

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
                  <button
                    type="button"
                    className={`btn btn-block ${action.status === "FAILED" ? "btn-danger-solid" : "btn-primary"}`}
                    onClick={() => applyAction(selectedOrder, action)}
                  >
                    {action.label}
                  </button>
                </div>
              ))}
              {nextActions(selectedOrder).length === 0 && <p className="muted">Este pedido no tiene acciones pendientes.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
