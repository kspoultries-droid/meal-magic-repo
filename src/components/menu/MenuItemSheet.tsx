import { dropUnpricedChoices } from "@/components/menu/MenuOptionsEditor";
import { img } from "@/lib/imageUrl";
import { useEffect, useMemo, useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart, type AddItemInput, type CartItemOption } from "@/contexts/CartContext";
import { toast } from "sonner";
import { tr } from "@/lib/i18n/tr";

export interface MenuVariant {
  id: string;
  label: string;
  price: number;
}

export interface MenuChoice {
  id: string;
  label: string;
  price_delta: number;
}

export interface MenuOptionGroup {
  id: string;
  name: string;
  min: number;
  max: number;
  choices: MenuChoice[];
}

export interface MenuItemLike {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  image_url?: string | null;
  variants?: MenuVariant[] | null;
  option_groups?: MenuOptionGroup[] | null;
}

interface Props {
  item: MenuItemLike | null;
  restaurant: { id: string; name: string; image_url?: string | null } | null;
  onClose: () => void;
  companions?: MenuItemLike[];
}

// Always show the item's own (base) price as the first choice, so the main
// item never disappears behind its variants.
export const withBaseVariant = (item: MenuItemLike | null): MenuVariant[] => {
  const raw = ((item?.variants || []) as MenuVariant[]).filter((v) => v && v.label);
  if (!item || raw.length === 0) return [];
  // A lone generic option at the base price (e.g. AI "portion") adds no choice — hide it.
  if (raw.length === 1 && Number(raw[0].price) === Number(item.price)) return [];
  // Cheapest first, so the preselected size matches the "From Rs" price on the card.
  const byPrice = (list: MenuVariant[]) => [...list].sort((a, b) => Number(a.price) - Number(b.price));
  if (raw.some((v) => v.id === "base" || v.id === "__base")) return byPrice(raw);
  if (!item.price || item.price <= 0) return byPrice(raw);
  return byPrice([{ id: "__base", label: "بنیادی", price: Number(item.price) }, ...raw]);
};

const MenuItemSheet = ({ item, restaurant, onClose, companions = [] }: Props) => {
  const { addItems, items: cartItems, removeItem } = useCart();
  const variants = withBaseVariant(item);
  const groups = ((item?.option_groups || []) as MenuOptionGroup[]).map(g => { const choices = dropUnpricedChoices(g.choices || []); return { ...g, choices }; }).filter(g => g.choices.length > 0);

  const [variantQty, setVariantQty] = useState<Record<string, number>>({});
  const [choiceQty, setChoiceQty] = useState<Record<string, number>>({});
  const [companionQty, setCompanionQty] = useState<Record<string, number>>({});
  const [baseQty, setBaseQty] = useState(1);
  const [note, setNote] = useState("");

  // Reset when item changes
  useEffect(() => {
    if (item) {
      const availableVariants = withBaseVariant(item);
      setVariantQty(availableVariants.length > 0 && availableVariants[0] ? { [availableVariants[0].id]: 1 } : {});
      setChoiceQty({});
      setCompanionQty({});
      setBaseQty(1);
      setNote("");
    }
  }, [item?.id]);

  const total = useMemo(() => {
    if (!item) return 0;
    const mains = variants.length > 0
      ? variants.reduce((sum, variant) => sum + Number(variant.price) * (variantQty[variant.id] || 0), 0)
      : Number(item.price) * baseQty;
    const extras = groups.reduce((sum, group) => sum + group.choices.reduce((groupSum, choice) => groupSum + Number(choice.price_delta || 0) * (choiceQty[choice.id] || 0), 0), 0);
    return mains + extras + companions.reduce((sum, entry) => sum + entry.price * (companionQty[entry.id] || 0), 0);
  }, [baseQty, choiceQty, groups, item?.price, variantQty, variants, companions, companionQty]);

  if (!item || !restaurant) return null;
  const inCart = cartItems.filter(line => line.menu_item_id === item.id && line.sourceId === restaurant.id);
  const inCartQty = inCart.filter(line => line.line_type !== "addon").reduce((sum, line) => sum + line.quantity, 0);
  const removeFromCart = () => { inCart.forEach(line => removeItem(line.id)); toast.success(tr("Removed from cart", "کارٹ سے ہٹا دیا گیا")); onClose(); };
  const portionLabel = (v: MenuVariant) => v.id === "__base" || /^\d+$/.test(String(v.label).trim()) ? tr("Regular", "ریگولر") : v.label;
  const startPrice = variants.length ? Math.min(...variants.map(v => Number(v.price))) : Number(item.price);

  const handleAdd = () => {
    const selectedMainQty = variants.length > 0
      ? Object.values(variantQty).reduce((sum, value) => sum + value, 0)
      : baseQty;
    if (selectedMainQty < 1) { toast.error(tr("Select at least one portion", "کم از کم ایک سائز منتخب کریں")); return; }

    for (const g of groups) {
      const count = g.choices.reduce((sum, choice) => sum + (choiceQty[choice.id] || 0), 0);
      if (count < g.min) { toast.error(tr(`Select at least ${g.min} in "${g.name}"`, `"${g.name}" میں کم از کم ${g.min} منتخب کریں`)); return; }
      if (count > g.max) { toast.error(tr(`Select at most ${g.max} in "${g.name}"`, `"${g.name}" میں زیادہ سے زیادہ ${g.max} چن سکتے ہیں`)); return; }
    }

    const cleanNote = note.trim().slice(0, 300) || null;
    const common = { menu_item_id: item.id, restaurant: restaurant.name, image: item.image_url || restaurant.image_url || "", source: "restaurant" as const, sourceId: restaurant.id };
    const lines: AddItemInput[] = [];
    if (variants.length > 0) {
      variants.forEach((variant) => {
        const quantity = variantQty[variant.id] || 0;
        if (quantity < 1) return;
        const isSyntheticBase = variant.id === "__base";
        lines.push({ ...common, name: `${item.name} — ${variant.label}`, price: Number(variant.price), variant_id: isSyntheticBase ? null : variant.id, variant_label: variant.label, line_type: "main", note: cleanNote, quantity });
      });
    } else {
      lines.push({ ...common, name: item.name, price: Number(item.price), line_type: "main", note: cleanNote, quantity: baseQty });
    }
    groups.forEach((group) => group.choices.forEach((choice) => {
      const quantity = choiceQty[choice.id] || 0;
      if (quantity < 1) return;
      const option: CartItemOption = { group_id: group.id, group: group.name, choice_id: choice.id, choice: choice.label, price_delta: Number(choice.price_delta || 0) };
      lines.push({ ...common, name: choice.label, price: Number(choice.price_delta || 0), line_type: "addon", choice_id: choice.id, options: [option], quantity });
    }));
    companions.filter(entry => companionQty[entry.id] > 0).forEach(entry => lines.push({ ...common, menu_item_id: entry.id, name: entry.name, price: entry.price, image: entry.image_url || "", line_type: "main", quantity: companionQty[entry.id] }));
    addItems(lines, onClose);
  };

  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="min-h-[65dvh] max-h-[90dvh] sm:inset-x-auto sm:left-1/2 sm:w-full sm:max-w-xl sm:-translate-x-1/2 p-0 rounded-t-lg flex flex-col">
        <SheetHeader className="p-0">
          {item.image_url && (
            <img src={img(item.image_url, 640)} alt={item.name} className="w-full h-40 object-cover rounded-t-lg" />
          )}
          <div className="px-5 pt-3">
            <SheetTitle dir="auto" className="text-start text-lg font-extrabold">{item.name}</SheetTitle>
            <p className="text-start text-base font-extrabold text-primary">{variants.length ? tr("From ", "سے ") : ""}Rs {startPrice}</p>
            {inCartQty > 0 && <p className="mt-1 text-start text-xs font-semibold text-primary">{tr(`${inCartQty} already in cart`, `${inCartQty} پہلے سے کارٹ میں`)}</p>}
            {item.description && <p dir="auto" className="text-xs text-muted-foreground text-start mt-1">{item.description}</p>}
          </div>
        </SheetHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
          {variants.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-bold">{tr("Size / portion", "سائز / وزن")}</h3>
                <span className="text-[10px] font-bold text-primary">{tr("Required", "لازمی")}</span>
              </div>
              <RadioGroup value={Object.keys(variantQty).find(id => variantQty[id] > 0) || ""} onValueChange={id => setVariantQty({ [id]: baseQty })}>
                {variants.map(v => <label htmlFor={`portion-${v.id}`} key={v.id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                  <span className="flex items-center gap-3"><RadioGroupItem id={`portion-${v.id}`} aria-label={portionLabel(v)} value={v.id} /><span className="text-sm font-semibold">{portionLabel(v)}</span></span><span className="text-sm font-bold text-primary">Rs {v.price}</span>
                </label>)}
              </RadioGroup>
            </section>
          )}

          {groups.map((g) => (
            <section key={g.id}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-bold">{g.name}</h3>
                <span className="text-[10px] font-bold text-muted-foreground">
                  {g.min > 0 ? `${tr("Required", "لازمی")} • ${g.min === g.max ? g.min : `${g.min}-${g.max}`}` : g.max === 1 ? tr("Optional", "اختیاری") : tr(`Up to ${g.max}`, `زیادہ سے زیادہ ${g.max}`)}
                </span>
              </div>
              <div className="space-y-2">
                {g.choices.map((c) => {
                  const quantity = choiceQty[c.id] || 0;
                  return (
                    <div key={c.id} className={`flex items-center justify-between gap-3 p-3 border-2 rounded-lg transition-all ${quantity > 0 ? "border-primary bg-primary/5" : "border-border"}`}>
                      <div className="min-w-0 break-words">
                        <span className="text-sm font-semibold">{c.label}</span>
                        <p className="text-xs font-bold text-primary">{Number(c.price_delta) === 0 ? tr("No extra charge", "بغیر اضافی قیمت") : `Rs ${c.price_delta}`}</p>
                      </div>
                      {g.max > 1 ? <div className="flex shrink-0 items-center gap-1">
                        <Button type="button" variant="outline" size="icon" aria-label={tr(`Decrease ${c.label}`, `${c.label} کی تعداد کم کریں`)} disabled={quantity === 0} onClick={() => setChoiceQty(previous => ({ ...previous, [c.id]: Math.max(0, (previous[c.id] || 0) - 1) }))}><Minus className="size-4" /></Button>
                        <span className="w-5 text-center font-bold" aria-label={tr(`${c.label} quantity`, `${c.label} کی تعداد`)}>{quantity}</span>
                        <Button type="button" variant="outline" size="icon" aria-label={tr(`Increase ${c.label}`, `${c.label} کی تعداد بڑھائیں`)} disabled={g.choices.reduce((sum, choice) => sum + (choiceQty[choice.id] || 0), 0) >= g.max} onClick={() => setChoiceQty(previous => g.choices.reduce((sum, choice) => sum + (previous[choice.id] || 0), 0) >= g.max ? previous : ({ ...previous, [c.id]: (previous[c.id] || 0) + 1 }))}><Plus className="size-4" /></Button>
                      </div> : <Checkbox aria-label={c.label} checked={quantity > 0} disabled={quantity === 0 && g.choices.reduce((sum, choice) => sum + (choiceQty[choice.id] || 0), 0) >= g.max} onCheckedChange={checked => setChoiceQty(previous => ({ ...previous, [c.id]: checked === true ? 1 : 0 }))} />}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-bold">{tr("Special instructions", "خصوصی ہدایات")}</h3>
            <p className="text-xs text-muted-foreground">{tr("Allergic to anything, or want something left out? Tell the kitchen.", "کسی چیز سے الرجی ہے یا کچھ نکلوانا ہے؟ کچن کو بتائیں۔")}</p>
            <textarea aria-label={tr("Special instructions", "خصوصی ہدایات")} dir="auto" maxLength={300} rows={3} value={note} onChange={event => setNote(event.target.value)} placeholder={tr("e.g. no mayo, less spicy", "مثلاً مایونیز نہ ڈالیں، کم مرچ")} className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <p className="text-end text-[10px] text-muted-foreground">{note.length}/300</p>
          </section>
          {companions.length > 0 && <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-bold">{tr("Frequently bought together", "اکثر ساتھ خریدی جانے والی اشیاء")}</h3>
            <p className="text-xs text-muted-foreground">{tr("Other items from this restaurant", "اسی ریسٹورنٹ کی دیگر اشیاء")}</p>
            {companions.map(entry => <div key={entry.id} className={`flex items-center gap-3 rounded-lg border p-2 transition-colors ${companionQty[entry.id] > 0 ? "border-primary bg-primary/5" : "border-border"}`}>
              {entry.image_url ? <img src={img(entry.image_url, 160)} alt="" loading="lazy" className="size-14 shrink-0 rounded-md object-cover" /> : <span className="flex size-14 shrink-0 items-center justify-center rounded-md bg-muted text-lg font-bold text-muted-foreground">{entry.name.slice(0, 1)}</span>}
              <span dir="auto" className="min-w-0 flex-1 break-words text-sm font-semibold">{entry.name}<span className="block text-xs font-bold text-primary">+ Rs {entry.price}</span></span>
              <div className="flex shrink-0 items-center gap-1">
                <Button type="button" variant="outline" size="icon" aria-label={tr(`Decrease ${entry.name}`, `${entry.name} کی تعداد کم کریں`)} disabled={!companionQty[entry.id]} onClick={() => setCompanionQty(previous => ({ ...previous, [entry.id]: Math.max(0, (previous[entry.id] || 0) - 1) }))}><Minus className="size-4" /></Button>
                <span className="w-5 text-center font-bold" aria-label={tr(`${entry.name} quantity`, `${entry.name} کی تعداد`)}>{companionQty[entry.id] || 0}</span>
                <Button type="button" variant="outline" size="icon" aria-label={tr(`Increase ${entry.name}`, `${entry.name} کی تعداد بڑھائیں`)} onClick={() => setCompanionQty(previous => ({ ...previous, [entry.id]: (previous[entry.id] || 0) + 1 }))}><Plus className="size-4" /></Button>
              </div>
            </div>)}
          </section>}
        </div>

        <div className="border-t bg-background px-5 py-3 pb-[calc(env(safe-area-inset-bottom)+12px)] flex items-center gap-3">
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="outline" size="icon" aria-label={tr("Decrease quantity", "تعداد کم کریں")} disabled={baseQty <= 1} onClick={() => { setBaseQty(baseQty - 1); setVariantQty(previous => Object.fromEntries(Object.entries(previous).map(([id, quantity]) => [id, quantity > 0 ? baseQty - 1 : 0]))); }}><Minus className="size-4" /></Button>
            <span className="w-6 text-center font-bold">{baseQty}</span>
            <Button variant="outline" size="icon" aria-label={tr("Increase quantity", "تعداد بڑھائیں")} onClick={() => { setBaseQty(baseQty + 1); setVariantQty(previous => Object.fromEntries(Object.entries(previous).map(([id, quantity]) => [id, quantity > 0 ? baseQty + 1 : 0]))); }}><Plus className="size-4" /></Button>
          </div>
          <Button className="flex-1 min-w-0 h-auto min-h-12 whitespace-normal py-3 font-extrabold" onClick={handleAdd}>
            {Object.values(companionQty).some(quantity => quantity > 0) ? tr("Add selected items", "منتخب اشیاء شامل کریں") : tr("Add to cart", "کارٹ میں شامل کریں")} — Rs {total}
          </Button>
          {inCartQty > 0 && <Button variant="outline" size="icon" className="shrink-0 text-destructive" aria-label={tr("Remove from cart", "کارٹ سے ہٹائیں")} onClick={removeFromCart}><Trash2 className="size-4" /></Button>}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default MenuItemSheet;
