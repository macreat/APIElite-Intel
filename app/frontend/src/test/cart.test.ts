import { describe, expect, it } from "vitest";
import { cartCount, cartReducer, cartTotal, emptyCart } from "../state/cart";

const item = { productId: 1, name: "Cuaderno", unitPriceCop: 5000 };

describe("cartReducer", () => {
  it("adds a new item with quantity 1 by default", () => {
    const state = cartReducer(emptyCart, { type: "add", item });
    expect(state.items).toEqual([{ ...item, quantity: 1 }]);
  });

  it("increments quantity when the same product is added again", () => {
    let state = cartReducer(emptyCart, { type: "add", item });
    state = cartReducer(state, { type: "add", item, quantity: 2 });
    expect(state.items[0].quantity).toBe(3);
  });

  it("sets an explicit quantity", () => {
    let state = cartReducer(emptyCart, { type: "add", item });
    state = cartReducer(state, { type: "setQuantity", productId: item.productId, quantity: 5 });
    expect(state.items[0].quantity).toBe(5);
  });

  it("removes the item when quantity is set to zero or less", () => {
    let state = cartReducer(emptyCart, { type: "add", item });
    state = cartReducer(state, { type: "setQuantity", productId: item.productId, quantity: 0 });
    expect(state.items).toHaveLength(0);
  });

  it("removes an item explicitly", () => {
    let state = cartReducer(emptyCart, { type: "add", item });
    state = cartReducer(state, { type: "remove", productId: item.productId });
    expect(state.items).toHaveLength(0);
  });

  it("clears the cart", () => {
    let state = cartReducer(emptyCart, { type: "add", item });
    state = cartReducer(state, { type: "clear" });
    expect(state).toEqual(emptyCart);
  });
});

describe("cartTotal and cartCount", () => {
  it("computes total price and item count across products", () => {
    let state = cartReducer(emptyCart, { type: "add", item, quantity: 2 });
    state = cartReducer(state, { type: "add", item: { productId: 2, name: "Lápiz", unitPriceCop: 1000 }, quantity: 3 });
    expect(cartTotal(state)).toBe(2 * 5000 + 3 * 1000);
    expect(cartCount(state)).toBe(5);
  });
});
