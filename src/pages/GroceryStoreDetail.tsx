import { img } from "@/lib/imageUrl";
import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { ArrowLeft, Plus, Minus, ShoppingBasket, Star, Clock, Percent, Pencil, Check, X, Trash2, ArrowUp, ArrowDown, Camera } from "lucide-react";
import StoreBanner from "@/components/grocery/StoreBanner";
import PhotoListOrder from "@/components/grocery/PhotoListOrder";
import CustomerListOrders from "@/components/grocery/CustomerListOrders";
import ShopkeeperListOrders from "@/components/grocery/ShopkeeperListOrders";
import ShopkeeperCartOrders from "@/components/grocery/ShopkeeperCartOrders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import MyReelsManager from "@/components/reels/MyReelsManager";
import ProductPhotoUploader, { PreparedPhoto } from "@/components/media/ProductPhotoUploader";
import { uploadGroceryProductPhoto } from "@/lib/groceryProductImages";
import { storePath, mergeProductPhotos } from "@/lib/storePresentation";
import VariantMatrixEditor from "@/components/grocery/VariantMatrixEditor";
import StoreInventoryTools from "@/components/grocery/StoreInventoryTools";
import ShopQuestions from "@/components/grocery/ShopQuestions";
import ShopOrderSettings from "@/components/grocery/ShopOrderSettings";
import VendorReviewsPanel from "@/components/reviews/VendorReviewsPanel";
import EarningsPanel from "@/components/vendor/EarningsPanel";
import ShopSalesRecord from "@/components/vendor/ShopSalesRecord";
import { useNewOrderAlert } from "@/hooks/useNewOrderAlert";
import { availableShopQuantity } from "@/lib/shopOrders";
import { applySectionFields, categoryProfile, extraFields } from "@/lib/categoryProfile";

import BottomTabBar from "@/components/BottomTabBar";
import { toast } from "sonner";

const GROCERY_CATEGORIES = [
  "General", "Fruits", "Vegetables", "Dairy", "Eggs & Meat", "Atta & Rice",
  "Beverages", "Snacks", "Bakery", "Frozen", "Cleaning", "Personal Care",
];

const BAZAR_CATEGORIES = [
  "General", "Electronics", "Mobile Accessories", "Electric", "Hardware", "Tools", "Shoes",
  "Ladies Clothes", "Children Clothes", "Cosmetics", "Crockery", "Stationery", "Toys", "Gift Boxes",
];

const GroceryStoreDetail = () => {
  const { id } = useParams();
  const location = useLocation();
  const isBazar = location.pathname.startsWith("/bazar");
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);
  const { items: cartItems, addItem, updateQuantity } = useCart();
  const [store, setStore] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [activeCategory, setActiveCategory] = useState(() => new URLSearchParams(window.location.search).get("cat") || "All");
  const [loading, setLoading] = useState(true);
  const [isOwner, setIsOwner] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editDiscount, setEditDiscount] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editWeightKg, setEditWeightKg] = useState("");
  const [editInfo, setEditInfo] = useState<Record<string, string>>({ name: "", brand: "", sku: "", stock: "" });
  const [pendingCount, setPendingCount] = useState(0);
  const { newOrderCount, triggerAlert, dismissAlert } = useNewOrderAlert();
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});

   const [showAddProduct, setShowAddProduct] = useState(false);
   const [newProduct, setNewProduct] = useState({
     name: "", price: "", category: "General", unit: "piece", discount_price: "", description: "", image_url: "", imageFiles: [] as File[],
     brand: "", sku: "", weight: "", weight_kg: "", shipping_class: "standard", dimensions: "", material: "", voltage: "", power: "", warranty: "", screen_size: "", ram: "", storage: "", stock_qty: "", tags: "", colors: "", sizes: "",
     barcode: "", catalog_item_id: null as string | null, catalogImages: [] as string[], extraSpecs: {} as Record<string, string>, suggestToCatalog: true,
   });

  const loadedOnce = useRef(false);
  const fetchData = async () => {
    // Only show the full-page loader on first load; refreshes (camera return, saves) keep the form mounted
    if (!loadedOnce.current) setLoading(true);
    const [{ data: storeData }, { data: productsData }] = await Promise.all([
      supabase.from("grocery_stores").select("*").eq("id", id).single(),
      supabase.from("grocery_products").select("*").eq("store_id", id).order("sort_order").order("category"),
    ]);
    setStore(storeData);
    // Owner sees all products, customers see only available
    const visibleProducts = (storeData && user && storeData.owner_id === user.id)
      ? (productsData || [])
      : (productsData || []).filter((p: any) => p.is_available);
    setProducts(visibleProducts);
    setIsOwner(Boolean(storeData && user && storeData.owner_id === user.id));
    if (storeData && id && !storePathMatches(storeData.store_type)) {
      navigate(storePath(id, storeData.store_type), { replace: true });
    }
    loadedOnce.current = true;
    setLoading(false);
  };

  const storePathMatches = (type: string | null) => isBazar === (type === "wholesale");

  useEffect(() => {
    if (id) fetchData();
  }, [id, user?.id]);

  // Owner: live new-order bell + count, whichever tab is open
  useEffect(() => {
    if (!isOwner || !id) return;
    const loadCount = async () => {
      const { count } = await supabase.from("grocery_cart_orders").select("id", { count: "exact", head: true })
        .eq("store_id", id).in("status", ["pending", "accepted", "picking", "packed"]);
      setPendingCount(count || 0);
    };
    loadCount();
    const ch = supabase.channel(`shop-orders-${id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "grocery_cart_orders", filter: `store_id=eq.${id}` }, (payload: any) => {
        if (payload.eventType === "INSERT") triggerAlert(L("New order received!", "نیا آرڈر آیا ہے!"));
        loadCount();
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [isOwner, id]);

  const categories = ["All", "🔥 Special Offers", ...Array.from(new Set(products.map((p) => p.category || "General")))];
  if (activeCategory !== "All" && activeCategory !== "🔥 Special Offers" && products.length && !products.some((p) => p.category === activeCategory)) { const alt = categories.find((c) => c.toLowerCase().includes(activeCategory.split(" ")[0].toLowerCase())); setTimeout(() => setActiveCategory(alt || "All"), 0); }
  const filtered = activeCategory === "All" ? products : activeCategory === "🔥 Special Offers" ? products.filter((p) => p.is_special_offer) : products.filter((p) => p.category === activeCategory);

  const getVariants = (product: any) =>
    Array.isArray(product.variants) ? product.variants.filter((variant: any) => variant && (variant.label || variant.name)) : [];

  const variantKey = (variant: any, index: number) => String(variant.id || variant.label || variant.name || index);

  const getCartLine = (productId: string, variantId?: string | null) =>
    cartItems.find((item) => item.menu_item_id === productId && (item.variant_id || null) === (variantId || null));

  const handleAdd = (product: any) => {
    const stock = availableShopQuantity(product);
    if (stock !== null && (getCartLine(product.id)?.quantity || 0) >= stock) { toast.error(L("No more stock available", "مزید مقدار دستیاب نہیں")); return; }
    const effectivePrice = product.wholesale_price || product.discount_price || product.price;
    const variants = getVariants(product);
    if (variants.length > 0) {
      navigate(`/product/${product.id}`);
      return;
    }
    const selectedKey = selectedVariants[product.id];
    const variant = variants.find((value: any, index: number) => variantKey(value, index) === selectedKey) || variants[0];
    const variantLabel = variant?.label || variant?.name;
    addItem({
      id: product.id,
      name: variantLabel ? `${product.name} — ${variantLabel}` : product.name,
      restaurant: store?.name || "Grocery",
      price: effectivePrice + Number(variant?.price_delta || 0),
      image: product.image_url || "",
      source: "grocery",
      sourceId: id,
      bazar: store?.store_type === "wholesale",
      unit: product.unit,
      weight_kg: product.weight_kg,
      weight: product.weight,
      variant_id: variant?.id || variantLabel || null,
      variant_label: variantLabel || null,
    });
  };


  // Owner functions
  const startEdit = (product: any) => {
    setEditingId(product.id);
    setEditPrice(String(product.price));
    setEditDiscount(product.discount_price ? String(product.discount_price) : "");
    setEditDescription(product.description || "");
    setEditWeightKg(product.weight_kg != null ? String(product.weight_kg) : "");
    const sp = (product.specs && typeof product.specs === "object" && !Array.isArray(product.specs)) ? product.specs : {};
    setEditInfo({ name: product.name || "", brand: product.brand || "", sku: product.sku || "", stock: product.stock_qty != null ? String(product.stock_qty) : "",
      ...Object.fromEntries(extraFields(categoryProfile(product.category), sp).map((f) => [f.key, f.value])) });
  };

  const savePrice = async (productId: string) => {
    const updates: any = { price: Number(editPrice) };
    updates.discount_price = editDiscount ? Number(editDiscount) : null;
    updates.is_special_offer = !!editDiscount;
    updates.description = editDescription.trim() || null;
    if (!editInfo.name.trim()) { toast.error(L("Name required", "نام درکار ہے")); return; }
    updates.name = editInfo.name.trim(); updates.brand = editInfo.brand.trim() || null; updates.sku = editInfo.sku.trim() || null;
    if (editInfo.stock.trim()) { const st = Number(editInfo.stock); if (!Number.isFinite(st) || st < 0) { toast.error(L("Enter valid stock", "درست اسٹاک لکھیں")); return; } updates.stock_qty = Math.floor(st); }
    const oldP = products.find((x) => x.id === productId);
    const baseSpecs = { ...((oldP?.specs && typeof oldP.specs === "object" && !Array.isArray(oldP.specs)) ? oldP.specs : {}) } as Record<string, unknown>;
    updates.specs = applySectionFields(baseSpecs, categoryProfile(oldP?.category), editInfo);
    const w = Number(editWeightKg);
    if (editWeightKg.trim() && (!Number.isFinite(w) || w <= 0 || w > 2000)) { toast.error(L("Enter a valid weight in kg", "درست وزن (کلو) لکھیں")); return; }
    if (editWeightKg.trim()) updates.weight_kg = w;
    const { error } = await supabase.from("grocery_products").update(updates).eq("id", productId);
    if (error) { toast.error(error.message); return; }
    toast.success(L("Product updated", "پروڈکٹ اپڈیٹ ہو گئی"));
    setEditingId(null);
    fetchData();
  };

  const toggleAvailable = async (productId: string, current: boolean) => {
    await supabase.from("grocery_products").update({ is_available: !current }).eq("id", productId);
    toast.success(L("Updated", "اپڈیٹ ہو گیا"));
    fetchData();
  };

  const deleteProduct = async (productId: string) => {
    if (!window.confirm(L("Are you sure you want to delete this?", "کیا آپ واقعی حذف کرنا چاہتے ہیں؟"))) return;
    await supabase.from("grocery_products").delete().eq("id", productId);
    toast.success(L("Product deleted", "پروڈکٹ حذف"));
    fetchData();
  };

  const moveProduct = async (productId: string, direction: "up" | "down") => {
    const idx = products.findIndex((p) => p.id === productId);
    if (idx < 0) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= products.length) return;
    const a = products[idx];
    const b = products[swapIdx];
    await Promise.all([
      supabase.from("grocery_products").update({ sort_order: b.sort_order }).eq("id", a.id),
      supabase.from("grocery_products").update({ sort_order: a.sort_order }).eq("id", b.id),
    ]);
    fetchData();
  };

  const uploadProductImage = async (productId: string, photos: PreparedPhoto[]) => {
    const current = products.find((p) => p.id === productId);
    const urls: string[] = [];
    for (const photo of photos) {
      try { urls.push(await uploadGroceryProductPhoto(productId, photo.file)); }
      catch (e) { throw new Error(L("Photo could not be saved: ", "تصویر محفوظ نہیں ہوئی: ") + (e instanceof Error ? e.message : L("try again", "دوبارہ کوشش کریں"))); }
    }
    if (!urls.length) return;
    const { error } = await supabase.from("grocery_products").update(mergeProductPhotos(current || {}, urls)).eq("id", productId).select("id").single();
    if (error) throw new Error(error.message);
    toast.success(L(`${urls.length} photos saved`, `${urls.length} تصاویر محفوظ`));
    await fetchData();
  };


   const addProduct = async () => {
     if (!newProduct.name.trim() || !newProduct.price) { toast.error(L("Name & price required", "نام اور قیمت درکار")); return; }
     const sizes = newProduct.sizes.split(",").map((value) => value.trim()).filter(Boolean);
     const colors = newProduct.colors.split(",").map((value) => value.trim()).filter(Boolean);
     const variants = [...sizes, ...colors].map((label, index) => ({ id: `${index + 1}`, label, size: sizes.includes(label) ? label : undefined, color: colors.includes(label) ? label : undefined }));
     const specs = Object.fromEntries(Object.entries({ برانڈ: newProduct.brand, SKU: newProduct.sku, وزن: newProduct.weight, پیمائش: newProduct.dimensions, مواد: newProduct.material, وولٹیج: newProduct.voltage, "پاور (واٹ)": newProduct.power, وارنٹی: newProduct.warranty, "اسکرین سائز": newProduct.screen_size, RAM: newProduct.ram, اسٹوریج: newProduct.storage, ...(newProduct.extraSpecs || {}) }).filter(([, value]) => String(value || "").trim()));
      const { data: createdProduct, error } = await supabase.from("grocery_products").insert({
        store_id: id, name: newProduct.name.trim(), price: Number(newProduct.price), category: newProduct.category, unit: newProduct.unit || null,
        discount_price: newProduct.discount_price ? Number(newProduct.discount_price) : null, is_special_offer: !!newProduct.discount_price,
        description: newProduct.description?.trim() || null, image_url: newProduct.image_url || null, brand: newProduct.brand.trim() || null,
        sku: newProduct.sku.trim() || null, weight: newProduct.weight.trim() || null, weight_kg: newProduct.weight_kg ? Number(newProduct.weight_kg) : null,
        shipping_class: newProduct.shipping_class || "standard", stock_qty: newProduct.stock_qty ? Number(newProduct.stock_qty) : null,
        tags: newProduct.tags.split(",").map((value) => value.trim()).filter(Boolean), variants, specs,
        barcode: newProduct.barcode?.trim() || null, catalog_item_id: newProduct.catalog_item_id || null,
        ...(newProduct.catalogImages?.length ? { image_url: newProduct.image_url || newProduct.catalogImages[0], images: newProduct.catalogImages } : {}),
      }).select("id").single();
     if (error || !createdProduct) { toast.error(error?.message || L("Product could not be added", "پروڈکٹ شامل نہیں ہو سکی")); return; }
     const imageUrls = await Promise.all((newProduct.imageFiles || []).map(async (file) => {
       try { return await uploadGroceryProductPhoto(createdProduct.id, file); }
       catch (error) { toast.error(L("Product added, but the photo was not saved: ", "پروڈکٹ شامل ہو گئی، مگر تصویر محفوظ نہیں ہوئی: ") + (error instanceof Error ? error.message : L("try again", "دوبارہ کوشش کریں"))); return null; }
     }));
     const validImages = imageUrls.filter((url): url is string => Boolean(url));
     const allImages = [...(newProduct.catalogImages || []), ...validImages].slice(0, 8);
     if (validImages.length > 0) { const { error: imageError } = await supabase.from("grocery_products").update({ image_url: newProduct.image_url || allImages[0], images: allImages }).eq("id", createdProduct.id); if (imageError) toast.error(imageError.message); }
     // Own photo + not from the catalog: send to admin so the standard catalog grows from real shop photos.
     if (!newProduct.catalog_item_id && validImages.length > 0 && newProduct.suggestToCatalog) {
       await (supabase as any).from("catalog_suggestions").insert({ product_id: createdProduct.id, store_id: id, name: newProduct.name.trim(), brand: newProduct.brand.trim() || null,
         category: newProduct.category, unit: newProduct.unit || null, barcode: newProduct.barcode?.trim() || null, description: newProduct.description?.trim() || null, specs, images: validImages });
     }
     toast.success(L("Product added", "پروڈکٹ شامل"));
     setNewProduct({ name: "", price: "", category: "General", unit: "piece", discount_price: "", description: "", image_url: "", imageFiles: [], brand: "", sku: "", weight: "", weight_kg: "", shipping_class: "standard", dimensions: "", material: "", voltage: "", power: "", warranty: "", screen_size: "", ram: "", storage: "", stock_qty: "", tags: "", colors: "", sizes: "", barcode: "", catalog_item_id: null, catalogImages: [], extraSpecs: {}, suggestToCatalog: true });
     setShowAddProduct(false); fetchData();
   };

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">{L("Loading...", "لوڈ ہو رہا ہے...")}</div>;
  if (!store) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">{L("Store not found", "اسٹور نہیں ملا")}</div>;

  const minimumOrder = (store as any)?.minimum_order || 0;
  const storeCartTotal = cartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Minimum Order Notice */}
      {minimumOrder > 0 && !isOwner && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border-b border-yellow-200 dark:border-yellow-800 px-4 py-2 text-center">
          <p className="text-xs font-bold text-yellow-700 dark:text-yellow-400">
            ⚠️ {L("Minimum Order", "کم از کم آرڈر")}: Rs {minimumOrder}
          </p>
        </div>
      )}
      {/* Store Header */}
      <StoreBanner
        store={store}
        isOwner={isOwner}
        storeId={store.id}
        onRefresh={fetchData}
        categories={store.store_type === "wholesale" ? BAZAR_CATEGORIES : GROCERY_CATEGORIES}
        showAddProduct={showAddProduct}
        setShowAddProduct={setShowAddProduct}
        newProduct={newProduct}
        setNewProduct={setNewProduct}
        addProduct={addProduct}
        onNavigateBack={() => navigate(store.store_type === "wholesale" ? "/bazar" : "/grocery")}
      />

      {/* Category Chips - Sticky */}
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border/50 px-4 py-3 overflow-x-auto shadow-sm">
        <div className="flex gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-all duration-200 ${
                activeCategory === cat
                  ? "bg-gradient-to-r from-primary to-primary/80 text-primary-foreground shadow-md shadow-primary/30 scale-105"
                  : "bg-secondary/70 text-foreground hover:bg-secondary"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {isOwner && store && (
        <div className="px-4 pt-3">
          <button onClick={() => navigate(`/qr-poster?name=${encodeURIComponent(store.name)}&path=${encodeURIComponent(`/grocery/${store.id}`)}`)} className="w-full rounded-xl border border-primary bg-primary/10 p-2.5 text-sm font-bold text-primary">
            📱 {L("Print counter QR poster", "کاؤنٹر کے لیے QR پوسٹر پرنٹ کریں")}
          </button>
        </div>
      )}
      {isOwner && newOrderCount > 0 && (
        <button onClick={dismissAlert} className="fixed inset-x-3 top-3 z-50 rounded-2xl bg-primary p-3 text-sm font-bold text-primary-foreground shadow-lg">
          🔔 {L("New order received! Open the Orders tab.", "نیا آرڈر آیا ہے! آرڈرز والا ٹیب کھولیں۔")} ({newOrderCount})
        </button>
      )}
      {/* Tabs: Products & Orders */}
      <div className="container mx-auto px-4 pb-6">
        <Tabs defaultValue={new URLSearchParams(location.search).get("tab") || "products"} className="w-full">
          <TabsList className="w-full mb-3 justify-start overflow-x-auto">
            <TabsTrigger value="products" className="flex-1">🛒 {L("Products", "پروڈکٹس")}</TabsTrigger>
            {(!isBazar || isOwner) && (
              <TabsTrigger value="orders" className="flex-1">📋 {L("Orders", "آرڈرز")}{isOwner && pendingCount > 0 && <span className="ms-1 rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground">{pendingCount}</span>}</TabsTrigger>
            )}
            {isOwner && <TabsTrigger value="stock" className="flex-1">📦 {L("Stock", "اسٹاک")}</TabsTrigger>}
            {isOwner && <TabsTrigger value="reels" className="flex-1">🎬 {L("Reels", "ریلز")}</TabsTrigger>}
            {isOwner && <TabsTrigger value="questions">{L("Questions", "سوالات")}</TabsTrigger>}
            {isOwner && <TabsTrigger value="reviews">{L("Reviews", "رائے")}</TabsTrigger>}
            {isOwner && <TabsTrigger value="earnings">💰 {L("Accounts", "حساب")}</TabsTrigger>}
            {isOwner && <TabsTrigger value="settings">{L("Settings", "ترتیبات")}</TabsTrigger>}
          </TabsList>


          <TabsContent value="products">
            {filtered.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{L("No products in this category", "اس کیٹیگری میں کوئی پروڈکٹ نہیں")}</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {filtered.map((product, idx) => {
                  const productVariants = getVariants(product);
                  const selectedKey = selectedVariants[product.id] || (productVariants[0] ? variantKey(productVariants[0], 0) : null);
                  const selectedVariant = productVariants.find((variant: any, index: number) => variantKey(variant, index) === selectedKey);
                  const cartLine = getCartLine(product.id, selectedVariant?.id || selectedVariant?.label || null);
                  const qty = cartLine?.quantity || 0;
                  const isEditing = editingId === product.id;
                  return (
                    <div
                      key={product.id}
                      style={{ animationDelay: `${Math.min(idx * 30, 300)}ms` }}
                      className={`bg-card rounded-2xl border border-border/60 overflow-hidden relative shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 animate-fade-in ${!product.is_available && isOwner ? 'opacity-60' : ''}`}
                    >
                      {product.is_special_offer && product.discount_price && product.price > product.discount_price && (
                        <div className="absolute top-2 left-2 z-10 bg-destructive text-destructive-foreground text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-0.5">
                          <Percent className="w-3 h-3" /> {Math.round(((product.price - product.discount_price) / product.price) * 100)}% {L("off", "آفر")}
                        </div>
                      )}
                      {isOwner && !product.is_available && (
                        <div className="absolute top-2 right-2 z-10 bg-muted text-muted-foreground text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {L("Hidden", "غیر فعال")}
                        </div>
                      )}
                       <div
                         className="aspect-square bg-card flex items-center justify-center overflow-hidden relative cursor-pointer"
                         onClick={() => !isOwner && navigate(`/product/${product.id}`)}
                       >
                          {product.image_url ? (
                            <><img src={img(product.image_url, 360)} onError={(e) => { if (e.currentTarget.src !== product.image_url) e.currentTarget.src = product.image_url; }} alt={product.name} className="relative w-full h-full object-contain p-1.5 bg-card" /></>
                          ) : (
                            <ShoppingBasket className="w-10 h-10 text-muted-foreground/30" />
                          )}
                         {isOwner && (
                          <div className="absolute bottom-1 right-1 flex gap-1">
                            <ProductPhotoUploader compact multiple onDone={async (photos) => { await uploadProductImage(product.id, photos); }} />
                          </div>
                        )}

                      </div>
                       <div className="p-3">
                         <button type="button" className="block max-w-full text-left" onClick={() => !isOwner && navigate(`/product/${product.id}`)}>
                           <h3 dir="auto" className="line-clamp-2 break-words text-sm font-bold text-foreground">{product.name}</h3>
                           {product.description && <p className="text-xs text-muted-foreground truncate">{product.description}</p>}
                         </button>
                        {availableShopQuantity(product) !== null && <p className="mt-1 text-[11px] text-muted-foreground">{L("Available", "دستیاب")}: {availableShopQuantity(product)}</p>}

                        {!isOwner && productVariants.length > 0 && (
                          <button type="button" onClick={() => navigate(`/product/${product.id}`)} className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[9px] font-bold text-accent-foreground">
                            {productVariants.length} {L("options · choose size/color", "آپشنز · سائز/رنگ منتخب کریں")}
                          </button>
                        )}





                        {isEditing ? (
                          <div className="mt-2 space-y-1.5">
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-muted-foreground w-12">{L("Price:", "قیمت:")}</span>
                              <Input type="number" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} className="h-7 text-xs" />
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-muted-foreground w-12">{L("Discount:", "ڈسکاؤنٹ:")}</span>
                              <Input type="number" value={editDiscount} onChange={(e) => setEditDiscount(e.target.value)} placeholder={L("empty = no discount", "خالی = بغیر ڈسکاؤنٹ")} className="h-7 text-xs" />
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-muted-foreground w-12">{L("Weight:", "وزن:")}</span>
                              <Input type="number" inputMode="decimal" value={editWeightKg} onChange={(e) => setEditWeightKg(e.target.value)} placeholder={L("kg with packing", "پیکنگ سمیت کلو")} className="h-7 text-xs" />
                              <span className="text-[10px] text-muted-foreground">kg</span>
                            </div>
                            <p className="text-[10px] text-muted-foreground">{L("Correct weight decides bike or loader and the delivery fare.", "درست وزن سے ہی بائیک یا لوڈر اور کرایہ طے ہوتا ہے۔")}</p>
                            <div className="grid grid-cols-2 gap-1">
                              {([["name", L("Name", "نام")], ["brand", L("Brand", "برانڈ")], ["sku", L("Model", "ماڈل")]] as const).map(([k, label]) => (
                                <Input key={k} value={editInfo[k]} onChange={(e) => setEditInfo((prev) => ({ ...prev, [k]: e.target.value }))} placeholder={label} aria-label={label} className={`h-7 text-xs ${k === "name" ? "col-span-2" : ""}`} />
                              ))}
                              {extraFields(categoryProfile(product.category), (product.specs && typeof product.specs === "object" && !Array.isArray(product.specs)) ? product.specs : {}).map((f) => (
                                <Input key={f.key} value={editInfo[f.key] ?? ""} onChange={(e) => setEditInfo((prev) => ({ ...prev, [f.key]: e.target.value }))} placeholder={f.placeholder || f.label} aria-label={f.label} className="h-7 text-xs" />
                              ))}
                              <Input type="number" value={editInfo.stock} onChange={(e) => setEditInfo((prev) => ({ ...prev, stock: e.target.value }))} placeholder={L("Stock", "اسٹاک")} aria-label={L("Stock", "اسٹاک")} className="h-7 text-xs" />
                            </div>
                            <div>
                              <span className="text-[10px] text-muted-foreground">{L("Details:", "تفصیل:")}</span>
                              <Textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} placeholder={L("Write product details...", "پروڈکٹ کی تفصیل لکھیں...")} rows={3} className="mt-1 text-xs" />
                            </div>
                            <ProductPhotoUploader multiple label={L("Change photo", "تصویر تبدیل کریں")} onDone={(photos) => uploadProductImage(product.id, photos)} />
                            <VariantMatrixEditor product={product} onSaved={fetchData} />
                            <div className="flex gap-1">
                              <Button size="sm" className="h-6 text-xs flex-1" onClick={() => savePrice(product.id)}>
                                <Check className="w-3 h-3 mr-0.5" /> {L("Save", "محفوظ")}
                              </Button>
                              <Button size="sm" variant="outline" className="h-6 text-xs" onClick={() => setEditingId(null)}>
                                <X className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between mt-2">
                            <div>
                              {product.wholesale_price || product.discount_price ? (
                                <>
                                  <span className="text-sm font-extrabold text-destructive">Rs {product.wholesale_price || product.discount_price}</span>
                                  <span className="text-xs text-muted-foreground line-through ml-1">Rs {product.price}</span>
                                </>
                              ) : (
                                <span className="text-sm font-extrabold text-primary">Rs {product.price}</span>
                              )}
                              {product.unit && <span className="text-xs text-muted-foreground">/{product.unit}</span>}
                            </div>
                            {isOwner ? (
                              <div className="flex gap-0.5 flex-wrap">
                                <button className="w-7 h-7 rounded-full bg-accent flex items-center justify-center" onClick={() => moveProduct(product.id, "up")} title={L("Move Up", "اوپر")}>
                                  <ArrowUp className="w-3 h-3 text-foreground" />
                                </button>
                                <button className="w-7 h-7 rounded-full bg-accent flex items-center justify-center" onClick={() => moveProduct(product.id, "down")} title={L("Move Down", "نیچے")}>
                                  <ArrowDown className="w-3 h-3 text-foreground" />
                                </button>
                                <button className="w-7 h-7 rounded-full bg-accent flex items-center justify-center" onClick={() => startEdit(product)}>
                                  <Pencil className="w-3 h-3 text-foreground" />
                                </button>
                                <button className="w-7 h-7 rounded-full bg-accent flex items-center justify-center" onClick={() => toggleAvailable(product.id, product.is_available)}>
                                  {product.is_available ? <X className="w-3 h-3 text-destructive" /> : <Check className="w-3 h-3 text-primary" />}
                                </button>
                                <button className="w-7 h-7 rounded-full bg-destructive/10 flex items-center justify-center" onClick={() => deleteProduct(product.id)}>
                                  <Trash2 className="w-3 h-3 text-destructive" />
                                </button>
                              </div>
                            ) : qty === 0 ? (
                              <Button size="sm" className="h-8 w-8 p-0 rounded-full" onClick={() => handleAdd(product)}>
                                <Plus className="w-4 h-4" />
                              </Button>
                            ) : (
                              <div className="flex items-center gap-1">
                                <button className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center" onClick={() => cartLine && updateQuantity(cartLine.id, qty - 1)}>
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="text-sm font-bold w-5 text-center">{qty}</span>
                                <button className="w-7 h-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center" onClick={() => handleAdd(product)}>
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            )}

                            {/* Minimum order warning under product */}
                            {minimumOrder > 0 && qty > 0 && storeCartTotal < minimumOrder && !isOwner && (
                              <p className="text-[9px] text-destructive font-bold mt-1 col-span-full">
                                {L(`Add Rs ${minimumOrder - storeCartTotal} more`, `Rs ${minimumOrder - storeCartTotal} اور شامل کریں`)}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {(!isBazar || isOwner) && (
          <TabsContent value="orders">
            {isOwner ? (
              <>
                <ShopkeeperCartOrders storeId={store.id} />
                <ShopkeeperListOrders storeId={store.id} />
              </>
            ) : (
              <div className="space-y-2">
                <PhotoListOrder storeId={store.id} storeName={store.name} advancePercent={store.advance_percent || 0} />
                <CustomerListOrders storeId={store.id} />
              </div>
            )}
          </TabsContent>
          )}
          {isOwner && (
            <TabsContent value="reels">
              <MyReelsManager restrictSourceId={store.id} />
            </TabsContent>
          )}
          {isOwner && (
            <TabsContent value="stock">
              <StoreInventoryTools storeId={store.id} products={products} categories={isBazar ? BAZAR_CATEGORIES : GROCERY_CATEGORIES} onChanged={fetchData} mode={store.store_type === "wholesale" ? "bazar" : "grocery"} storeCategory={store.category} />
            </TabsContent>
          )}
          {isOwner && <TabsContent value="questions"><ShopQuestions storeId={store.id} /></TabsContent>}
          {isOwner && <TabsContent value="reviews"><VendorReviewsPanel kind="grocery" /></TabsContent>}
          {isOwner && <TabsContent value="earnings"><div className="space-y-2.5"><ShopSalesRecord storeId={id!} /><EarningsPanel kind={store.store_type === "wholesale" ? "wholesale" : "grocery"} /></div></TabsContent>}
          {isOwner && <TabsContent value="settings"><ShopOrderSettings store={store} onChanged={fetchData} /></TabsContent>}
        </Tabs>

      </div>

      <BottomTabBar />
    </div>
  );
};

export default GroceryStoreDetail;
