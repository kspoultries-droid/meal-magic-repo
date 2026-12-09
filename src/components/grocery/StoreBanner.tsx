import { img } from "@/lib/imageUrl";
import { Zap, Smartphone, Shirt, Footprints, Wrench, Sparkles, Gift, BookOpen, Store as StoreIcon, ShoppingBasket, Star, Clock, Pencil, Camera, Plus, Palette, ArrowLeft, Link, Share2, Copy, Download, MessageCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useState, type Dispatch, type SetStateAction } from "react";
import ProductPhotoUploader from "@/components/media/ProductPhotoUploader";
import PhotoTips from "@/components/media/PhotoTips";
import AiSetupAssistant from "@/components/ai/AiSetupAssistant";
import ProductQuickFill from "@/components/grocery/ProductQuickFill";
import { isFreshFoodCategory } from "@/lib/productFormFields";
import { categoryProfile } from "@/lib/categoryProfile";
import { tr } from "@/lib/i18n/tr";
import BannerPicker from "@/components/media/BannerPicker";


// Grocery collage images per category
import attaRice from "@/assets/grocery/atta-rice.jpg";
import oil from "@/assets/grocery/oil.jpg";
import dal from "@/assets/grocery/dal.jpg";
import spices from "@/assets/grocery/spices.jpg";
import tea from "@/assets/grocery/tea.jpg";
import sugar from "@/assets/grocery/sugar.jpg";
import fruits from "@/assets/grocery/fruits.jpg";
import vegetables from "@/assets/grocery/vegetables.jpg";
import milk from "@/assets/grocery/milk.jpg";
import beverages from "@/assets/grocery/beverages.jpg";
import chicken from "@/assets/meat/whole-chicken.jpg";
import mutton from "@/assets/meat/mutton.jpg";
import fish from "@/assets/meat/fish.jpg";
import eggs from "@/assets/meat/eggs.jpg";
import ghee from "@/assets/grocery/ghee.jpg";
import biscuits from "@/assets/grocery/biscuits.jpg";
import bzElectronics from "@/assets/bazar/electronics.jpg";
import bzMobiles from "@/assets/bazar/mobiles.jpg";
import bzClothing from "@/assets/bazar/clothing.jpg";
import bzShoes from "@/assets/bazar/shoes.jpg";
import bzHardware from "@/assets/bazar/hardware.jpg";
import bzBeauty from "@/assets/bazar/beauty.jpg";
import bzGeneral from "@/assets/bazar/general.jpg";

// Category photo for the Bazar auto banner
const autoBannerPhoto = (cat: string) => {
  const c = (cat || "").toLowerCase();
  if (/mobile|tablet|laptop/.test(c)) return bzMobiles;
  if (/electric|electronic|battery|solar/.test(c)) return bzElectronics;
  if (/cloth|fashion|garment/.test(c)) return bzClothing;
  if (/shoe/.test(c)) return bzShoes;
  if (/tool|hardware|paint|sanitary/.test(c)) return bzHardware;
  if (/cosmetic|beauty/.test(c)) return bzBeauty;
  return bzGeneral;
};

const COLLAGE_SETS: Record<string, string[]> = {
  General: [attaRice, oil, dal, spices, tea, sugar, ghee, biscuits],
  Fruits: [fruits, beverages, tea, sugar, oil, milk, dal, spices],
  Vegetables: [vegetables, fruits, oil, spices, dal, attaRice, sugar, tea],
  Dairy: [milk, ghee, beverages, biscuits, sugar, tea, oil, dal],
  "Eggs & Meat": [chicken, mutton, fish, eggs, spices, oil, dal, attaRice],
  "Atta & Rice": [attaRice, dal, sugar, oil, ghee, spices, tea, biscuits],
  Beverages: [beverages, tea, milk, sugar, biscuits, fruits, oil, dal],
  Snacks: [biscuits, beverages, tea, sugar, fruits, oil, spices, dal],
  Cleaning: [oil, sugar, dal, spices, tea, attaRice, ghee, biscuits],
  "Personal Care": [milk, beverages, tea, sugar, oil, dal, spices, biscuits],
};

// Auto banner for Bazar shops: picks an icon/motif from the shop category so a new shop looks finished instantly
const autoBannerIcon = (cat: string) => {
  const c = (cat || "").toLowerCase();
  if (/electric|electronic|hardware/.test(c)) return Zap;
  if (/mobile|tablet|laptop/.test(c)) return Smartphone;
  if (/cloth|fashion|garment/.test(c)) return Shirt;
  if (/shoe/.test(c)) return Footprints;
  if (/tool/.test(c)) return Wrench;
  if (/cosmetic|beauty/.test(c)) return Sparkles;
  if (/gift|toy/.test(c)) return Gift;
  if (/station|book/.test(c)) return BookOpen;
  return StoreIcon;
};

const BANNER_THEMES: Record<string, { gradient: string; label: string }> = {
  none: { gradient: "", label: "🚫 بغیر / None" },
  light: { gradient: "from-black/20 to-black/10", label: "🌤 ہلکا / Light" },
  dark: { gradient: "from-black/50 to-black/30", label: "🌑 گہرا / Dark" },
};

const NAME_SIZES: Record<string, { className: string; label: string }> = {
  small: { className: "text-lg", label: "چھوٹا / Small" },
  medium: { className: "text-xl", label: "درمیانہ / Medium" },
  large: { className: "text-2xl", label: "بڑا / Large" },
  xlarge: { className: "text-3xl", label: "بہت بڑا / X-Large" },
};

const NAME_STYLES: Record<string, { className: string; label: string }> = {
  bold: { className: "font-extrabold", label: "بولڈ / Bold" },
  italic: { className: "font-bold italic", label: "اٹالک / Italic" },
  uppercase: { className: "font-extrabold uppercase tracking-wider", label: "بڑے حروف / UPPERCASE" },
  light: { className: "font-light", label: "ہلکا / Light" },
  fancy: { className: "font-extrabold tracking-tight", label: "فینسی / Fancy" },
};

interface StoreBannerProps {
  store: any;
  isOwner: boolean;
  storeId: string;
  onRefresh: () => void;
  categories: string[];
  showAddProduct: boolean;
  setShowAddProduct: (v: boolean) => void;
  newProduct: any;
  setNewProduct: Dispatch<SetStateAction<any>>;
  addProduct: () => void | Promise<void>;
  onNavigateBack: () => void;
}

const StoreBanner = ({
  store, isOwner, storeId, onRefresh, categories: groceryCategories,
  showAddProduct, setShowAddProduct, newProduct, setNewProduct, addProduct, onNavigateBack
}: StoreBannerProps) => {
  const [savingProduct, setSavingProduct] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [showDeliveryEditor, setShowDeliveryEditor] = useState(false);
  const [deliveryDraft, setDeliveryDraft] = useState("");
  const [deliverySaving, setDeliverySaving] = useState(false);
  const editDelivery = () => { setDeliveryDraft(store.delivery_time || ""); setShowDeliveryEditor(true); };
  const saveDelivery = async () => {
    setDeliverySaving(true);
    const { error } = await supabase.from("grocery_stores").update({ delivery_time: deliveryDraft.trim() || null }).eq("id", storeId).select("id").single();
    setDeliverySaving(false);
    if (error) { toast.error("وقت محفوظ نہیں ہوا: " + error.message); return; }
    setShowDeliveryEditor(false);
    toast.success("ڈیلیوری وقت محفوظ ہو گیا / Delivery estimate saved");
    onRefresh();
  };
  
  const theme = BANNER_THEMES[store.banner_theme] || BANNER_THEMES.none;
  const nameStyle = NAME_STYLES[store.name_style] || NAME_STYLES.bold;
  const nameSize = NAME_SIZES[store.name_size] || NAME_SIZES.medium;
  const nameColor = store.name_color || "#ffffff";
  const collageImages = COLLAGE_SETS[store.category] || COLLAGE_SETS.General;

  // Product form: category list and category-aware optional fields
  const productCategories = Array.from(new Set([...groceryCategories, "Electronics", "Mobiles", "Clothing", "Shoes", "Home & Kitchen", "Beauty", "Sports", "Toys", "Hardware", "Other"]));
  const profile = categoryProfile(newProduct.category);
  const isClothingCat = profile.hasSizes;
  const isTechCat = profile.isTech;
  // Fresh/prepared food: no barcode, SKU, material, warranty or parcel class.
  const isFoodCat = isFreshFoodCategory(newProduct.category);

  const updateStore = async (updates: Record<string, any>) => {
    const { error } = await supabase.from("grocery_stores").update(updates).eq("id", storeId);
    if (error) { toast.error("اپڈیٹ ناکام: " + error.message); return; }
    toast.success("اپڈیٹ ہو گیا / Updated");
    onRefresh();
  };

  return (
    <div className="relative">
      {/* Back Button */}
      <div className="absolute top-4 left-4 z-20">
        <Button variant="ghost" size="icon" className="bg-card/80 backdrop-blur" onClick={onNavigateBack}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
      </div>

      <div className="relative isolate overflow-hidden">
        {store.image_url ? (
          <img src={img(store.image_url, 960)} alt={store.name} className="h-56 w-full object-cover sm:h-72" />
        ) : store.store_type === "wholesale" ? (() => { const Icon = autoBannerIcon(store.category); return (
          <div className="relative h-56 w-full overflow-hidden bg-muted sm:h-72">
            <img src={autoBannerPhoto(store.category)} alt="" width={1536} height={768} className="absolute inset-0 size-full object-cover" />
            <div className="absolute right-4 top-14 flex items-center gap-2 rounded-full bg-card/90 px-3 py-1.5 shadow-elegant backdrop-blur">
              <Icon className="size-4 text-primary" />
              <span className="max-w-[40vw] truncate text-[11px] font-extrabold text-foreground">{store.category}</span>
            </div>
          </div>); })()
        : (
          <div className="grid h-56 w-full grid-cols-4 grid-rows-2 sm:h-72">
            {collageImages.slice(0, 8).map((img, i) => <img key={i} src={img} alt="" className="h-full w-full object-cover" />)}
          </div>
        )}
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4 sm:p-6">
          <div />
        </div>
      </div>

       {/* Store details and owner controls */}
       <div className="border-b bg-card px-4 py-3">
         <div className="mb-2 min-w-0">
           <p className="mb-1 flex items-center gap-1 text-[11px] font-bold text-primary"><ShoppingBasket className="size-3.5" /> {(store as any).is_approved ? tr("Platform approved", "پلیٹ فارم سے منظور") : tr("Platform approval required", "پلیٹ فارم کی منظوری درکار ہے")}</p>
           <div className="flex items-start gap-2">
             <h1 className={`${nameSize.className} ${nameStyle.className} min-w-0 flex-1 break-words leading-tight text-foreground`}>{store.name}</h1>
           </div>
           {isOwner && <div className="mt-2"><BannerPicker vertical={store.store_type === "wholesale" ? "wholesale" : "grocery"} category={store.category} hasBanner={!!store.image_url} folder="store-banners" recordId={storeId} onSave={async (url) => { const { data: saved, error } = await supabase.from("grocery_stores").update({ image_url: url }).eq("id", storeId).select("id").single(); if (error || !saved) throw new Error(error?.message || tr("Banner not saved", "بینر محفوظ نہیں ہو سکا")); onRefresh(); }} /></div>}
         </div>
         <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
           <span className="flex items-center gap-1"><Star className="size-4 text-primary" /> {store.rating || tr("New", "نئی")}</span>
           <span className="flex items-center gap-1">
             <Clock className="size-4" /> {store.delivery_time ? tr(`Delivery: ${store.delivery_time}`, `ڈیلیوری: ${store.delivery_time}`) : tr("Delivery time not set", "ڈیلیوری وقت مقرر نہیں")}
             {isOwner && <Button size="icon" variant="ghost" className="size-8" aria-label="ڈیلیوری وقت تبدیل کریں" onClick={editDelivery}><Pencil className="size-4" /></Button>}
           </span>
           <span className="flex items-center gap-1 font-semibold text-foreground">
             {store.category}
           </span>
           
         </div>

        <Dialog open={showDeliveryEditor} onOpenChange={(open) => { if (!deliverySaving) setShowDeliveryEditor(open); }}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>{tr("Delivery estimate", "ڈیلیوری کا اندازاً وقت")}</DialogTitle></DialogHeader>
            <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void saveDelivery(); }}>
              <label className="block space-y-2 text-sm"><span>{tr("Time", "وقت")}</span><Input value={deliveryDraft} onChange={(event) => setDeliveryDraft(event.target.value)} placeholder={tr("e.g. 45–60 min or 2–3 days", "مثلاً 45–60 منٹ یا 2–3 دن")} disabled={deliverySaving} /></label>
              <div className="flex gap-2"><Button type="button" variant="outline" disabled={deliverySaving} onClick={() => setDeliveryDraft("")}>{tr("Clear", "وقت ہٹائیں")}</Button><Button type="submit" className="flex-1" disabled={deliverySaving}>{deliverySaving ? tr("Saving…", "محفوظ ہو رہا ہے…") : tr("Save", "محفوظ کریں")}</Button></div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Shop Timing & Open/Close Toggle for Owner */}
        {isOwner && (
          <div className="mt-2 flex items-center gap-3 flex-wrap bg-secondary/50 rounded-lg px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-muted-foreground">🕐 {tr("Timing:", "ٹائمنگ:")}</span>
              <input
                type="time"
                className="h-7 text-xs border rounded-md px-2 bg-background text-foreground"
                defaultValue={(store as any).opening_time || "08:00"}
                onChange={async (e) => {
                  await updateStore({ opening_time: e.target.value } as any);
                }}
              />
              <span className="text-xs text-muted-foreground">{tr("to", "سے")}</span>
              <input
                type="time"
                className="h-7 text-xs border rounded-md px-2 bg-background text-foreground"
                defaultValue={(store as any).closing_time || "22:00"}
                onChange={async (e) => {
                  await updateStore({ closing_time: e.target.value } as any);
                }}
              />
            </div>
            <button
              disabled={!(store as any).is_approved}
              onClick={() => updateStore({ is_active: !store.is_active })}
              className={`text-xs font-bold px-3 py-1.5 rounded-full transition-colors ${
                store.is_active
                  ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                  : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
              }`}
            >
              {!(store as any).is_approved ? tr("Platform approval required", "پلیٹ فارم کی منظوری درکار ہے") : store.is_active ? tr("🟢 Open", "🟢 کھلی ہے") : tr("🔴 Closed", "🔴 بند ہے")}
            </button>
          </div>
        )}

        {/* Show closed notice to customers */}
        {!isOwner && !store.is_active && (
          <div className="mt-2 bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-400 text-xs font-bold px-3 py-2 rounded-lg text-center">
            {tr("🔴 Shop is currently closed", "🔴 دکان ابھی بند ہے")}
            {(store as any).opening_time && (store as any).closing_time && (
              <span className="block mt-0.5 font-normal">
                {tr("Timing:", "ٹائمنگ:")} {(store as any).opening_time} - {(store as any).closing_time}
              </span>
            )}
          </div>
        )}

        {/* Show timing to customers when open */}
        {!isOwner && store.is_active && (store as any).opening_time && (store as any).closing_time && (
          <p className="text-[11px] text-muted-foreground mt-1">
            🕐 {tr("Timing:", "ٹائمنگ:")} {(store as any).opening_time} - {(store as any).closing_time}
          </p>
        )}

        {isOwner && (
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border border-border bg-secondary/30 p-2 [&>*]:w-full [&_button]:w-full [&_button]:h-10">
            <p className="col-span-2 text-[11px] font-bold text-muted-foreground">👑 {tr("Shop tools", "دکان کے فوری کام")}</p>
            
            {/* Theme Picker */}
            <Dialog open={showThemePicker} onOpenChange={setShowThemePicker}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline" className="h-7 text-xs">
                  <Palette className="me-1 h-4 w-4" /> {tr("Theme", "تھیم")}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-sm">
                <DialogHeader><DialogTitle>{tr("Banner theme", "بینر تھیم")}</DialogTitle></DialogHeader>
                <div className="space-y-4">
                  {/* Overlay */}
                  <div>
                    <p className="text-sm font-medium mb-2">اوورلے / Overlay</p>
                    <div className="flex gap-2">
                      {Object.entries(BANNER_THEMES).map(([key, t]) => (
                        <button
                          key={key}
                          onClick={() => updateStore({ banner_theme: key })}
                          className={`px-3 py-2 rounded-lg text-xs font-bold border-2 transition-all ${
                            store.banner_theme === key ? "border-primary ring-2 ring-primary/30" : "border-transparent"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Name Size */}
                  <div>
                    <p className="text-sm font-medium mb-2">نام کا سائز / Name Size</p>
                    <div className="flex gap-2 flex-wrap">
                      {Object.entries(NAME_SIZES).map(([key, s]) => (
                        <button
                          key={key}
                          onClick={() => updateStore({ name_size: key })}
                          className={`px-3 py-2 rounded-lg text-xs font-bold border-2 transition-all ${
                            store.name_size === key ? "border-primary ring-2 ring-primary/30" : "border-transparent"
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Name Color */}
                  <div>
                    <p className="text-sm font-medium mb-2">نام کا رنگ / Name Color</p>
                    <div className="flex gap-2 flex-wrap">
                      {["#ffffff", "#FFD700", "#00FF88", "#FF6B6B", "#87CEEB", "#FFA500", "#E0E0E0", "#FF69B4"].map(color => (
                        <button
                          key={color}
                          onClick={() => updateStore({ name_color: color })}
                          className={`w-8 h-8 rounded-full border-2 transition-all ${
                            nameColor === color ? "border-primary ring-2 ring-primary/30 scale-110" : "border-muted"
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Name Style */}
                  <div>
                    <p className="text-sm font-medium mb-2">نام کا اسٹائل / Name Style</p>
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(NAME_STYLES).map(([key, s]) => (
                        <button
                          key={key}
                          onClick={() => updateStore({ name_style: key })}
                          className={`px-3 py-2 rounded-lg text-sm border-2 transition-all ${s.className} ${
                            store.name_style === key ? "border-primary bg-primary/10" : "border-muted"
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Slug / Store Link */}
                  <div>
                    <p className="text-sm font-medium mb-2">اسٹور لنک / Store Link</p>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">/store/</span>
                      <Input
                        className="h-8 text-sm flex-1"
                        defaultValue={store.slug || ""}
                        placeholder="my-store"
                        onBlur={async (e) => {
                          const val = e.target.value.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
                          if (!val) { toast.error("لنک خالی نہیں ہو سکتا"); return; }
                          if (val === store.slug) return;
                          const { error } = await supabase.from("grocery_stores").update({ slug: val }).eq("id", storeId);
                          if (error) {
                            toast.error(error.message.includes("duplicate") ? "یہ لنک پہلے سے استعمال ہو رہا ہے" : error.message);
                            return;
                          }
                          toast.success("لنک اپڈیٹ ہو گیا");
                          onRefresh();
                        }}
                      />
                    </div>
                    {store.slug && (
                      <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                        <Link className="w-3 h-3" />
                        {window.location.origin}/store/{store.slug}
                      </p>
                    )}
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            {/* Share Buttons */}
            {store.slug && (
              <>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => {
                  const storeUrl = `${window.location.origin}/store/${store.slug}`;
                  const appUrl = `${window.location.origin}/install`;
                  const msg = `🛒 *${store.name}* پر آرڈر کریں!\n\n📱 اسٹور لنک:\n${storeUrl}\n\n📥 ایپ ڈاؤنلوڈ کریں:\n${appUrl}`;
                  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
                }}>
                  <MessageCircle className="h-4 w-4" /> {tr("WhatsApp", "واٹس ایپ")}
                </Button>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => {
                  const storeUrl = `${window.location.origin}/store/${store.slug}`;
                  navigator.clipboard.writeText(storeUrl);
                  toast.success(tr("Link copied", "لنک کاپی ہو گیا"));
                }}>
                  <Copy className="h-4 w-4" /> {tr("Copy link", "لنک کاپی")}
                </Button>
              </>
            )}

            <Dialog open={showAddProduct} onOpenChange={setShowAddProduct}>
              <DialogTrigger asChild><Button size="sm" className="col-span-2 h-10 text-sm font-bold"><Plus className="me-1 h-4 w-4" /> {tr("Add product", "پروڈکٹ شامل کریں")}</Button></DialogTrigger>
              <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
                <DialogHeader><DialogTitle>{tr("Add product", "نئی پروڈکٹ")}</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <p className="rounded-lg bg-primary/5 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">{tr("For bulk setup, open Stock → Catalog for a starter pack, or import Excel/CSV.", "اجتماعی سیٹنگ کے لیے اسٹاک ← فہرست سے اسٹارٹر پیک تیار کریں یا Excel/CSV درآمد کریں۔")}</p>
                  {!isFoodCat && <ProductQuickFill categories={productCategories} onFill={(patch) => setNewProduct((prev: any) => {
                    const { imageFiles, extraSpecs, ...rest } = patch;
                    const clean = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined && v !== ""));
                    return { ...prev, ...clean, catalog_item_id: patch.catalog_item_id === undefined ? prev.catalog_item_id : patch.catalog_item_id,
                      catalogImages: patch.catalogImages ?? (patch.catalog_item_id === null ? [] : prev.catalogImages),
                      extraSpecs: extraSpecs ?? prev.extraSpecs, imageFiles: imageFiles?.length ? [...(prev.imageFiles || []), ...imageFiles].slice(0, 8) : prev.imageFiles };
                  })} />}
                  {newProduct.catalogImages?.length > 0 && <div className="flex gap-1.5 overflow-x-auto">{newProduct.catalogImages.map((u: string) => <img key={u} src={u} alt="" className="h-14 w-14 shrink-0 rounded-md border object-contain bg-muted" />)}<p className="self-center text-[10px] text-muted-foreground">تصدیق شدہ اصل تصاویر لگ جائیں گی</p></div>}<div className="space-y-2 rounded-lg border bg-muted/40 p-2"><label className="text-xs font-bold">{tr("Product photos (up to 8)", "پروڈکٹ کی تصاویر (8 تک)")}</label><p className="text-[10px] text-muted-foreground">{tr("One clear front photo is enough; additional photos are optional.", "سامنے سے 1 صاف تصویر کافی ہے؛ مزید تصاویر اختیاری ہیں۔")}</p><ProductPhotoUploader multiple label={tr("Add photos", "تصاویر شامل کریں")} onDone={(photos) => setNewProduct((previous: any) => ({ ...previous, imageFiles: [...(previous.imageFiles || []), ...photos.map((photo) => photo.file)].slice(0, 8) }))} />{newProduct.imageFiles?.length > 0 && <div className="flex gap-1.5 overflow-x-auto">{newProduct.imageFiles.map((f: File, i: number) => <div key={i} className="relative shrink-0"><img src={URL.createObjectURL(f)} alt="" className="h-14 w-14 rounded-md border bg-card object-contain" /><button type="button" aria-label="remove" onClick={() => setNewProduct((prev: any) => ({ ...prev, imageFiles: prev.imageFiles.filter((_: File, j: number) => j !== i) }))} className="absolute -right-1 -top-1 h-5 w-5 rounded-full bg-destructive text-[10px] text-destructive-foreground">✕</button></div>)}</div>}<details><summary className="text-xs text-muted-foreground">{tr("Photo guidance", "تصویر کی رہنمائی")}</summary><PhotoTips /></details></div>
                  {newProduct.extraSpecs && Object.keys(newProduct.extraSpecs).length > 0 && <div className="rounded-lg border bg-card p-2 text-[11px]">{Object.entries(newProduct.extraSpecs).map(([k, v]) => <div key={k} className="flex items-center gap-1"><span className="w-24 shrink-0 text-muted-foreground">{k}</span><input className="flex-1 rounded border bg-background px-1 py-0.5" value={String(v)} onChange={(e) => setNewProduct((prev: any) => ({ ...prev, extraSpecs: { ...prev.extraSpecs, [k]: e.target.value } }))} /></div>)}</div>}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input placeholder="نام / Product name *" value={newProduct.name} onChange={(e) => setNewProduct({...newProduct, name: e.target.value})} />
                    <Input placeholder="قیمت / Price (Rs) *" type="number" value={newProduct.price} onChange={(e) => setNewProduct({...newProduct, price: e.target.value})} />
                    <Input placeholder="ڈسکاؤنٹ قیمت / Sale price" type="number" value={newProduct.discount_price} onChange={(e) => setNewProduct({...newProduct, discount_price: e.target.value})} />
                    <select className="w-full rounded-md border bg-background p-2 text-sm text-foreground" value={newProduct.category} onChange={(e) => setNewProduct({...newProduct, category: e.target.value})}>{productCategories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}</select>
                    <Input list="unit-options" placeholder="یونٹ / Unit — piece, kg, litre" value={newProduct.unit} onChange={(e) => setNewProduct({...newProduct, unit: e.target.value})} />
                    <Input placeholder="اسٹاک / Stock" type="number" value={newProduct.stock_qty} onChange={(e) => setNewProduct({...newProduct, stock_qty: e.target.value})} />
                  </div>
                  <datalist id="unit-options"><option value="piece" /><option value="kg" /><option value="g" /><option value="litre" /><option value="ml" /><option value="dozen" /><option value="pack" /><option value="box" /><option value="meter" /><option value="set" /></datalist>
                  {!isFoodCat && <div className="grid gap-2 sm:grid-cols-2">
                    <Input placeholder="ڈیلیوری وزن / Weight (kg)" type="number" step="0.1" min="0.1" value={newProduct.weight_kg} onChange={(e) => setNewProduct({...newProduct, weight_kg: e.target.value})} />
                    <select className="w-full rounded-md border bg-background p-2 text-sm text-foreground" value={newProduct.shipping_class} onChange={(e) => setNewProduct({...newProduct, shipping_class: e.target.value})}><option value="standard">عام پارسل / Standard</option><option value="fragile">نازک / Fragile</option><option value="bulk">بلک / Bulk</option><option value="oversized">بڑا سامان / Oversized</option></select>
                  </div>}
                  {isClothingCat && (
                    <div><p className="mb-2 text-xs font-extrabold text-foreground">{profile.kind === "shoes" || profile.kind === "clothes" ? "لباس / جوتے — سائز اور رنگ" : "سائز اور رنگ"}</p><div className="grid gap-2 sm:grid-cols-2"><Input placeholder="سائز / Sizes — S, M, L, 40, 41" value={newProduct.sizes} onChange={(e) => setNewProduct({...newProduct, sizes: e.target.value})} /><Input placeholder="رنگ / Colours — کالا, سفید" value={newProduct.colors} onChange={(e) => setNewProduct({...newProduct, colors: e.target.value})} /><Input placeholder="مواد / Material" value={newProduct.material} onChange={(e) => setNewProduct({...newProduct, material: e.target.value})} /></div></div>
                  )}
                  {isTechCat && (
                    <div><p className="mb-2 text-xs font-extrabold text-foreground">بجلی / موبائل — specifications</p><div className="grid gap-2 sm:grid-cols-2"><Input placeholder="برانڈ / Brand" value={newProduct.brand} onChange={(e) => setNewProduct({...newProduct, brand: e.target.value})} /><Input placeholder="SKU / ماڈل نمبر" value={newProduct.sku} onChange={(e) => setNewProduct({...newProduct, sku: e.target.value})} /><Input placeholder="وولٹیج / Voltage" value={newProduct.voltage} onChange={(e) => setNewProduct({...newProduct, voltage: e.target.value})} /><Input placeholder="پاور / Power (e.g. 400W)" value={newProduct.power || ""} onChange={(e) => setNewProduct({...newProduct, power: e.target.value})} /><Input placeholder="وارنٹی / Warranty (e.g. 1 year)" value={newProduct.warranty || ""} onChange={(e) => setNewProduct({...newProduct, warranty: e.target.value})} /><Input placeholder="موبائل اسکرین سائز" value={newProduct.screen_size} onChange={(e) => setNewProduct({...newProduct, screen_size: e.target.value})} /><Input placeholder="RAM" value={newProduct.ram} onChange={(e) => setNewProduct({...newProduct, ram: e.target.value})} /><Input placeholder="Storage / میموری" value={newProduct.storage} onChange={(e) => setNewProduct({...newProduct, storage: e.target.value})} /></div></div>
                  )}
                  {isFoodCat ? <Textarea placeholder={tr("Description — size, flavour, ingredients", "تفصیل — سائز، ذائقہ، اجزاء")} rows={3} value={newProduct.description || ""} onChange={(e) => setNewProduct({...newProduct, description: e.target.value})} /> : <details className="rounded-lg border border-border/60 p-3">
                    <summary className="cursor-pointer text-xs font-bold text-muted-foreground">مزید تفصیل (اختیاری) — برانڈ، ماڈل، tags، مکمل تفصیل، تصویر لنک</summary>
                    <div className="mt-3 space-y-2">
                      {!isTechCat && <div className="grid gap-2 sm:grid-cols-2"><Input placeholder="برانڈ / Brand" value={newProduct.brand} onChange={(e) => setNewProduct({...newProduct, brand: e.target.value})} /><Input placeholder="SKU / ماڈل نمبر" value={newProduct.sku} onChange={(e) => setNewProduct({...newProduct, sku: e.target.value})} /></div>}
                      {!isClothingCat && !isTechCat && <div className="grid gap-2 sm:grid-cols-2"><Input placeholder="وزن / Weight — مثلاً 500g" value={newProduct.weight} onChange={(e) => setNewProduct({...newProduct, weight: e.target.value})} /><Input placeholder="سائز یا dimensions" value={newProduct.dimensions} onChange={(e) => setNewProduct({...newProduct, dimensions: e.target.value})} /><Input placeholder="مواد / Material" value={newProduct.material} onChange={(e) => setNewProduct({...newProduct, material: e.target.value})} /></div>}
                      <Textarea placeholder="مکمل تفصیل / استعمال، خصوصیات، warranty" rows={3} value={newProduct.description || ""} onChange={(e) => setNewProduct({...newProduct, description: e.target.value})} />
                      <Input placeholder="Tags — نیا, premium, wholesale" value={newProduct.tags} onChange={(e) => setNewProduct({...newProduct, tags: e.target.value})} />
                      <Input placeholder="تصویر URL / Image URL (optional)" value={newProduct.image_url} onChange={(e) => setNewProduct({...newProduct, image_url: e.target.value})} />
                    </div>
                  </details>}
                  {!newProduct.catalog_item_id && newProduct.imageFiles?.length > 0 && <label className="flex items-center gap-2 text-[11px] text-muted-foreground"><input type="checkbox" checked={newProduct.suggestToCatalog !== false} onChange={(e) => setNewProduct({ ...newProduct, suggestToCatalog: e.target.checked })} /> میری تصویر معیاری فہرست کے لیے بھیجیں (ایڈمن منظوری کے بعد دوسری دکانوں کے کام آئے گی)</label>}
                  <Button disabled={savingProduct} onClick={async () => { if (savingProduct) return; setSavingProduct(true); try { await addProduct(); } finally { setSavingProduct(false); } }} className="w-full">{savingProduct ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{tr("Saving...", "محفوظ ہو رہا ہے...")}</> : tr("Save product", "پروڈکٹ محفوظ کریں")}</Button>
                </div>
              </DialogContent>
            </Dialog>

            <AiSetupAssistant kind="grocery" onSave={async (items) => {
              let added = 0;
              for (const item of items) {
                const { error } = await supabase.from("grocery_products").insert({ store_id: storeId, name: item.name.trim(), price: Number(item.price) || 0, unit: item.unit || "piece", category: item.category || "General", description: item.description || null });
                if (!error) added++;
              }
              toast.success(`${added} اشیا شامل ہو گئیں / Items added`);
              onRefresh();
            }} />
          </div>
        )}
      </div>
    </div>
  );
};

export default StoreBanner;
