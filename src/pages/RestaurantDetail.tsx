import { img } from "@/lib/imageUrl";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Star, Clock, Plus, Search, Bike, RefreshCw, Check } from "lucide-react";
import ShoppingAssistant from "@/components/assistant/ShoppingAssistant";
import Navbar from "@/components/Navbar";
import MenuItemSheet, { type MenuItemLike } from "@/components/menu/MenuItemSheet";
import restaurantFallback from "@/assets/hero-food.jpg";
import { foodStartingPrice } from "@/lib/foodPresentation";
import { matchesSearch } from "@/lib/searchMatch";

const RestaurantDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { items, addItem } = useCart();
  const { lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);
  const [sheetItem, setSheetItem] = useState<MenuItemLike | null>(null);
  const [query, setQuery] = useState("");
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
  const menuItems = data?.menuItems || [];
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
  const paused = !!restaurant?.busy_until && new Date(restaurant.busy_until).getTime() > Date.now();
  const closed = restaurant?.is_active === false || paused;
  const add = (item: typeof menuItems[number]) => {
    if (!restaurant || closed) return;
    if (item.variants.length || item.option_groups.length) { setSheetItem(item as unknown as MenuItemLike); return; }
    addItem({ menu_item_id: item.id, name: item.name, restaurant: restaurant.name, price: item.price, image: item.image_url || "", source: "restaurant", sourceId: restaurant.id });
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
          <h1 className="break-words text-2xl font-extrabold md:text-3xl">{restaurant.name}</h1>
          <p className="text-sm text-muted-foreground">{restaurant.cuisines?.join(" · ")}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <span className="flex items-center gap-1"><Star className="size-4 text-warning" />{restaurant.rating ? restaurant.rating : L("New", "نیا")}</span>
            {restaurant.delivery_time && <span className="flex items-center gap-1"><Clock className="size-4" />{restaurant.delivery_time}</span>}
            <span className="flex items-center gap-1"><Bike className="size-4" />{restaurant.pays_delivery_fee ? L("Free delivery", "فری ڈیلیوری") : L("Delivery fee at checkout", "ڈیلیوری فیس چیک آؤٹ پر")}</span>
          </div>
          {restaurant.description && <p className="text-sm text-muted-foreground">{restaurant.description}</p>}
          {restaurant.opening_time && restaurant.closing_time && <p className="text-xs text-muted-foreground">{L("Hours", "اوقات")}: {restaurant.opening_time.slice(0,5)} — {restaurant.closing_time.slice(0,5)}{restaurant.closing_time < restaurant.opening_time ? L(" (next day)", " (اگلے دن)") : ""}</p>}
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
        {categories.map((category, index) => <section key={category} id={`menu-section-${index}`} data-menu-section data-category={category} className="mb-8 scroll-mt-48">
          <h2 className="mb-4 text-lg font-bold">{category}</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {filtered.filter(item => (item.category || L("Main", "مرکزی")) === category).map(item => {
              const quantity = items.filter(line => line.menu_item_id === item.id && line.line_type !== "addon").reduce((sum,line) => sum + line.quantity, 0);
              const price = foodStartingPrice([item]);
              return <article key={item.id} className="relative flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
                <Button variant="ghost" className="h-auto w-full rounded-none p-0" aria-label={L(`View ${item.name}`, `${item.name} دیکھیں`)} onClick={() => setSheetItem(item as unknown as MenuItemLike)} disabled={closed}>
                  {item.image_url ? <img src={img(item.image_url,480)} alt={item.name} loading="lazy" className="aspect-[4/3] w-full object-cover" onError={event => { event.currentTarget.hidden = true; }} /> : <div className="flex aspect-[4/3] w-full items-center justify-center bg-muted text-xs text-muted-foreground">{L("Photo unavailable", "تصویر دستیاب نہیں")}</div>}
                </Button>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <h3 className="break-words text-sm font-bold">{item.name}</h3>
                  {item.description && <p className="line-clamp-2 break-words text-xs text-muted-foreground">{item.description}</p>}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-extrabold text-primary">{price !== null ? `${item.variants.length ? L("From ", "سے ") : ""}Rs. ${price}` : "—"}</p>
                    <Button size="icon" className="size-9 shrink-0" disabled={closed || price === null} aria-label={L(`Add ${item.name}`, `${item.name} شامل کریں`)} onClick={() => add(item)}><Plus className="size-4" /></Button>
                  </div>
                  {quantity > 0 && <p className="flex items-center gap-1 text-xs font-semibold text-primary"><Check className="size-3" />{quantity} {L("in cart", "کارٹ میں")}</p>}
                </div>
              </article>;
            })}
          </div>
        </section>)}
        {filtered.length === 0 && <div className="py-12 text-center text-muted-foreground"><p>{query ? L("No matching dishes", "کوئی مماثل ڈش نہیں ملی") : L("Menu not available yet", "مینو ابھی دستیاب نہیں")}</p>{query && <Button variant="link" onClick={() => setQuery("")}>{L("Clear search", "تلاش صاف کریں")}</Button>}</div>}
      </main>
      <div className="container mx-auto max-w-5xl px-4"><ShoppingAssistant inline /></div>
      <MenuItemSheet companions={menuItems.filter(item => item.id !== sheetItem?.id && item.price > 0 && item.variants.length === 0 && item.option_groups.length === 0 && /drink|beverage|cola|fries|رائتہ|فرائز|ڈرنک/i.test(`${item.name} ${item.category}`)).slice(0,6) as unknown as MenuItemLike[]} item={sheetItem} restaurant={{ id: restaurant.id, name: restaurant.name, image_url: restaurant.image_url }} onClose={() => setSheetItem(null)} />
    </>}
  </div>;
};
export default RestaurantDetail;
