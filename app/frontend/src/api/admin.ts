import { apiDelete, apiGet, apiPatch, apiPost } from "./client";
import type {
  AgentDevice,
  AgentStatus,
  Category,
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
  body: { status: OrderStatus; reason?: string; pickup_code?: string },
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
