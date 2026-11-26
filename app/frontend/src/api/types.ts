import type { OrderStatus } from "../lib/statusLabels";
export type { OrderStatus } from "../lib/statusLabels";

export type PaymentMethod = "online" | "store" | "transfer" | "cod";
export type OrderService = "topup" | "print" | "catalog" | "bemovil";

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
  /** What the package includes beyond data (minutes, SMS, apps). */
  description?: string | null;
}

export interface CreateTopupPayload {
  operator: string;
  phone: string;
  plan_id: string;
  payment_method: PaymentMethod;
  customer_name?: string;
  deposit?: boolean;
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
export type PrintSize = "carta" | "oficio" | "10x15";
/** laser: receipts and barcodes; normal: everyday inkjet; photo: photo paper. */
export type PrintType = "laser" | "normal" | "photo";
export type PrintPaper = "bond" | "opalina";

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
    print_type: PrintType;
    paper: PrintPaper;
  }>;
  payment_method: PaymentMethod;
  customer_name: string;
  /** Optional: without it the order goes through, only without WhatsApp/SMS notices. */
  customer_phone: string | null;
  deposit?: boolean;
  /** Welcome bonus code; signed-in customers get their own without it. */
  bonus_code?: string | null;
}

export type BonusService = "print" | "catalog";

export interface Bonus {
  code: string;
  percent: number;
  services: BonusService[];
  expires_at: string;
  status: "active" | "used" | "expired";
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
  deposit?: boolean;
  bonus_code?: string | null;
}

export interface OrderTimelineEvent {
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  actor_type: string;
  reason: string | null;
  at: string;
}

export interface TransferDetails {
  account: string;
  bank: string | null;
  holder: string | null;
  expires_in_hours: number;
  /** The store's payment QR (Nequi or bank), when uploaded. */
  qr_url?: string | null;
}

export interface TrackedOrder {
  tracking_code: string;
  service: OrderService;
  status: OrderStatus;
  amount_cop: number;
  payment_method: PaymentMethod;
  /** Deposit paid up front by transfer; null when paying in full. */
  deposit_cop: number | null;
  /** What to transfer before the order is prepared. */
  amount_due_cop: number;
  pickup_code: string | null;
  customer_phone_masked: string | null;
  timeline: OrderTimelineEvent[];
  /** Customer-facing messages, oldest first. */
  notifications: string[];
  created_at: string;
  /** Present while a transfer order waits for its money. */
  transfer: TransferDetails | null;
  transfer_reported_at: string | null;
  /** The shop's farewell and confirmation message, once the order is finished. */
  closing_message?: string | null;
  /** Welcome bonus discount; amount_cop is already net of it. */
  discount_cop?: number | null;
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
  accepts_offers?: boolean;
  created_at?: string | null;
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
  transfer_reported_at?: string | null;
  closing_message?: string | null;
  payment_confirmed_at?: string | null;
  deposit_cop?: number | null;
  /** What is transferred before preparing: the deposit, or the total. Always sent by the server. */
  amount_due_cop: number;
  discount_cop?: number | null;
  bonus_code?: string | null;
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

// ---- Store, payments and Bemóvil ----

export interface StoreAbout {
  employee_name: string | null;
  employee_role: string | null;
  /** What the person who attends says to the customer, in the first person. */
  employee_message: string | null;
  intro: string | null;
  video_url: string | null;
  photo_url: string | null;
}

export interface StoreInfo {
  whatsapp: string | null;
  address: string;
  hours: string;
  maps_query: string;
  /** Landmarks near the shop. */
  references?: string;
  location?: { lat: number; lng: number };
  /** The shop's place on Google Maps. */
  maps_url?: string;
  /** Where customers leave a Google review. */
  review_url?: string;
  transfer: TransferDetails | null;
  about: StoreAbout;
}

export interface PaymentMethods {
  store: boolean;
  cod: boolean;
  online: boolean;
  transfer: TransferDetails | null;
  /** From this amount an order is paid by transfer or QR first, in full or with a deposit. */
  prepay_threshold_cop?: number;
  deposit_percent?: number;
}

export type BemovilMode = "link" | "fixed" | "customer" | "quote" | "in_store";

export interface BemovilProduct {
  id: string;
  name: string;
  price_cop?: number;
}

export interface BemovilCategory {
  id: string;
  name: string;
  icon: string;
  summary: string;
  mode: BemovilMode;
  link?: string;
  reference_label?: string;
  reference_placeholder?: string;
  reference_optional?: boolean;
  products: BemovilProduct[];
  steps: string[];
}

export interface BemovilRequestPayload {
  category_id: string;
  product_id: string;
  reference: string;
  details?: string;
  amount_cop?: number;
  customer_name: string;
  customer_phone: string;
  payment_method: PaymentMethod;
  deposit?: boolean;
}

// ---- Console: notifications, growth, customers, visits, channels ----

export interface StaffNotification {
  id: number;
  kind: string;
  title: string;
  body: string;
  speak: string | null;
  order_id: string | null;
  tracking_code: string | null;
  created_at: string;
  read_at: string | null;
}

export interface GrowthMetrics {
  days: number;
  from: string;
  to: string;
  revenue: number;
  revenue_prev: number;
  revenue_growth_pct: number | null;
  orders: number;
  orders_prev: number;
  orders_growth_pct: number | null;
  avg_ticket: number;
  by_service: Array<{ service: OrderService; revenue: number; orders: number }>;
  daily: Array<{ date: string; revenue: number; orders: number }>;
  customers_total: number;
  customers_new: number;
  customers_growth_pct: number | null;
  customers_accept_offers: number;
  top_products: Array<{ name: string; quantity: number; revenue: number }>;
  inventory_units: number;
  inventory_value: number;
  products_active: number;
  low_stock: number;
  awaiting_transfer: number;
}

export interface CustomerRow {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  accepts_offers: boolean;
  has_password: boolean;
  created_at: string | null;
  last_login_at: string | null;
  orders: number;
  spent: number;
  last_order_at: string | null;
}

export interface VisitAnalytics {
  days: number;
  visits: number;
  pageviews: number;
  avg_visit_seconds: number;
  total_seconds: number;
  bounce_rate: number;
  daily: Array<{ date: string; visits: number; pageviews: number }>;
  top_pages: Array<{ path: string; views: number; avg_seconds: number }>;
  devices: { mobile: number; desktop: number };
  referrers: Array<{ host: string; visits: number }>;
  events: Array<{ name: string; label: string | null; count: number }>;
  orders_by_service: Array<{ service: OrderService; orders: number }>;
  bemovil_by_category: Array<{ category: string; orders: number }>;
}

export interface ChannelsStatus {
  whatsapp: {
    configured: boolean;
    state: "disabled" | "unreachable" | "starting" | "qr" | "connected" | "reconnecting" | "logged_out";
    qr?: string | null;
    me?: { id: string; name: string | null } | null;
    since?: string;
  };
  sms: { configured: boolean };
}

export interface OutboxRow {
  id: number;
  channel: "whatsapp" | "sms";
  recipient: string;
  kind: string;
  status: "pending" | "sent" | "failed" | "skipped";
  attempts: number;
  last_error: string | null;
  created_at: string;
  sent_at: string | null;
}
