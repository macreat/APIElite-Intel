import { API_BASE, apiDelete, apiGet, apiPatch, apiPost, apiPut, getStoredAuth } from "./client";
import type {
  AgentDevice,
  AgentStatus,
  Category,
  ChannelsStatus,
  CustomerRow,
  GrowthMetrics,
  OutboxRow,
  StaffNotification,
  StoreAbout,
  VisitAnalytics,
  DailyReport,
  OrderService,
  OrderStatus,
  StaffOrder,
  Plan,
  PrintRate,
  Product,
  StockAlert,
} from "./types";

export interface AdminOrdersParams {
  service?: OrderService;
  status?: OrderStatus;
  page?: number;
}

export function listAdminOrders(params: AdminOrdersParams = {}): Promise<StaffOrder[]> {
  const search = new URLSearchParams();
  if (params.service) search.set("service", params.service);
  if (params.status) search.set("status", params.status);
  if (params.page) search.set("page", String(params.page));
  const query = search.toString();
  return apiGet<StaffOrder[]>(`/admin/orders${query ? `?${query}` : ""}`, { auth: true });
}

export function updateOrderStatus(
  id: string,
  body: { status: OrderStatus; reason?: string; pickup_code?: string; customer_message?: string },
): Promise<StaffOrder> {
  return apiPatch<StaffOrder>(`/admin/orders/${id}`, body, { auth: true });
}

export function getAgentStatus(): Promise<AgentStatus> {
  return apiGet<AgentStatus>("/admin/agent", { auth: true });
}

export function listAgentDevices(): Promise<AgentDevice[]> {
  return apiGet<AgentDevice[]>("/admin/agent-devices", { auth: true });
}

export function issueAgentDevice(name: string): Promise<AgentDevice & { token: string }> {
  return apiPost<AgentDevice & { token: string }>("/admin/agent-devices", { name }, { auth: true });
}

export function revokeAgentDevice(id: string): Promise<{ id: string; revoked: boolean }> {
  return apiDelete<{ id: string; revoked: boolean }>(`/admin/agent-devices/${id}`, { auth: true });
}

export function listStockAlerts(): Promise<StockAlert[]> {
  return apiGet<StockAlert[]>("/admin/alerts/stock", { auth: true });
}

export function getDailyReport(date: string): Promise<DailyReport> {
  return apiGet<DailyReport>(`/admin/reports/daily?date=${date}`, { auth: true });
}

// ---- Catalog admin CRUD ----

export function adminListProducts(): Promise<Product[]> {
  return apiGet<Product[]>("/admin/products", { auth: true });
}

export function adminCreateProduct(body: Partial<Product>): Promise<Product> {
  return apiPost<Product>("/admin/products", body, { auth: true });
}

export function adminUpdateProduct(id: number, body: Partial<Product>): Promise<Product> {
  return apiPatch<Product>(`/admin/products/${id}`, body, { auth: true });
}

export function adminListCategories(): Promise<Category[]> {
  return apiGet<Category[]>("/admin/categories", { auth: true });
}

// ---- Plans admin CRUD ----

export function adminListPlans(): Promise<Plan[]> {
  return apiGet<Plan[]>("/admin/plans", { auth: true });
}

export function adminCreatePlan(body: Partial<Plan>): Promise<Plan> {
  return apiPost<Plan>("/admin/plans", body, { auth: true });
}

export function adminUpdatePlan(id: string, body: Partial<Plan>): Promise<Plan> {
  return apiPatch<Plan>(`/admin/plans/${id}`, body, { auth: true });
}

// ---- Print rates admin CRUD ----

export function adminListPrintRates(): Promise<PrintRate[]> {
  return apiGet<PrintRate[]>("/admin/print-rates", { auth: true });
}

export function adminUpdatePrintRate(key: string, body: Partial<PrintRate>): Promise<PrintRate> {
  return apiPatch<PrintRate>(`/admin/print-rates/${key}`, body, { auth: true });
}

// ---- Stakeholder MVP: growth, customers, visits, notifications, channels, content ----

export function searchAdminOrders(q: string): Promise<StaffOrder[]> {
  return apiGet<StaffOrder[]>(`/admin/orders?q=${encodeURIComponent(q)}`, { auth: true });
}

export function confirmTransfer(orderId: string): Promise<StaffOrder> {
  return apiPost<StaffOrder>(`/admin/orders/${orderId}/confirm-payment`, undefined, { auth: true });
}

export function getGrowthMetrics(days: number): Promise<GrowthMetrics> {
  return apiGet<GrowthMetrics>(`/admin/metrics?days=${days}`, { auth: true });
}

export function getVisitAnalytics(days: number): Promise<VisitAnalytics> {
  return apiGet<VisitAnalytics>(`/admin/analytics?days=${days}`, { auth: true });
}

export function listCustomers(q = ""): Promise<CustomerRow[]> {
  return apiGet<CustomerRow[]>(`/admin/customers${q ? `?q=${encodeURIComponent(q)}` : ""}`, { auth: true });
}

/** The CSV needs the bearer token, so it is fetched and handed to the browser as a file. */
export async function downloadOffersCsv(): Promise<void> {
  const token = getStoredAuth()?.access_token;
  const response = await fetch(`${API_BASE}/admin/customers/offers.csv`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error("No pudimos descargar el archivo.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = "clientes-ofertas.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function listStaffNotifications(): Promise<{ items: StaffNotification[]; unread: number }> {
  return apiGet<{ items: StaffNotification[]; unread: number }>("/admin/notifications", { auth: true });
}

export function markAllNotificationsRead(): Promise<void> {
  return apiPost<void>("/admin/notifications/read", undefined, { auth: true });
}

export function getChannels(): Promise<ChannelsStatus> {
  return apiGet<ChannelsStatus>("/admin/channels", { auth: true });
}

export function unlinkWhatsApp(): Promise<{ ok: boolean }> {
  return apiPost<{ ok: boolean }>("/admin/channels/whatsapp/logout", undefined, { auth: true });
}

export function sendTestMessage(phone: string, channels: Array<"whatsapp" | "sms">): Promise<{ queued: Array<{ channel: string; status: string }> }> {
  return apiPost("/admin/channels/test", { phone, channels }, { auth: true });
}

export function listOutbox(): Promise<OutboxRow[]> {
  return apiGet<OutboxRow[]>("/admin/outbox", { auth: true });
}

export function updateAbout(body: Partial<Pick<StoreAbout, "employee_name" | "employee_role" | "employee_message" | "intro">>): Promise<StoreAbout> {
  return apiPut<StoreAbout>("/admin/site/about", body);
}

export async function uploadAboutMedia(slot: "video" | "photo" | "qr", file: File): Promise<StoreAbout> {
  const token = getStoredAuth()?.access_token;
  const response = await fetch(`${API_BASE}/admin/site/media/${slot}`, {
    method: "PUT",
    headers: { "Content-Type": file.type || "application/octet-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: file,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error?.message ?? "No pudimos subir el archivo.");
  return data as StoreAbout;
}

export function deleteAboutMedia(slot: "video" | "photo" | "qr"): Promise<StoreAbout> {
  return apiDelete<StoreAbout>(`/admin/site/media/${slot}`, { auth: true });
}

/** The customer's print file, saved by the browser with its original name. */
export async function downloadPrintFile(uploadId: string, filename: string): Promise<void> {
  const token = getStoredAuth()?.access_token;
  const response = await fetch(`${API_BASE}/admin/print-files/${uploadId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error?.message ?? "No pudimos descargar el archivo.");
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
