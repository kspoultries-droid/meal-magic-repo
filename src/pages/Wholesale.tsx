import { displayText } from "@/lib/i18n/displayText";
import { img } from "@/lib/imageUrl";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as LucideIcons from "lucide-react";
import { BadgeCheck, ChevronRight, Flame, MapPin, Package, Search, Star, Store, Truck, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import PromotionalAds from "@/components/PromotionalAds";
import { useStatusBarOverlay } from "@/hooks/useStatusBarOverlay";
import BottomTabBar from "@/components/BottomTabBar";
import BazarDeals from "@/components/wholesale/BazarDeals";
import BazarHero from "@/components/wholesale/BazarHero";
import BazarFilterBar, { BazarFilters } from "@/components/wholesale/BazarFilterBar";
import BazarProductCard, { BazarProduct } from "@/components/wholesale/BazarProductCard";
import { StoreGridSkeleton } from "@/components/ui/skeleton-card";
import { Button } from "@/components/ui/button";
import useBazarPrefs from "@/hooks/useBazarPrefs";
import { useLanguage } from "@/contexts/LanguageContext";
import { matchesSearch } from "@/lib/searchMatch";
import { useCart } from "@/contexts/CartContext";
import { X } from "lucide-react";
import BazarQuickAddSheet, { variantLabel, variantPrice, type BazarVariant } from "@/components/wholesale/BazarQuickAddSheet";
import BazarQuickChannels, { CHANNEL_ICONS, QuickChannel } from "@/components/wholesale/BazarQuickChannels";

const PAGE_SIZE = 60;
const defaultFilters: BazarFilters = { sort: "featured", minPrice: "", maxPrice: "", minRating: "", size: "", color: "", discountOnly: false, nationwide: false, wishlistOnly: false };
type StoreRow = { id: string; name: string; image_url: string | null; category: string; rating: number | null; minimum_order: number | null; is_active: boolean | null; ships_nationwide: boolean; city_id: string | null };
const readVariants = (product: BazarProduct & { variants?: unknown }) => !Array.isArray(product.variants) ? [] as { label?: string; name?: string; size?: string; color?: string }[] : product.variants.filter((v): v is { label?: string; name?: string; size?: string; color?: string } => typeof v === "object" && v !== null);

const Wholesale = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => { const id = setTimeout(() => setDebounced(searchQuery.trim()), 300); return () => clearTimeout(id); }, [searchQuery]);
  const searching = debounced.length > 0;
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [products, setProducts] = useState<(BazarProduct & { variants?: unknown })[]>([]);
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [shopCategories, setShopCategories] = useState<any[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeShopCategory, setActiveShopCategory] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [filters, setFilters] = useState<BazarFilters>(defaultFilters);
  const [grid, setGrid] = useState(true);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(20);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const navigate = useNavigate();
  const { wishlist, recent, toggleWishlist, pushRecent } = useBazarPrefs();
  const { t, lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);

  useEffect(() => {
    supabase.from("cities").select("id, name").then(({ data }) => setCities(data || []));
    (supabase.from("wholesale_categories" as any).select("*").eq("is_active", true).order("sort_order") as any).then(({ data }: any) => { const all = data || []; setCategories(all.filter((c: any) => (c.kind ?? "item") === "item")); setShopCategories(all.filter((c: any) => c.kind === "shop")); });
  }, []);

  const fetchProductPage = async (list: StoreRow[], from: number) => {
    const ids = list.map((s) => s.id); if (!ids.length) return [] as (BazarProduct & { variants?: unknown })[];
    let query: any = supabase.from("grocery_products").select("id, store_id, name, price, discount_price, wholesale_price, image_url, images, unit, min_order_qty, is_available, rating, sold_count, category, variants, stock_qty").in("store_id", ids).eq("is_available", true).order("sort_order", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, from + (debounced ? 999 : PAGE_SIZE - 1));
    const { data, error } = await query; if (error) console.error("Bazar products could not load", error);
    const nameById = new Map(list.map((s) => [s.id, s.name])); const cityById = new Map(list.map((s) => [s.id, s.city_id])); const rows = (data || []).map((p: any) => ({ ...p, storeName: nameById.get(p.store_id), storeCityId: cityById.get(p.store_id) })); return debounced ? rows.filter((p: any) => matchesSearch(debounced, p.name, p.category, p.storeName)) : rows;
  };

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true); setVisible(20);
      let query: any = supabase.from("grocery_stores").select("id, name, image_url, category, rating, minimum_order, is_active, ships_nationwide, city_id").eq("store_type", "wholesale").neq("subscription_status", "paused");
      if (selectedCity) query = query.eq("city_id", selectedCity); if (activeShopCategory) query = query.eq("shop_category", activeShopCategory);
      const { data: storeData, error: storeError } = await query.order("sort_order").order("created_at", { ascending: false }); if (storeError) console.error("Bazar stores could not load", storeError);
      const list = storeData || []; setStores(list); const page = await fetchProductPage(list, 0); setProducts(page); setHasMore(!debounced && page.length === PAGE_SIZE); setLoading(false);
    }; fetchAll();
  }, [debounced, selectedCity, activeCategory, activeShopCategory]);

  const filteredStores = useMemo(() => { let list = debounced ? stores.filter((s) => matchesSearch(debounced, s.name, s.category)) : stores; if (activeCategory && activeCategory !== "All") { const withCat = new Set(products.filter((p) => p.category === activeCategory).map((p) => p.store_id)); list = list.filter((s) => withCat.has(s.id)); } return list; }, [stores, debounced, activeCategory, products]);
  const filteredProducts = useMemo(() => {
    const min = Number(filters.minPrice) || 0; const max = Number(filters.maxPrice) || Number.POSITIVE_INFINITY; const storeById = new Map(stores.map((store) => [store.id, store]));
    return products.filter((p) => { const price = p.wholesale_price ?? p.discount_price ?? p.price; const variants = readVariants(p); const sizes = variants.map((v) => v.size || v.label || v.name || "").filter(Boolean); const colors = variants.map((v) => v.color || "").filter(Boolean); return (!activeCategory || activeCategory === "All" || p.category === activeCategory) && price >= min && price <= max && (!filters.minRating || (p.rating || 0) >= Number(filters.minRating)) && (!filters.discountOnly || price < p.price) && (!filters.nationwide || storeById.get(p.store_id)?.ships_nationwide) && (!filters.wishlistOnly || wishlist.includes(p.id)) && (!filters.size || sizes.some((s) => s.toLowerCase().includes(filters.size.toLowerCase()))) && (!filters.color || colors.some((c) => c.toLowerCase().includes(filters.color.toLowerCase()))); }).sort((a, b) => { const priceA = a.wholesale_price ?? a.discount_price ?? a.price; const priceB = b.wholesale_price ?? b.discount_price ?? b.price; if (filters.sort === "price-low") return priceA - priceB; if (filters.sort === "price-high") return priceB - priceA; if (filters.sort === "rating") return (b.rating || 0) - (a.rating || 0); if (filters.sort === "discount") return (1 - priceB / b.price) - (1 - priceA / a.price); return 0; });
  }, [products, stores, filters, wishlist, activeCategory]);
  const loadMore = async () => { if (visible + 20 <= products.length) { setVisible((v) => v + 20); return; } if (!hasMore || loadingMore) { setVisible((v) => Math.min(v + 20, products.length)); return; } setLoadingMore(true); const page = await fetchProductPage(stores, products.length); setProducts((prev) => [...prev, ...page]); setHasMore(page.length === PAGE_SIZE); setVisible((v) => v + 20); setLoadingMore(false); };
  useStatusBarOverlay();
  const { addItem } = useCart();
  const [sheetProduct, setSheetProduct] = useState<(BazarProduct & { variants?: unknown }) | null>(null);
  const addVariant = (p: BazarProduct & { variants?: unknown }, v: BazarVariant, qty: number) => {
    const label = variantLabel(v);
    const ok = addItem({ id: p.id, name: label ? `${p.name} — ${label}` : p.name, restaurant: p.storeName || "Bazar", price: variantPrice(p, v), image: v.image || p.image_url || p.images?.[0] || "", source: "grocery", sourceId: p.store_id, bazar: true, unit: p.unit || undefined, quantity: qty, variant_id: v.id || v.label || null, variant_label: label || null } as any);
    if (ok !== false) setSheetProduct(null);
  };
  const quickAdd = (p: BazarProduct & { variants?: unknown }) => {
    if (readVariants(p).length) { setSheetProduct(p); return; }
    addItem({ id: p.id, name: p.name, restaurant: p.storeName || "Bazar", price: Number(p.wholesale_price ?? p.discount_price ?? p.price), image: p.image_url || p.images?.[0] || "", source: "grocery", sourceId: p.store_id, bazar: true, unit: p.unit || undefined, quantity: Math.max(1, Number(p.min_order_qty) || 1) } as any);
  };
  const openProduct = (p: BazarProduct) => { pushRecent(p.id); navigate(`/product/${p.id}`); };
  const cityName = new Map(cities.map((c) => [c.id, displayText(c.name)]));
  const withCity = <T extends BazarProduct & { storeCityId?: string | null }>(p: T): T => { const c = p.storeCityId ? cityName.get(p.storeCityId) : ""; return c && p.storeName && !p.storeName.includes(" · ") ? { ...p, storeName: `${p.storeName} · ${c}` } : p; };
  const allCats = [...shopCategories, ...categories.filter((c) => c.name !== "All")];
  const variantValues = useMemo(() => { const sizes = new Set<string>(); const colors = new Set<string>(); products.forEach((product) => readVariants(product).forEach((v) => { if (v.size || v.label) sizes.add(v.size || v.label || ""); if (v.color) colors.add(v.color); })); return { sizes: [...sizes].slice(0, 12), colors: [...colors].slice(0, 12) }; }, [products]);
  const recentProducts = recent.map((id) => products.find((p) => p.id === id)).filter((p): p is (BazarProduct & { variants?: unknown }) => Boolean(p)).slice(0, 8);
  const flashDeals = [...filteredProducts].filter((p) => (p.wholesale_price ?? p.discount_price ?? p.price) < p.price).sort((a, b) => ((b.price - (b.wholesale_price ?? b.discount_price ?? b.price)) / b.price) - ((a.price - (a.wholesale_price ?? a.discount_price ?? a.price)) / a.price)).slice(0, 10);
  const usedIds = new Set(flashDeals.map((p) => p.id));
  const topRanked = [...filteredProducts].filter((p) => !usedIds.has(p.id) && Number(p.rating || 0) > 0).sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0)).slice(0, 10);
  topRanked.forEach((p) => usedIds.add(p.id));
  const bestSelling = [...filteredProducts].filter((p) => !usedIds.has(p.id) && Number(p.sold_count || 0) > 0).sort((a, b) => Number(b.sold_count || 0) - Number(a.sold_count || 0)).slice(0, 10);
  const rail = (items: (BazarProduct & { variants?: unknown })[]) => <div dir="ltr" className="no-scrollbar flex w-full gap-2 overflow-x-auto px-3 pb-1 sm:px-6">{items.map((p) => <div dir={lang === "ur" ? "rtl" : "ltr"} key={p.id}><BazarProductCard product={withCity(p)} onClick={() => openProduct(p)} compact isWishlisted={wishlist.includes(p.id)} onToggleWishlist={() => toggleWishlist(p.id)} onQuickAdd={() => quickAdd(p)} /></div>)}</div>;

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const setSort = (sort: BazarFilters["sort"]) => { setFilters((f) => ({ ...f, sort: f.sort === sort ? "featured" : sort })); jump("bazar-feed"); };
  const channels: QuickChannel[] = [
    flashDeals.length > 0 && { key: "flash", icon: CHANNEL_ICONS.flash, en: "Flash deals", ur: "فلیش ڈیلز", onClick: () => jump("bazar-flash") },
    { key: "discount", icon: CHANNEL_ICONS.discount, en: "Discounts", ur: "رعایت", active: filters.discountOnly, onClick: () => { setFilters((f) => ({ ...f, discountOnly: !f.discountOnly })); jump("bazar-feed"); } },
    { key: "nationwide", icon: CHANNEL_ICONS.nationwide, en: "Nationwide", ur: "ملک بھر ڈیلیوری", active: filters.nationwide, onClick: () => { setFilters((f) => ({ ...f, nationwide: !f.nationwide })); jump("bazar-feed"); } },
    { key: "top", icon: CHANNEL_ICONS.top, en: "Top rated", ur: "بہترین ریٹنگ", active: filters.sort === "rating", onClick: () => setSort("rating") },
    bestSelling.length > 0 && { key: "best", icon: CHANNEL_ICONS.best, en: "Best selling", ur: "زیادہ فروخت", onClick: () => jump("bazar-best") },
    { key: "shops", icon: CHANNEL_ICONS.shops, en: "Shops", ur: "دکانیں", onClick: () => jump("bazar-shops") },
    { key: "wishlist", icon: CHANNEL_ICONS.wishlist, en: "Wishlist", ur: "پسندیدہ", active: filters.wishlistOnly, onClick: () => { setFilters((f) => ({ ...f, wishlistOnly: !f.wishlistOnly })); jump("bazar-feed"); } },
    recentProducts.length > 0 && { key: "recent", icon: CHANNEL_ICONS.recent, en: "Recently viewed", ur: "حال ہی میں دیکھا", onClick: () => jump("bazar-recent") },
  ].filter(Boolean) as QuickChannel[];
  const sortTabs: { v: BazarFilters["sort"]; en: string; ur: string }[] = [{ v: "featured", en: "All", ur: "سب" }, { v: "price-low", en: "Low price", ur: "کم قیمت" }, { v: "rating", en: "Top rated", ur: "بہترین ریٹنگ" }, { v: "discount", en: "Biggest discount", ur: "زیادہ رعایت" }];

  return <div className="theme-bazar min-h-screen w-full overflow-x-clip bg-background pb-24"><BazarHero searchQuery={searchQuery} onSearchChange={setSearchQuery} hideAds={searching} />
    {searching ? <section className="w-full px-3 pt-3 sm:px-6">
      <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2 shadow-soft"><p className="min-w-0 truncate text-xs"><span className="text-muted-foreground">{L("Results: ", "نتائج: ")}</span><b>«{debounced}»</b> · {filteredStores.length} {L("shops", "دکانیں")} · {filteredProducts.length} {L("items", "اشیاء")}</p><Button variant="ghost" size="sm" onClick={() => setSearchQuery("")} className="h-8 shrink-0 gap-1 px-2 text-xs"><X className="size-3.5" /> {L("Clear", "صاف کریں")}</Button></div>
      {loading ? <StoreGridSkeleton count={4} /> : <>
        {filteredStores.length > 0 && <div className="mb-4"><h2 className="mb-2 flex items-center gap-1.5 font-display text-base font-bold"><Store className="size-4 text-primary" /> {L("Shops", "دکانیں")}</h2><div className="space-y-2">{filteredStores.map((store) => <Button variant="ghost" key={store.id} onClick={() => navigate(`/bazar/${store.id}`)} className="flex h-auto w-full items-center gap-3 whitespace-normal rounded-xl border bg-card p-2 text-right shadow-soft hover:bg-card"><span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-accent">{store.image_url ? <img src={img(store.image_url, 160)} alt={store.name} loading="lazy" className="size-full object-cover" /> : <Store className="size-6 text-primary" />}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{store.name}</span><span className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground"><Star className="size-3 fill-primary text-primary" />{Number(store.rating) > 0 ? Number(store.rating).toFixed(1) : t("bazar.new")} · {store.category}</span></span><ChevronRight className="size-4 shrink-0 rotate-180 text-muted-foreground" /></Button>)}</div></div>}
        {filteredProducts.length > 0 && <div><h2 className="mb-2 flex items-center gap-1.5 font-display text-base font-bold"><Package className="size-4 text-primary" /> {L("Items", "اشیاء")}</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{filteredProducts.slice(0, visible).map((p) => <BazarProductCard key={p.id} product={withCity(p)} onClick={() => openProduct(p)} isWishlisted={wishlist.includes(p.id)} onToggleWishlist={() => toggleWishlist(p.id)} onQuickAdd={() => quickAdd(p)} />)}</div>{visible < filteredProducts.length && <Button variant="outline" onClick={() => setVisible((v) => v + 20)} className="mx-auto mt-4 flex">{t("bazar.loadMore")}</Button>}</div>}
        {filteredStores.length === 0 && filteredProducts.length === 0 && <div className="rounded-xl border bg-card py-12 text-center"><Search className="mx-auto mb-2 size-8 text-muted-foreground" /><p className="text-sm font-semibold">{L("Nothing found", "کچھ نہیں ملا")}</p><p className="mt-1 text-xs text-muted-foreground">{L("Try another name in English or Urdu", "دوسرا نام یا اردو/انگریزی میں لکھ کر دیکھیں")}</p></div>}
      </>}
    </section> : <>
    <BazarQuickChannels channels={channels} lang={lang} />
    {allCats.length > 0 && <section className="w-full px-3 py-2 sm:px-6"><div dir="ltr" className="no-scrollbar flex w-full gap-1.5 overflow-x-auto pb-1"><div dir={lang === "ur" ? "rtl" : "ltr"}><Button variant={!activeCategory && !activeShopCategory ? "default" : "outline"} onClick={() => { setActiveCategory(null); setActiveShopCategory(null); }} className="h-9 shrink-0 rounded-full px-4 text-xs font-bold">{t("bazar.all")}</Button></div>{allCats.map((cat: any) => { const Icon = (LucideIcons as any)[cat.icon] || Package; const isShop = cat.kind === "shop"; const isActive = isShop ? activeShopCategory === cat.name : activeCategory === cat.name; return <div dir={lang === "ur" ? "rtl" : "ltr"} key={cat.id}><Button variant={isActive ? "default" : "outline"} onClick={() => { if (isShop) { setActiveShopCategory(isActive ? null : cat.name); setActiveCategory(null); } else { setActiveCategory(isActive ? null : cat.name); setActiveShopCategory(null); } }} className="h-9 shrink-0 gap-1.5 rounded-full px-3 text-xs font-semibold shadow-soft"><span className="grid size-6 place-items-center rounded-full bg-accent text-primary"><Icon className="size-3.5" /></span><span>{lang === "ur" ? cat.name_ur || cat.name : displayText(cat.name)}</span></Button></div>; })}</div></section>}
    <div id="bazar-deals" className="scroll-mt-16"><BazarDeals /></div>
    {flashDeals.length > 0 && <section id="bazar-flash" className="w-full scroll-mt-16 py-2"><div className="mb-2 flex items-center gap-2 px-3 sm:px-6"><Zap className="size-4 text-destructive" /><h2 className="font-display text-lg font-bold">{L("Today’s discounts", "آج کی رعایتیں")}</h2></div><div className="grid grid-cols-3 gap-2 px-3 sm:grid-cols-5 sm:px-6">{flashDeals.slice(0, 6).map((p) => <BazarProductCard key={p.id} product={withCity(p)} onClick={() => openProduct(p)} isWishlisted={wishlist.includes(p.id)} onToggleWishlist={() => toggleWishlist(p.id)} onQuickAdd={() => quickAdd(p)} />)}</div></section>}
    {topRanked.length > 0 && <section className="w-full py-2"><div className="mb-2 flex items-center gap-2 px-3 sm:px-6"><Star className="size-4 text-primary" /><h2 className="font-display text-lg font-bold">{t("bazar.topRated")}</h2></div>{rail(topRanked)}</section>}
    {bestSelling.length > 0 && <section id="bazar-best" className="w-full scroll-mt-16 py-2"><div className="mb-2 flex items-center gap-2 px-3 sm:px-6"><Flame className="size-4 text-destructive" /><h2 className="font-display text-lg font-bold">{t("bazar.bestSelling")}</h2></div>{rail(bestSelling)}</section>}
    <PromotionalAds placement="bazar" className="mx-auto w-full max-w-7xl py-3 sm:px-6" />
    <section id="bazar-shops" className="w-full scroll-mt-16 py-3">
      <div className="mb-2 flex items-center justify-between gap-2 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2"><Store className="size-4 shrink-0 text-primary" /><h2 className="truncate font-display text-lg font-bold">{t("bazar.verifiedWholesalers")}</h2></div>
        <label className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground"><MapPin className="size-3" /><select value={selectedCity || ""} onChange={(e) => setSelectedCity(e.target.value || null)} className="max-w-[7rem] rounded-md border bg-card px-2 py-1 text-xs text-foreground outline-none"><option value="">{t("bazar.allCities")}</option>{cities.map((c) => <option key={c.id} value={c.id}>{displayText(c.name)}</option>)}</select></label>
      </div>
      {loading ? <div className="px-3 sm:px-6"><StoreGridSkeleton count={4} /></div> : (
        <div className="grid w-full grid-cols-2 gap-2.5 px-3 sm:grid-cols-3 sm:px-6 lg:grid-cols-4">
          {filteredStores.slice(0, 8).map((store) => (
            <Button variant="ghost" key={store.id} onClick={() => navigate(`/bazar/${store.id}`)} className={`group relative block h-auto whitespace-normal p-0 hover:bg-card min-w-0 overflow-hidden rounded-2xl border border-border bg-card text-right shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-card ${!store.is_active ? "opacity-60 grayscale" : ""}`}>
              <div className="relative h-24 w-full overflow-hidden bg-gradient-to-br from-primary/15 via-accent to-secondary sm:h-28">
                {store.image_url ? (
                  <img src={img(store.image_url, 480)} alt={store.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                ) : (
                  <div className="grid h-full place-items-center"><span className="grid size-12 place-items-center rounded-lg border border-primary/15 bg-background/80 shadow-sm"><Store className="size-6 text-primary" /></span></div>
                )}
                <div className="hidden" />
                <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[9px] font-bold text-primary-foreground shadow-sm"><BadgeCheck className="size-2.5" /> {t("bazar.verified")}</span>
                {store.ships_nationwide && <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-[9px] font-bold text-primary shadow-sm"><Truck className="size-2.5" /> {t("bazar.nationwide")}</span>}
              </div>
              <div className="space-y-1 p-2.5">
                <p className="truncate text-xs font-bold text-card-foreground">{store.name}</p>
                <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-0.5 font-semibold text-foreground"><Star className="size-3 fill-primary text-primary" />{Number(store.rating) > 0 ? Number(store.rating).toFixed(1) : t("bazar.new")}</span>
                  <span className="truncate">{store.category}</span>
                </div>
                {!!store.minimum_order && store.minimum_order > 0 && <p className="truncate text-[9px] text-muted-foreground">{t("bazar.minOrder")} Rs {store.minimum_order.toLocaleString()}</p>}
              </div>
            </Button>
          ))}
        </div>
      )}
    </section>
    {recentProducts.length > 0 && <section id="bazar-recent" className="w-full scroll-mt-16 py-3"><div className="mb-2 flex items-center gap-2 px-3 sm:px-6"><Search className="size-4 text-primary" /><h2 className="font-display text-lg font-bold">{t("bazar.recentlyViewed")}</h2></div>{rail(recentProducts)}</section>}
    <BazarFilterBar filters={filters} onChange={setFilters} resultCount={filteredProducts.length} grid={grid} onGridChange={setGrid} sizes={variantValues.sizes} colors={variantValues.colors} />
    <section id="bazar-feed" className="w-full scroll-mt-16 px-3 pt-5 sm:px-6"><div className="mb-3 flex items-center gap-2"><Flame className="size-4 text-destructive" /><h2 className="font-display text-xl font-bold">{t("bazar.justForYou")}</h2></div><div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto pb-1">{sortTabs.map((tab) => <Button key={tab.v} size="sm" variant={filters.sort === tab.v ? "default" : "outline"} onClick={() => setFilters((f) => ({ ...f, sort: tab.v }))} className="h-8 shrink-0 rounded-full px-3 text-xs font-semibold">{L(tab.en, tab.ur)}</Button>)}</div>{loading ? <StoreGridSkeleton count={6} /> : filteredProducts.length === 0 ? <div className="rounded-xl border bg-card py-12 text-center"><Package className="mx-auto mb-2 size-8 text-muted-foreground" /><p className="text-sm font-semibold">{t("bazar.noProducts")}</p><p className="mt-1 text-xs text-muted-foreground">{t("bazar.changeFilters")}</p></div> : <><div className={grid ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" : "space-y-2"}>{filteredProducts.slice(0, visible).map((p) => <BazarProductCard key={p.id} product={withCity(p)} list={!grid} onClick={() => openProduct(p)} isWishlisted={wishlist.includes(p.id)} onToggleWishlist={() => toggleWishlist(p.id)} onQuickAdd={() => quickAdd(p)} />)}</div>{(visible < filteredProducts.length || hasMore) && <Button variant="outline" onClick={loadMore} disabled={loadingMore} className="mx-auto mt-5 flex">{loadingMore ? t("bazar.loading") : t("bazar.loadMore")}<ChevronRight className="size-4" /></Button>}</>}</section>
    </>}
    <BazarQuickAddSheet product={sheetProduct} variants={sheetProduct ? (readVariants(sheetProduct) as BazarVariant[]) : []} onClose={() => setSheetProduct(null)} onAdd={(v, q) => sheetProduct && addVariant(sheetProduct, v, q)} onOpenDetails={() => { const p = sheetProduct; setSheetProduct(null); if (p) openProduct(p); }} /><BottomTabBar />
  </div>;
};
export default Wholesale;
