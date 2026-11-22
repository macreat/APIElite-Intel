import { z } from "zod";

/**
 * Message types exchanged with the commerce backend over /agent/ws.
 * See openspec/changes/elite-commerce-mvp/design.md "WebSocket Protocols".
 */

export const HelloMessageSchema = z.object({
  type: z.literal("hello"),
  token: z.string(),
  agent_version: z.string(),
});
export type HelloMessage = z.infer<typeof HelloMessageSchema>;

export const WelcomeMessageSchema = z.object({
  type: z.literal("welcome"),
  device_id: z.string(),
  heartbeat_interval_s: z.number(),
});
export type WelcomeMessage = z.infer<typeof WelcomeMessageSchema>;

export const ServiceTypeSchema = z.enum(["topup", "print", "catalog", "bemovil"]);
export type ServiceType = z.infer<typeof ServiceTypeSchema>;

export const OrderDispatchMessageSchema = z.object({
  type: z.literal("order.dispatch"),
  order_id: z.string(),
  service: ServiceTypeSchema,
  payload: z.record(z.unknown()),
  idempotency_key: z.string(),
  issued_at: z.string(),
});
export type OrderDispatchMessage = z.infer<typeof OrderDispatchMessageSchema>;

export const OrderAckMessageSchema = z.object({
  type: z.literal("order.ack"),
  order_id: z.string(),
  idempotency_key: z.string(),
});
export type OrderAckMessage = z.infer<typeof OrderAckMessageSchema>;

export const HeartbeatMessageSchema = z.object({
  type: z.literal("heartbeat"),
  at: z.string(),
});
export type HeartbeatMessage = z.infer<typeof HeartbeatMessageSchema>;

export const OrderResultStatusSchema = z.enum(["COMPLETED", "READY_FOR_PICKUP", "FAILED"]);
export type OrderResultStatus = z.infer<typeof OrderResultStatusSchema>;

export const OrderResultMessageSchema = z.object({
  type: z.literal("order.result"),
  result_id: z.string(),
  order_id: z.string(),
  status: OrderResultStatusSchema,
  reason: z.string().nullable(),
  operator_confirmed: z.literal(true),
});
export type OrderResultMessage = z.infer<typeof OrderResultMessageSchema>;

export const OrderResultAcceptedMessageSchema = z.object({
  type: z.literal("order.result.accepted"),
  result_id: z.string(),
  order_id: z.string(),
});
export type OrderResultAcceptedMessage = z.infer<typeof OrderResultAcceptedMessageSchema>;

export const ErrorMessageSchema = z.object({
  type: z.literal("error"),
  code: z.string(),
  message: z.string(),
});
export type ErrorMessage = z.infer<typeof ErrorMessageSchema>;

/** Messages the agent can receive from the server. */
export const ServerMessageSchema = z.discriminatedUnion("type", [
  WelcomeMessageSchema,
  OrderDispatchMessageSchema,
  OrderResultAcceptedMessageSchema,
  ErrorMessageSchema,
]);
export type ServerMessage = z.infer<typeof ServerMessageSchema>;

/** Messages the agent can send to the server. */
export type ClientMessage = HelloMessage | OrderAckMessage | HeartbeatMessage | OrderResultMessage;

// --- Dispatch payload shapes (design.md: "Dispatch payloads") ---

export const TopupPayloadSchema = z.object({
  operator: z.string(),
  operator_name: z.string().optional(),
  phone: z.string(),
  plan_id: z.string().optional(),
  plan_name: z.string().optional(),
  amount_cop: z.number().optional(),
});
export type TopupPayload = z.infer<typeof TopupPayloadSchema>;

export const PrintFileSchema = z.object({
  file_id: z.string(),
  filename: z.string(),
  download_url: z.string(),
  copies: z.number().optional(),
  page_range: z.string().optional(),
  color: z.boolean().optional(),
  size: z.string().optional(),
  duplex: z.boolean().optional(),
  print_type: z.enum(["laser", "normal", "photo"]).optional(),
  paper: z.enum(["bond", "opalina"]).optional(),
});
export type PrintFile = z.infer<typeof PrintFileSchema>;

export const PrintPayloadSchema = z.object({
  pickup_code: z.string().optional(),
  files: z.array(PrintFileSchema),
});
export type PrintPayload = z.infer<typeof PrintPayloadSchema>;

export const CatalogItemSchema = z.object({
  sku: z.string(),
  name: z.string(),
  quantity: z.number(),
});
export type CatalogItem = z.infer<typeof CatalogItemSchema>;

export const CatalogPayloadSchema = z.object({
  pickup_code: z.string().optional(),
  items: z.array(CatalogItemSchema),
});
export type CatalogPayload = z.infer<typeof CatalogPayloadSchema>;

export const BemovilPayloadSchema = z.object({
  category_id: z.string(),
  category_name: z.string(),
  product_id: z.string(),
  product_name: z.string(),
  reference: z.string().nullable().optional(),
  details: z.string().nullable().optional(),
  price_mode: z.string().optional(),
  amount_cop: z.number().optional(),
  customer_phone: z.string().nullable().optional(),
});
export type BemovilPayload = z.infer<typeof BemovilPayloadSchema>;

export function parseBemovilPayload(payload: unknown): BemovilPayload {
  return BemovilPayloadSchema.parse(payload);
}

export function parseTopupPayload(payload: unknown): TopupPayload {
  return TopupPayloadSchema.parse(payload);
}

export function parsePrintPayload(payload: unknown): PrintPayload {
  return PrintPayloadSchema.parse(payload);
}

export function parseCatalogPayload(payload: unknown): CatalogPayload {
  return CatalogPayloadSchema.parse(payload);
}
