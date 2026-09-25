import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from "react";
import { cartReducer, cartTotal, cartCount, emptyCart, type CartState, type CartAction } from "./cart";
import { readJSON, writeJSON } from "../lib/storage";

const CART_KEY = "elite:cart";

interface CartContextValue {
  state: CartState;
  dispatch: (action: CartAction) => void;
  total: number;
  count: number;
}

const CartContext = createContext<CartContextValue | null>(null);

function loadInitialCart(): CartState {
  return readJSON<CartState>("local", CART_KEY) ?? emptyCart;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, undefined, loadInitialCart);

  useEffect(() => {
    writeJSON("local", CART_KEY, state);
  }, [state]);

  const value = useMemo<CartContextValue>(
    () => ({ state, dispatch, total: cartTotal(state), count: cartCount(state) }),
    [state],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
