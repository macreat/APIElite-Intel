import type { OrderStatus } from "../lib/statusLabels";
export type { OrderStatus } from "../lib/statusLabels";

export type PaymentMethod = "online" | "store";
export type OrderService = "topup" | "print" | "catalog";

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    field?: string | null;
  };
}

export interface Operator {
  id: string;
  name: string;
  color: string | null;
}

export interface Plan {
  id: string;
  operator_id: string;
  name: string;
  kind: "recarga" | "paquete";
  amount_cop: number;
  validity_days: number | null;
  data_gb: number | null;
  reference: boolean;
  active: boolean;
}

export interface CreateTopupPayload {
  operator: string;
  phone: string;
  plan_id: string;
  payment_method: PaymentMethod;
  customer_name?: string;
}

export interface CreateOrderResponse {
  order_id: string;
  status: OrderStatus;
  amount: number;
  currency: string;
  tracking_code: string;
  checkout_url?: string | null;
  pickup_code?: string | null;
}

export interface UploadTicket {
  upload_id: string;
  upload_url: string;
  expires_at: string;
}

export interface UploadResult {
  upload_id: string;
  kind: "pdf" | "docx" | "jpg" | "png";
  pages: number | null;
}

export type PrintColor = "bw" | "color";
export type PrintSize = "carta" | "oficio";

export interface PrintFileOptions {
  upload_id: string;
  filename: string;
  copies: number;
  page_range: string;
  color: PrintColor;
  size: PrintSize;
  duplex: boolean;
  total_pages: number | null;
}

export interface QuoteFileResult {
  upload_id: string;
  printed_pages: number | null;
  subtotal: number | null;
}

export interface QuoteResponse {
  files: QuoteFileResult[];
  total: number;
  estimated: boolean;
}

export interface CreatePrintJobPayload {
  files: Array<{
    upload_id: string;
    copies: number;
    page_range: string;
    /** true prints in color; the API models ink as a boolean. */
    color: boolean;
    size: PrintSize;
    duplex: boolean;
  }>;
  payment_method: PaymentMethod;
  customer_name: string;
  customer_phone: string;
}

export interface PrintRate {
  key: string;
  price_cop: number;
  reference: boolean;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  product_count: number;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  category_id: number | null;
  category_name: string | null;
  price_cop: number;
  stock: number | null;
  low_stock_threshold: number;
  description: string | null;
  active: boolean;
}

export interface ProductListResponse {
  items: Product[];
  total: number;
  page: number;
  page_size: number;
}

export interface CartCheckoutPayload {
  items: Array<{ product_id: number; quantity: number }>;
  payment_method: PaymentMethod;
  customer_name: string;
  customer_phone: string;
}

export interface OrderTimelineEvent {
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor_type: string;
  reason: string | null;
  at: string;
}

export interface TrackedOrder {
  tracking_code: string;
  service: OrderService;
  status: OrderStatus;
  amount_cop: number;
  pickup_code: string | null;
  customer_phone_masked: string | null;
  timeline: OrderTimelineEvent[];
  /** Customer-facing messages, oldest first. */
  notifications: string[];
}

export interface SandboxPaymentSummary {
  token: string;
  order_id: string;
  amount_cop: number;
  status: string;
  service: OrderService;
}

export interface AuthUser {
  id: string;
  role: "customer" | "operator" | "admin";
  phone?: string | null;
  email?: string | null;
  name?: string | null;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  user: AuthUser;
}

/** An order as the customer's history lists it. */
export interface OrderSummary {
  id: string;
  service: OrderService;
  status: OrderStatus;
  amount_cop: number;
  payment_method: PaymentMethod;
  tracking_code: string;
  pickup_code: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  created_at: string;
  updated_at: string;
}

/** An order as staff see it: the same fields plus the service payload the agent receives. */
export interface StaffOrder extends OrderSummary {
  payload: Record<string, unknown>;
}

export interface AgentStatus {
  online: boolean;
  last_seen_at: string | null;
  device: { id: string; name: string } | null;
}

export interface AgentDevice {
  id: string;
  name: string;
  revoked: boolean;
  last_seen_at: string | null;
}

export interface StockAlert {
  product_id: number;
  product_name: string;
  stock: number;
  created_at: string;
}

export interface DailyReport {
  date: string;
  sales_by_service: Partial<Record<OrderService, number>>;
  failed_orders: Array<{ order_id: string; service: OrderService; reason: string | null }>;
  failed_count: number;
  median_minutes_to_close: number | null;
}
