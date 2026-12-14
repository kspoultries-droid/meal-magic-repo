import { img } from "@/lib/imageUrl";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Star, Clock, Plus, Minus, Trash2, Search, Bike, RefreshCw, Check, Info } from "lucide-react";
import ShoppingAssistant from "@/components/assistant/ShoppingAssistant";
import Navbar from "@/components/Navbar";
import MenuItemSheet, { type MenuItemLike } from "@/components/menu/MenuItemSheet";
import restaurantFallback from "@/assets/hero-food.jpg";
import { foodStartingPrice } from "@/lib/foodPresentation";
import { matchesSearch } from "@/lib/searchMatch";
import { pickCompanions } from "@/lib/menuCompanions";
import { quickAddLine, realVariants } from "@/lib/menuQuickAdd";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const RestaurantDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { items, addItem, updateQuantity, removeItem } = useCart();
  const { lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);
  const [sheetItem, setSheetItem] = useState<MenuItemLike | null>(null);
  const [query, setQuery] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState("");
  useEffect(() => { setQuery(""); setSheetItem(null); setActiveCategory(""); }, [id]);
  const { data, isPending: loading, isError, refetch } = useQuery({
    queryKey: ["food-restaurant-detail", id], enabled: !!id,
    queryFn: async () => {
      if (!id) throw new Error("Restaurant not found");
      const [restResult, menuResult] = await Promise.all([
        supabase.from("restaurants").select("*").eq("id", id).single(),
        supabase.from("menu_items").select("*").eq("restaurant_id", id).eq("is_available", true).order("created_at"),
      ]);
      if (restResult.error) throw restResult.error;
      if (menuResult.error) throw menuResult.error;
      return { restaurant: restResult.data, menuItems: (menuResult.data || []).map(item => ({ ...item,
        variants: Array.isArray(item.variants) ? item.variants : [], option_groups: Array.isArray(item.option_groups) ? item.option_groups : [],
      })) };
    },
  });
  const restaurant = data?.restaurant;
  const [searchParams, setSearchParams] = useSearchParams();
  const offerDish = searchParams.get("dish");
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const menuItems = data?.menuItems || [];
  const starIds: string[] = (data?.restaurant as { featured_menu_item_ids?: string[] } | undefined)?.featured_menu_item_ids || [];
  const starred = starIds.map(id => menuItems.find(item => item.id === id)).filter(item => item && item.image_url);
  const popular = (starred.length ? starred : menuItems.filter(item => item.image_url)).slice(0, 4);
  const filtered = menuItems.filter(item => matchesSearch(query, item.name, item.description, item.category));
  const categories = [...new Set(filtered.map(item => item.category || L("Main", "مرکزی")))];
  const categoryKey = categories.join("|");
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      const first = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (first) setActiveCategory(first.target.getAttribute("data-category") || "");
    }, { rootMargin: "-120px 0px -60% 0px", threshold: 0 });
    document.querySelectorAll("[data-menu-section]").forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [categoryKey, loading]);
  // Ad deep link: scroll to the advertised dish, highlight it and open its order sheet once.
  useEffect(() => {
    if (!offerDish || loading || !data) return;
    const item = data.menuItems.find(entry => entry.id === offerDish);
    setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete("dish"); return next; }, { replace: true });
    if (!item) return;
    setHighlightId(item.id);
    requestAnimationFrame(() => document.querySelector(`[data-dish-id="${item.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    setSheetItem(item as unknown as MenuItemLike);
  }, [offerDish, loading, data, setSearchParams]);
  const paused = !!restaurant?.busy_until && new Date(restaurant.busy_until).getTime() > Date.now();
  const closed = restaurant?.is_active === false || paused;
  const add = (item: typeof menuItems[number]) => {
    if (!restaurant || closed) return;
    const line = quickAddLine(item as never);
    if (!line) { setSheetItem(item as unknown as MenuItemLike); return; }
    addItem({ menu_item_id: item.id, name: item.name, restaurant: restaurant.name, price: line.price, variant_id: line.variant_id, variant_label: line.variant_label, image: item.image_url || "", source: "restaurant", sourceId: restaurant.id });
  };
  const decrease = (itemId: string) => {
    const line = [...items].reverse().find(entry => entry.menu_item_id === itemId && entry.line_type !== "addon");
    if (!line) return;
    if (line.quantity <= 1) removeItem(line.id); else updateQuantity(line.id, line.quantity - 1);
  };
  return <div className="min-h-screen bg-background pb-28">
    <Navbar />
    {loading ? <div className="container mx-auto space-y-4 px-4 py-8"><div className="h-48 animate-pulse rounded-lg bg-muted" /><div className="h-12 animate-pulse bg-muted" /></div> : isError || !restaurant ?
      <div role="alert" className="container mx-auto space-y-4 px-4 py-12 text-center"><p>{L("Restaurant could not load", "ریسٹورنٹ لوڈ نہیں ہو سکا")}</p><Button variant="outline" onClick={() => void refetch()}><RefreshCw className="size-4" />{L("Try again", "دوبارہ کوشش")}</Button></div> : <>
      <div className="relative h-48 overflow-hidden bg-muted md:h-64">
        <img src={restaurant.image_url ? img(restaurant.image_url, 960) : restaurantFallback} alt={restaurant.name} fetchPriority="high" className="h-full w-full object-cover" onError={event => { event.currentTarget.src = restaurantFallback; }} />
        <Button variant="secondary" size="icon" aria-label={L("Back", "واپس")} onClick={() => navigate(-1)} className="absolute start-4 top-4"><ArrowLeft className="size-5" /></Button>
      </div>
      <section className="border-b border-border bg-card">
        <div className="container mx-auto max-w-5xl space-y-3 px-4 py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-extrabold md:text-3xl">{restaurant.name}</h1>
              <p className="text-sm text-muted-foreground">{restaurant.cuisines?.join(" · ")}</p>
              <p className="mt-1 flex items-center gap-1 text-sm font-semibold"><Star className="size-4 fill-warning text-warning" />{restaurant.rating ? restaurant.rating : L("New", "نیا")}</p>
            </div>
            <Button variant="outline" size="icon" className="shrink-0 rounded-full" aria-label={L("Restaurant info", "ریسٹورنٹ کی معلومات")} onClick={() => setInfoOpen(true)}><Info className="size-5" /></Button>
          </div>
          <div data-testid="delivery-card" className="flex items-center gap-3 rounded-xl border border-border p-3">
            <Bike className="size-6 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="font-bold">{L("Delivery", "ڈیلیوری")}{restaurant.delivery_time ? ` ${restaurant.delivery_time}` : ""}</p>
              <p className="text-xs text-muted-foreground">{restaurant.pays_delivery_fee ? L("Free delivery", "فری ڈیلیوری") : L("Delivery fee shown at checkout", "ڈیلیوری فیس چیک آؤٹ پر دکھائی جائے گی")}</p>
            </div>
          </div>
          {closed && restaurant.opening_time && restaurant.closing_time && <p className="flex items-center gap-1 text-xs font-semibold text-destructive"><Clock className="size-3" />{L("Opens", "کھلنے کا وقت")}: {restaurant.opening_time.slice(0,5)} — {restaurant.closing_time.slice(0,5)}</p>}
          {closed && <p role="status" className="text-sm font-semibold text-destructive">{paused ? L("Temporarily busy", "عارضی طور پر مصروف") : L("Restaurant is closed", "ریسٹورنٹ بند ہے")}</p>}
        </div>
      </section>
      <div className="customer-category-tabs sticky z-30 border-b border-border bg-background">
        <div className="container mx-auto max-w-5xl px-4 pt-3">
          <div className="relative"><Search className="absolute start-3 top-3 size-4 text-muted-foreground" /><Input type="search" aria-label={L("Search this menu", "اس مینو میں تلاش کریں")} placeholder={L("Search this menu", "اس مینو میں تلاش کریں")} value={query} onChange={event => setQuery(event.target.value)} className="ps-9" /></div>
          <nav aria-label={L("Menu categories", "مینو کیٹیگریز")} className="flex gap-2 overflow-x-auto py-2 scrollbar-hide">
            {categories.map((category, index) => <Button key={category} variant={activeCategory === category ? "default" : "ghost"} size="sm" className="shrink-0" onClick={() => { setActiveCategory(category); document.getElementById(`menu-section-${index}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{category}</Button>)}
          </nav>
        </div>
      </div>
      <main className="container mx-auto max-w-5xl px-4 py-5">
        {!query && popular.length > 0 && <section data-testid="popular-dishes" className="mb-8">
          <h2 className="mb-1 text-lg font-bold">{starred.length ? L("⭐ Star dishes", "⭐ خاص ڈشیں") : L("Top picks", "نمایاں ڈشیں")}</h2>
          <p className="mb-3 text-xs text-muted-foreground">{starred.length ? L("Chosen by the restaurant", "ریسٹورنٹ کی منتخب کردہ") : L("Dishes with photos from this menu", "اس مینو کی تصویر والی ڈشیں")}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {popular.map(item => { const price = foodStartingPrice([item]); return <article key={item.id} data-testid="popular-dish-card" className="min-w-0">
              <div className="relative aspect-square overflow-hidden rounded-xl border border-border bg-muted">
                <button type="button" className="block size-full" aria-label={L(`View ${item.name}`, `${item.name} دیکھیں`)} disabled={closed} onClick={() => setSheetItem(item as unknown as MenuItemLike)}><img src={img(item.image_url, 480)} alt={item.name} loading="lazy" className="size-full object-cover" /></button>
                <Button size="icon" variant="secondary" className="absolute bottom-2 end-2 size-9 rounded-full bg-background shadow-md" disabled={closed || price === null} aria-label={L(`Add ${item.name}`, `${item.name} شامل کریں`)} onClick={() => add(item)}><Plus className="size-4" /></Button>
              </div>
              <h3 className="mt-2 line-clamp-2 break-words text-sm font-bold">{item.name}</h3>
              <p className="text-sm font-extrabold text-primary">{price !== null ? `${realVariants(item as never).length ? L("From ", "سے ") : ""}Rs. ${price}` : "—"}</p>
            </article>; })}
          </div>
        </section>}
        {categories.map((category, index) => <section key={category} id={`menu-section-${index}`} data-menu-section data-category={category} className="mb-8 scroll-mt-48 last:min-h-[75vh]">
          <h2 className="mb-4 text-lg font-bold">{category}</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {filtered.filter(item => (item.category || L("Main", "مرکزی")) === category).map(item => {
              const quantity = items.filter(line => line.menu_item_id === item.id && line.line_type !== "addon").reduce((sum,line) => sum + line.quantity, 0);
              const price = foodStartingPrice([item]);
              return <article key={item.id} data-testid="menu-item-card" data-dish-id={item.id} className={`relative flex min-w-0 gap-3 rounded-xl border bg-card p-3 shadow-sm transition-shadow hover:shadow-md ${highlightId === item.id ? "border-2 border-primary ring-2 ring-primary/30" : quantity > 0 ? "border-primary" : "border-border"}`}>
                {highlightId === item.id && <span className="absolute -top-2 start-3 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-extrabold text-destructive-foreground">{L("🔥 Special offer", "🔥 خاص آفر")}</span>}
                <button type="button" className="flex min-w-0 flex-1 flex-col gap-1 text-start disabled:opacity-60" aria-label={L(`View ${item.name}`, `${item.name} دیکھیں`)} onClick={() => setSheetItem(item as unknown as MenuItemLike)} disabled={closed}>
                  <h3 className="break-words text-sm font-bold">{item.name}</h3>
                  {item.description && <p className="line-clamp-2 break-words text-xs text-muted-foreground">{item.description}</p>}
                  <p className="mt-auto pt-1 text-sm font-extrabold text-primary">{price !== null ? `${realVariants(item as never).length ? L("From ", "سے ") : ""}Rs. ${price}` : "—"}</p>
                  {quantity > 0 && <p className="flex items-center gap-1 text-xs font-semibold text-primary"><Check className="size-3" />{quantity} {L("in cart", "کارٹ میں")}</p>}
                </button>
                <div className="relative size-28 shrink-0 rounded-lg bg-muted">
                  {item.image_url ? <img src={img(item.image_url,320)} alt={item.name} loading="lazy" className="size-28 rounded-lg object-cover" onError={event => { event.currentTarget.hidden = true; }} /> : <div className="flex size-28 items-center justify-center rounded-lg bg-muted text-center text-xs text-muted-foreground">{L("Photo unavailable", "تصویر دستیاب نہیں")}</div>}
                  {quantity > 0 ? <div data-testid="card-stepper" className="absolute -bottom-2 end-1 flex h-9 items-center rounded-full border border-border bg-background shadow-md">
                    <button type="button" className="grid h-full w-8 place-items-center text-muted-foreground" aria-label={L(`Remove one ${item.name}`, `${item.name} ایک کم کریں`)} onClick={() => decrease(item.id)}>{quantity <= 1 ? <Trash2 className="size-3.5" /> : <Minus className="size-3.5" />}</button>
                    <span className="w-5 text-center text-sm font-bold">{quantity}</span>
                    <button type="button" className="grid h-full w-8 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50" disabled={closed || price === null} aria-label={L(`Add ${item.name}`, `${item.name} شامل کریں`)} onClick={() => add(item)}><Plus className="size-3.5" /></button>
                  </div> : <Button size="icon" className="absolute -bottom-2 end-1 size-9 rounded-full shadow-md" disabled={closed || price === null} aria-label={L(`Add ${item.name}`, `${item.name} شامل کریں`)} onClick={() => add(item)}><Plus className="size-4" /></Button>}
                </div>
              </article>;
            })}
          </div>
        </section>)}
        {filtered.length === 0 && <div className="py-12 text-center text-muted-foreground"><p>{query ? L("No matching dishes", "کوئی مماثل ڈش نہیں ملی") : L("Menu not available yet", "مینو ابھی دستیاب نہیں")}</p>{query && <Button variant="link" onClick={() => setQuery("")}>{L("Clear search", "تلاش صاف کریں")}</Button>}</div>}
      </main>
      <div className="container mx-auto max-w-5xl px-4"><ShoppingAssistant inline /></div>
      <Dialog open={infoOpen} onOpenChange={setInfoOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="pe-8">{restaurant.name}</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            {restaurant.description && <p className="text-muted-foreground">{restaurant.description}</p>}
            {restaurant.opening_time && restaurant.closing_time && <p className="flex items-center gap-2"><Clock className="size-4" />{L("Hours", "اوقات")}: {restaurant.opening_time.slice(0,5)} — {restaurant.closing_time.slice(0,5)}{restaurant.closing_time < restaurant.opening_time ? L(" (next day)", " (اگلے دن)") : ""}</p>}
            {restaurant.pickup_address && <p className="text-muted-foreground">{restaurant.pickup_address}</p>}
          </div>
        </DialogContent>
      </Dialog>
      <MenuItemSheet companions={pickCompanions(menuItems, sheetItem as never) as unknown as MenuItemLike[]} item={sheetItem} restaurant={{ id: restaurant.id, name: restaurant.name, image_url: restaurant.image_url }} onClose={() => setSheetItem(null)} />
    </>}
  </div>;
};
export default RestaurantDetail;
