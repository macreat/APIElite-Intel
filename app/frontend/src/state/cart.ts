export interface CartItem {
  productId: number;
  name: string;
  unitPriceCop: number;
  quantity: number;
}

export interface CartState {
  items: CartItem[];
}

export type CartAction =
  | { type: "add"; item: { productId: number; name: string; unitPriceCop: number }; quantity?: number }
  | { type: "setQuantity"; productId: number; quantity: number }
  | { type: "remove"; productId: number }
  | { type: "clear" };

export const emptyCart: CartState = { items: [] };

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "add": {
      const quantity = action.quantity ?? 1;
      const existing = state.items.find((item) => item.productId === action.item.productId);
      if (existing) {
        return {
          items: state.items.map((item) =>
            item.productId === action.item.productId
              ? { ...item, quantity: item.quantity + quantity }
              : item,
          ),
        };
      }
      return { items: [...state.items, { ...action.item, quantity }] };
    }
    case "setQuantity": {
      if (action.quantity <= 0) {
        return { items: state.items.filter((item) => item.productId !== action.productId) };
      }
      return {
        items: state.items.map((item) =>
          item.productId === action.productId ? { ...item, quantity: action.quantity } : item,
        ),
      };
    }
    case "remove":
      return { items: state.items.filter((item) => item.productId !== action.productId) };
    case "clear":
      return emptyCart;
    default:
      return state;
  }
}

export function cartTotal(state: CartState): number {
  return state.items.reduce((sum, item) => sum + item.unitPriceCop * item.quantity, 0);
}

export function cartCount(state: CartState): number {
  return state.items.reduce((sum, item) => sum + item.quantity, 0);
}
