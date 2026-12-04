import { createSlice } from "@reduxjs/toolkit";

const CART_STORAGE_KEY = "rms_customer_cart_v1";
const PROFILE_STORAGE_KEY = "rms_customer_profile_v1";

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

const initialState = {
  itemsByToken: loadJson(CART_STORAGE_KEY, {}),
  profile: loadJson(PROFILE_STORAGE_KEY, { name: "", phone: "" }),
};

const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    addCartItem(state, action) {
      const { token, item } = action.payload || {};
      if (!token || !item) return;
      const custKey = JSON.stringify(item.customizations ?? []);
      const cartKey = `${item.menuItemId}::${item.variantName || ""}::${custKey}::${item.notes || ""}`;
      const list = state.itemsByToken[token] ?? [];
      const existing = list.find((it) => it.cartKey === cartKey);
      if (existing) {
        existing.quantity += item.quantity || 1;
      } else {
        list.push({ ...item, cartKey });
      }
      state.itemsByToken[token] = list;
      saveJson(CART_STORAGE_KEY, state.itemsByToken);
    },
    updateCartItemQty(state, action) {
      const { token, cartKey, quantity } = action.payload || {};
      if (!token || !cartKey) return;
      const list = state.itemsByToken[token] ?? [];
      if (quantity <= 0) {
        state.itemsByToken[token] = list.filter((it) => it.cartKey !== cartKey);
      } else {
        state.itemsByToken[token] = list.map((it) =>
          it.cartKey === cartKey ? { ...it, quantity } : it,
        );
      }
      saveJson(CART_STORAGE_KEY, state.itemsByToken);
    },
    clearCartForToken(state, action) {
      const token = action.payload;
      if (!token) return;
      delete state.itemsByToken[token];
      saveJson(CART_STORAGE_KEY, state.itemsByToken);
    },
    saveCustomerProfile(state, action) {
      const { name = "", phone = "" } = action.payload || {};
      state.profile = {
        name: String(name).trim(),
        phone: String(phone).trim(),
      };
      saveJson(PROFILE_STORAGE_KEY, state.profile);
    },
  },
});

export const {
  addCartItem,
  updateCartItemQty,
  clearCartForToken,
  saveCustomerProfile,
} = cartSlice.actions;

export default cartSlice.reducer;
