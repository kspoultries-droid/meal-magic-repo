import { tr } from "@/lib/i18n/tr";
import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Minus, Plus, Trash2, ShoppingBag, Package, Store, ReceiptText, ChevronLeft, Truck } from "lucide-react";
import { useCart, laneOf, type CartLane } from "@/contexts/CartContext";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { img } from "@/lib/imageUrl";

/** Clean marketplace-style cart: one shop header, list rows, add-more rail and a sticky checkout bar. */
const CartDrawer = () => {
  const { items: allItems, isOpen, setIsOpen, updateQuantity, removeItem, clearCart, addItem, selectedItems, selectedTotal, isSelected, setSelected } = useCart();
  const [confirmClear, setConfirmClear] = useState(false);
  const foodCount = allItems.filter((i) => laneOf(i) === "food").reduce((n, i) => n + i.quantity, 0);
  const shopCount = allItems.filter((i) => laneOf(i) === "shop").reduce((n, i) => n + i.quantity, 0);
  const selectedLane: CartLane | null = selectedItems[0] ? laneOf(selectedItems[0]) : null;
  const [lane, setLane] = useState<CartLane>("shop");
  useEffect(() => {
    if (!isOpen) return;
    setLane(selectedLane || (foodCount ? "food" : "shop"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
  const activeLane: CartLane = lane === "food" ? (foodCount ? "food" : "shop") : (shopCount ? "shop" : "food");
  const items = allItems.filter((i) => laneOf(i) === activeLane);
  const switchLane = (next: CartLane) => {
    setLane(next); setConfirmClear(false);
    setSelected(allItems.filter((i) => laneOf(i) !== next).map((i) => i.id), false);
    setSelected(allItems.filter((i) => laneOf(i) === next).map((i) => i.id), true);
  };
  const clearLane = () => items.forEach((i) => removeItem(i.id));
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [recommended, setRecommended] = useState<any[]>([]);
  const totalItems = selectedItems.reduce((n, i) => n + i.quantity, 0);
  const totalPrice = selectedTotal;
  const allOn = items.length > 0 && items.every((i) => selectedItems.some((s) => s.id === i.id));
  const go = (path: string) => { setIsOpen(false); navigate(path); };

  // Depend on a stable string key: `items` is a fresh array each render and would loop forever.
  const firstSourceId = items[0]?.source === "grocery" ? items[0]?.sourceId : undefined;
  const itemIdsKey = items.map((i) => i.menu_item_id).join(",");
  useEffect(() => {
    if (!isOpen || !firstSourceId) { setRecommended((r) => (r.length ? [] : r)); return; }
    const inCart = new Set(itemIdsKey.split(","));
    let alive = true;
    supabase.from("grocery_products").select("id,name,price,discount_price,wholesale_price,image_url,unit,weight,weight_kg,min_order_qty,variants")
      .eq("store_id", firstSourceId).eq("is_available", true).limit(8)
      .then(({ data }) => { if (alive) setRecommended((data || []).filter((p: any) => !inCart.has(p.id) && (!Array.isArray(p.variants) || p.variants.length === 0))); });
    return () => { alive = false; };
  }, [isOpen, firstSourceId, itemIdsKey]);

  // Bazar carts can hold several shops: show one package per shop.
  const groups = Array.from(new Set(items.map((i) => i.sourceId || i.restaurant))).map((key) => items.filter((i) => (i.sourceId || i.restaurant) === key));

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetContent className="top-0 bottom-auto flex h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] w-full flex-col gap-0 bg-muted/40 p-0 sm:max-w-md">
        <SheetHeader className="border-b bg-card px-4 py-3 text-start">
          <SheetTitle className="flex items-center gap-2 pe-8 text-base font-extrabold">
            <ShoppingBag className="size-5 text-primary" />
            {t("cart.title")}
            {totalItems > 0 && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{totalItems}</span>}
            <button type="button" onClick={() => go("/my-orders")} className="ms-auto flex items-center gap-1 text-xs font-semibold text-muted-foreground">
              <ReceiptText className="size-4" /> {t("common.orders")}
            </button>
          </SheetTitle>
        </SheetHeader>

        {foodCount > 0 && shopCount > 0 && (
          <div role="tablist" className="grid grid-cols-2 gap-2 border-b bg-card px-3 py-2">
            {([["food", tr("Food", "کھانا"), "🍔", foodCount], ["shop", tr("Bazar & Grocery", "بازار و گروسری"), "🛍️", shopCount]] as const).map(([k, l, ic, n]) => (
              <button key={k} type="button" role="tab" aria-selected={activeLane === k} onClick={() => switchLane(k)} className={`rounded-full border px-3 py-2 text-xs font-bold transition-colors ${activeLane === k ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground"}`}>
                {ic} {l} ({n})
              </button>
            ))}
          </div>
        )}
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
            <div className="mb-4 grid size-20 place-items-center rounded-full bg-card shadow-soft"><ShoppingBag className="size-9 text-muted-foreground" /></div>
            <p className="text-base font-bold">{t("cart.empty")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t("cart.startAdding")}</p>
            <div className="mt-6 grid w-full grid-cols-3 gap-2">
              {[{ p: "/", l: tr("Food", "کھانا"), i: "🍽️" }, { p: "/grocery", l: tr("Grocery", "گروسری"), i: "🛒" }, { p: "/wholesale", l: tr("Bazar", "بازار"), i: "🏬" }].map((x) => (
                <button key={x.p} type="button" onClick={() => go(x.p)} className="rounded-2xl border bg-card p-3 text-xs font-bold shadow-soft transition-transform active:scale-95">
                  <span className="mb-1 block text-2xl">{x.i}</span>{x.l}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto p-3">
              {groups.map((groupItems, gi) => (
              <section key={gi} className="overflow-hidden rounded-2xl border bg-card shadow-soft">
                <div className="flex items-center gap-2 border-b px-3 py-2.5">
                  <Checkbox aria-label={tr("Select shop", "دکان منتخب کریں")} checked={groupItems.every((i) => isSelected(i.id))} onCheckedChange={(v) => setSelected(groupItems.map((i) => i.id), v === true)} />
                  <Store className="size-4 text-primary" />
                  <p className="min-w-0 flex-1 truncate text-sm font-bold">{groups.length > 1 && <span className="me-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">{tr("Package", "پیکیج")} {gi + 1}</span>}{groupItems[0]?.restaurant}</p>
                  {gi === 0 && (confirmClear
                    ? <span className="flex items-center gap-2 text-xs font-semibold"><button type="button" onClick={() => { clearLane(); setConfirmClear(false); }} className="text-destructive">{tr("Yes, clear", "ہاں، خالی کریں")}</button><button type="button" onClick={() => setConfirmClear(false)} className="text-muted-foreground">{tr("No", "نہیں")}</button></span>
                    : <button type="button" onClick={() => setConfirmClear(true)} className="text-xs font-semibold text-muted-foreground hover:text-destructive">{t("cart.clear")}</button>)}
                </div>
                <ul className="divide-y">
                  {groupItems.map((item) => (
                    <li key={item.id} className={`flex gap-3 p-3 ${isSelected(item.id) ? "" : "opacity-60"}`}>
                      <Checkbox className="mt-7" aria-label={tr("Select item", "چیز منتخب کریں")} checked={isSelected(item.id)} onCheckedChange={(v) => setSelected([item.id], v === true)} />
                      <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-muted ring-1 ring-border">
                        {item.image ? <img src={img(item.image, 160)} alt={item.name} loading="lazy" className="size-full object-cover" /> : <Package className="m-auto mt-6 size-6 text-muted-foreground" />}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-start gap-2">
                          <p className="line-clamp-2 flex-1 text-sm font-semibold leading-snug">{item.name}</p>
                          <button type="button" aria-label={t("cart.remove")} onClick={() => removeItem(item.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="size-4" /></button>
                        </div>
                        {(item.weight || item.unit) && <span className="mt-0.5 w-fit rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{item.weight || item.unit}</span>}
                        {(item.variant_label || (item.options && item.options.length > 0)) && <p className="truncate text-[11px] text-muted-foreground">{item.variant_label || item.options?.map((o) => o.choice).join(" • ")}</p>}
                        <div className="mt-auto flex items-end justify-between pt-1.5">
                          <div>
                            <p className="text-sm font-extrabold">Rs {(item.price * item.quantity).toLocaleString()}</p>
                            {item.quantity > 1 && <p className="text-[10px] text-muted-foreground">Rs {item.price.toLocaleString()} × {item.quantity}</p>}
                          </div>
                          <div className="flex h-9 items-center rounded-full border bg-background shadow-soft">
                            <button type="button" aria-label={t("cart.decrease")} onClick={() => (item.quantity <= 1 ? removeItem(item.id) : updateQuantity(item.id, item.quantity - 1))} className="grid h-full w-9 place-items-center text-muted-foreground">{item.quantity <= 1 ? <Trash2 className="size-3.5" /> : <Minus className="size-3.5" />}</button>
                            <span className="w-7 text-center text-sm font-bold">{item.quantity}</span>
                            <button type="button" aria-label={t("cart.increase")} onClick={() => updateQuantity(item.id, item.quantity + 1)} className="grid h-full w-9 place-items-center rounded-full bg-primary text-primary-foreground"><Plus className="size-3.5" /></button>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
              ))}
              {groups.length > 1 && <p className="px-1 text-[11px] text-muted-foreground">{tr("Each shop sends its own parcel; pay each parcel when it arrives.", "ہر دکان اپنا پارسل الگ بھیجے گی؛ ہر پارسل کی رقم اس کے پہنچنے پر ادا کریں۔")}</p>}

              {recommended.length > 0 && (
                <section className="rounded-2xl border bg-card p-3 shadow-soft">
                  <p className="mb-2 text-sm font-bold">{t("cart.addMore")}</p>
                  <div className="scrollbar-hide flex gap-2 overflow-x-auto">
                    {recommended.map((p) => (
                      <div key={p.id} className="relative w-28 shrink-0 text-start">
                        <button type="button" aria-label={tr("Add", "شامل کریں")} onClick={() => addItem({ id: p.id, name: p.name, price: Number(items[0]?.bazar ? p.wholesale_price ?? p.discount_price ?? p.price : p.discount_price ?? p.price), image: p.image_url || "", restaurant: items[0]?.restaurant || "", source: "grocery", sourceId: items[0]?.sourceId, bazar: items[0]?.bazar, unit: p.unit, weight: p.weight, weight_kg: p.weight_kg, quantity: Math.max(1, Number(p.min_order_qty) || 1) })} className="absolute end-1.5 top-[4.6rem] z-10 grid size-8 place-items-center rounded-full bg-primary text-primary-foreground shadow-elegant active:scale-90"><Plus className="size-4" /></button>
                        <button type="button" onClick={() => go(`/product/${p.id}`)} className="block w-full text-start">
                        <div className="h-28 overflow-hidden rounded-xl bg-muted">{p.image_url ? <img src={img(p.image_url, 200)} alt={p.name} loading="lazy" className="size-full object-cover" /> : <Package className="m-auto mt-8 size-6 text-muted-foreground" />}</div>
                        <p dir="auto" className="mt-1 line-clamp-2 break-words text-[11px] font-medium">{p.name}</p>
                        <p className="text-xs font-bold">Rs {items[0]?.bazar ? p.wholesale_price ?? p.discount_price ?? p.price : p.discount_price ?? p.price}</p>
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-2 rounded-2xl border bg-card p-3 text-sm shadow-soft">
                <p className="flex items-center gap-1.5 font-bold"><ReceiptText className="size-4 text-primary" />{tr("Bill summary", "بل کی تفصیل")}</p>
                <div className="flex justify-between"><span className="text-muted-foreground">{t("cart.subtotal")} ({totalItems})</span><span className="font-semibold">Rs {totalPrice.toLocaleString()}</span></div>
                <div className="flex justify-between"><span className="flex items-center gap-1 text-muted-foreground"><Truck className="size-3.5" />{t("common.delivery")}</span><span className="text-xs text-muted-foreground">{t("cart.deliveryAtCheckout")}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">{t("cart.voucher")}</span><span className="text-xs text-muted-foreground">{t("cart.voucherAtCheckout")}</span></div>
              </section>
            </div>

            <div className="flex items-center gap-3 border-t bg-card/95 px-4 py-3 shadow-elegant backdrop-blur">
              <label className="flex shrink-0 flex-col items-center gap-1 text-[10px] font-semibold text-muted-foreground">
                <Checkbox checked={allOn} onCheckedChange={(v) => setSelected(items.map((i) => i.id), v === true)} />{tr("All", "سب")}
              </label>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">{t("cart.grandTotal")}</p>
                <p className="text-lg font-extrabold text-primary">Rs {totalPrice.toLocaleString()}</p>
              </div>
              <Button className="ms-auto h-12 flex-1 rounded-2xl bg-gradient-primary text-sm font-extrabold shadow-elegant" disabled={selectedItems.length === 0} onClick={() => go("/checkout")}>
                {t("cart.checkout")} ({totalItems}) <ChevronLeft className="size-4 ltr:rotate-180" />
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default CartDrawer;
