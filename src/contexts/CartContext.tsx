import React, { createContext, useContext, useState, useCallback, useRef, useLayoutEffect, useEffect } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { rememberShopping, SHOPPING_LOGIN_EVENT } from "@/lib/shoppingAccess";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { tr } from "@/lib/i18n/tr";

export interface CartItemOption {
  group_id: string;
  group: string;
  choice_id: string;
  choice: string;
  price_delta: number;
}

export interface CartVoucher {
  code: string;
  discount: number;
}

export interface CartItem {
  id: string; // composite line id: menu_item_id[|variant_id][|choice_ids]
  menu_item_id: string;
  name: string;
  restaurant: string;
  price: number; // unit price (after variant + options)
  quantity: number;
  image: string;
  source?: "restaurant" | "grocery";
  sourceId?: string;
  /** Bazar (wholesale) lines may combine shops; each shop becomes its own package at checkout. */
  bazar?: boolean;
  weight_kg?: number | null;
  weight?: string | null;
  unit?: string | null;
  variant_id?: string | null;
  variant_label?: string | null;
  option_ids?: string[];
  options?: CartItemOption[];
  line_type?: "main" | "addon";
  choice_id?: string | null;
  /** Customer kitchen instruction for this dish (e.g. no mayo); sent inside order notes. */
  note?: string | null;
}

export type AddItemInput = Omit<CartItem, "quantity" | "id" | "menu_item_id"> & {
  id?: string;
  menu_item_id?: string;
  quantity?: number;
};

interface CartContextType {
  items: CartItem[];
  addItem: (item: AddItemInput) => boolean;
  addItems: (items: AddItemInput[], onAdded?: () => void) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  /** Daraz-style selection: only ticked lines go to checkout; the rest stay in the cart. */
  selectedItems: CartItem[];
  selectedTotal: number;
  isSelected: (id: string) => boolean;
  setSelected: (ids: string[], on: boolean) => void;
  clearSelected: () => void;
  totalItems: number;
  totalPrice: number;
  voucher: CartVoucher | null;
  setVoucher: (voucher: CartVoucher | null) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

export type CartLane = "food" | "shop";
/** Food (instant restaurant) and shop (grocery + Bazar) are independent carts that never wipe each other. */
export const laneOf = (item: Pick<CartItem, "source">): CartLane => ((item.source || "restaurant") === "restaurant" ? "food" : "shop");

const CartContext = createContext<CartContextType | undefined>(undefined);

export const buildLineId = (item: AddItemInput) => {
  const opts = [...(item.option_ids || [])].sort().join(",");
  const mid = item.menu_item_id || item.id || "";
  return [mid, item.line_type || "main", item.variant_id || "", item.choice_id || "", opts].join("|");
};

const cartKey = (uid: string) => `easylife:cart:${uid}`;
// Account-scoped convenience copy so a refresh/app restart keeps the cart; prices stay server-validated at checkout.
const readStoredCart = (uid?: string): CartItem[] => {
  if (!uid) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(cartKey(uid)) || "[]");
    return Array.isArray(raw) ? raw.filter((i) => i && typeof i.id === "string" && Number(i.quantity) > 0) : [];
  } catch { return []; }
};
// A restored cart ticks only the lane of the most recently added line, so checkout never gets mixed lanes.
export const restoredDeselection = (items: CartItem[]): Set<string> => {
  const last = items[items.length - 1];
  return new Set(last ? items.filter((i) => laneOf(i) !== laneOf(last)).map((i) => i.id) : []);
};

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const account = useRef(user?.id);
  const [items, setItems] = useState<CartItem[]>(() => readStoredCart(user?.id));
  const itemsRef = useRef<CartItem[]>(items);
  itemsRef.current = items;
  const [pendingSwap, setPendingSwap] = useState<{ items: AddItemInput[]; accountId: string; from: string; onAdded?: () => void } | null>(null);
  const [voucher, setVoucher] = useState<CartVoucher | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [deselected, setDeselected] = useState<Set<string>>(() => restoredDeselection(itemsRef.current));
  const selectLines = useCallback((ids: string[]) => {
    setDeselected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
  }, []);
  // Checkout only ever receives one lane: ticking food unticks shop lines and vice versa.
  const focusLane = useCallback((lane: CartLane) => {
    const others = itemsRef.current.filter((v) => laneOf(v) !== lane).map((v) => v.id);
    if (others.length) setDeselected((prev) => { const n = new Set(prev); others.forEach((id) => n.add(id)); return n; });
  }, []);
  useLayoutEffect(() => {
    if (account.current !== user?.id) {
      const restored = readStoredCart(user?.id);
      itemsRef.current = restored;
      setPendingSwap(null); setItems(restored); setVoucher(null); setIsOpen(false); setDeselected(restoredDeselection(restored));
      account.current = user?.id;
    }
  }, [user?.id]);
  useEffect(() => {
    if (account.current !== user?.id || !user?.id) return;
    try {
      if (items.length) localStorage.setItem(cartKey(user.id), JSON.stringify(items.slice(0, 100)));
      else localStorage.removeItem(cartKey(user.id));
    } catch { /* storage unavailable */ }
  }, [items, user?.id]);

  const mergeItems = useCallback((previous: CartItem[], rawItems: AddItemInput[]) => {
    let next = [...previous];
    for (const raw of rawItems) {
      const menuItemId = raw.menu_item_id || raw.id || "";
      const lineId = buildLineId({ ...raw, menu_item_id: menuItemId });
      const qty = raw.quantity ?? 1;
      const item: CartItem = {
        ...raw,
        menu_item_id: menuItemId,
        id: lineId,
        quantity: qty,
        option_ids: raw.option_ids || [],
        options: raw.options || [],
      };
      const first = next.find((v) => laneOf(v) === laneOf(item));
      if (first) {
        const sameSource = (first.source || "restaurant") === (item.source || "restaurant");
        const sameShop = (first.sourceId || first.restaurant) === (item.sourceId || item.restaurant);
        const bothBazar = sameSource && Boolean(first.bazar) && Boolean(item.bazar);
        if ((!sameSource || !sameShop) && !bothBazar) next = next.filter((v) => laneOf(v) !== laneOf(item));
      }
      const existing = next.find((value) => value.id === lineId);
      next = existing
        ? next.map((value) => value.id === lineId ? { ...value, quantity: value.quantity + qty } : value)
        : [...next, item];
    }
    return next;
  }, []);

  const applyAddition = useCallback((rawItems: AddItemInput[], replace = false) => {
    const first = rawItems[0];
    if (!first) return;
    const lane = laneOf(first);
    const previous = replace ? itemsRef.current.filter(v => laneOf(v) !== lane) : itemsRef.current;
    const next = mergeItems(previous, rawItems);
    itemsRef.current = next;
    setItems(next);
    if (replace) setVoucher(null);
    setDeselected(previous => {
      const result = replace ? new Set<string>() : new Set(previous);
      rawItems.forEach(item => result.delete(buildLineId(item)));
      next.filter(item => laneOf(item) !== lane).forEach(item => result.add(item.id));
      return result;
    });
    toast.success(tr("Added to cart", "کارٹ میں شامل ہو گیا"), { id: "cart-add", duration: 1500 });
  }, [mergeItems]);

  const requestAddition = useCallback((rawItems: AddItemInput[], onAdded?: () => void): boolean => {
    if (!user) {
      rememberShopping(rawItems);
      window.dispatchEvent(new CustomEvent(SHOPPING_LOGIN_EVENT));
      return false;
    }
    const valid = rawItems.filter(item => (item.quantity ?? 1) > 0);
    const first = valid[0];
    if (!first) return false;
    const compatible = (a: AddItemInput, b: AddItemInput) =>
      laneOf(a) === laneOf(b) && ((a.sourceId || a.restaurant) === (b.sourceId || b.restaurant) || (!!a.bazar && !!b.bazar));
    if (!valid.every(item => compatible(first, item))) {
      toast.warning(tr("Choose items from one restaurant or shop", "ایک ریسٹورنٹ یا دکان کی اشیاء منتخب کریں"));
      return false;
    }
    const existing = itemsRef.current.filter(item => laneOf(item) === laneOf(first));
    if (existing.some(item => !compatible(first, item))) {
      setPendingSwap({ items: valid, accountId: user.id, from: existing[0]?.restaurant || "", onAdded });
      return false;
    }
    applyAddition(valid);
    onAdded?.();
    return true;
  }, [user?.id, applyAddition]);
  const addItem = useCallback((item: AddItemInput) => requestAddition([item]), [requestAddition]);
  const addItems = useCallback((items: AddItemInput[], onAdded?: () => void) => { requestAddition(items, onAdded); }, [requestAddition]);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    selectLines([id]);
  }, [selectLines]);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.id !== id));
      selectLines([id]);
    } else {
      setItems((prev) => prev.map((i) => i.id === id ? { ...i, quantity } : i));
    }
  }, [selectLines]);

  const clearCart = useCallback(() => {
    setPendingSwap(null);
    setItems([]);
    setDeselected(new Set());
    setVoucher(null);
  }, []);

  const isSelected = useCallback((id: string) => !deselected.has(id), [deselected]);
  const setSelected = useCallback((ids: string[], on: boolean) => {
    setDeselected((prev) => { const n = new Set(prev); ids.forEach((id) => (on ? n.delete(id) : n.add(id))); return n; });
  }, []);
  const selectedItems = items.filter((i) => !deselected.has(i.id));
  const selectedTotal = selectedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const clearSelected = useCallback(() => {
    setItems((prev) => prev.filter((i) => deselected.has(i.id)));
    setVoucher(null);
  }, [deselected]);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPrice = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return (
    <CartContext.Provider value={{ items, addItem, addItems, removeItem, updateQuantity, clearCart, selectedItems, selectedTotal, isSelected, setSelected, clearSelected, totalItems, totalPrice, voucher, setVoucher, isOpen, setIsOpen }}>
      {children}
      <AlertDialog open={!!pendingSwap} onOpenChange={open => { if (!open) setPendingSwap(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{tr("Start a new order?", "نیا آرڈر شروع کریں؟")}</AlertDialogTitle>
          <AlertDialogDescription>{tr(`Your cart has items from ${pendingSwap?.from}. Replace them with items from ${pendingSwap?.items[0]?.restaurant}?`, `آپ کے کارٹ میں «${pendingSwap?.from}» کی اشیاء ہیں۔ انہیں ہٹا کر «${pendingSwap?.items[0]?.restaurant}» کی اشیاء شامل کریں؟`)}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{tr("Keep current order", "موجودہ آرڈر برقرار رکھیں")}</AlertDialogCancel><AlertDialogAction onClick={() => {
            if (!pendingSwap || pendingSwap.accountId !== user?.id) return;
            applyAddition(pendingSwap.items, true);
            pendingSwap.onAdded?.();
            setPendingSwap(null);
          }}>{tr("Start new order", "نیا آرڈر شروع کریں")}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
};
