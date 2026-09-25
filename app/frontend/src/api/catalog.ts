import { apiGet, apiPostIdempotent } from "./client";
import type { CartCheckoutPayload, Category, CreateOrderResponse, Product, ProductListResponse } from "./types";

export function listCategories(): Promise<Category[]> {
  return apiGet<Category[]>("/categories");
}

export interface ProductListParams {
  q?: string;
  category?: string;
  inStock?: boolean;
  page?: number;
  pageSize?: number;
}

export function listProducts(params: ProductListParams = {}): Promise<ProductListResponse> {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.category) search.set("category", params.category);
  if (params.inStock) search.set("in_stock", "true");
  if (params.page) search.set("page", String(params.page));
  if (params.pageSize) search.set("page_size", String(params.pageSize));
  const query = search.toString();
  return apiGet<ProductListResponse>(`/products${query ? `?${query}` : ""}`);
}

export function getProduct(id: string | number): Promise<Product> {
  return apiGet<Product>(`/products/${id}`);
}

export function checkoutCart(payload: CartCheckoutPayload, formId = "cart-checkout"): Promise<CreateOrderResponse> {
  return apiPostIdempotent<CreateOrderResponse>("/cart/checkout", payload, formId);
}
