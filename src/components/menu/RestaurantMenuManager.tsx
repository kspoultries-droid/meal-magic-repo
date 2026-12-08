import { useEffect, useRef, useState } from "react";
import MenuPriceFields from "@/components/menu/MenuPriceFields";
import { canStarRestaurantDishes, isRestaurantOnboardingWorkspace, menuPricingDraft, menuPricingPatch, type MenuPricingDraft } from "@/lib/restaurantMenuWorkspace";
import { matchesSearch } from "@/lib/searchMatch";
import { tr } from "@/lib/i18n/tr";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Trash2, Pencil, Star } from "lucide-react";
import ProductPhotoUploader from "@/components/media/ProductPhotoUploader";
import PhotoTips from "@/components/media/PhotoTips";
import DishPhotoLibrary from "@/components/menu/DishPhotoLibrary";
import { VariantsEditor, OptionGroupsEditor, sanitizeVariants, sanitizeGroups, type VariantRow, type OptionGroupRow } from "@/components/menu/MenuOptionsEditor";
import { useQueryClient } from "@tanstack/react-query";
import MenuBasicFields from "@/components/menu/MenuBasicFields";
import { validateMenuDraft } from "@/lib/menuDraft";
import { restaurantSaveErrorMessage } from "@/lib/restaurantSaveError";
import AiSetupAssistant from "@/components/ai/AiSetupAssistant";
import MenuQuickAdd from "@/components/menu/MenuQuickAdd";
import { saveMenuBatch } from "@/lib/menuBatchSave";
import { assertMenuBatch, featuredSelection } from "@/lib/menuOnboarding";
export default function RestaurantMenuManager({ restaurantId }: { restaurantId?: string }) {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const onboarding = isRestaurantOnboardingWorkspace(restaurantId, isAdmin);
  const canStarDishes = canStarRestaurantDishes(restaurantId, isAdmin);
  // Owners add and edit their own dishes (sizes, photo, options); RLS limits rows to their restaurant.
  const canEditDishes = Boolean(user);
  const [priceDraft, setPriceDraft] = useState<MenuPricingDraft | null>(null);
  const [featured, setFeatured] = useState<string[]>([]);
  const featuredLock = useRef(false);
  const itemLock = useRef(false);
  const [savingFeatured, setSavingFeatured] = useState(false);
  const { t } = useLanguage();
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [selectedRest, setSelectedRest] = useState("");
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", price: "", unit: "", category: "Main", image_url: "" });
  const [uploading, setUploading] = useState(false);
  const [formVariants, setFormVariants] = useState<VariantRow[]>([]);
  const [formGroups, setFormGroups] = useState<OptionGroupRow[]>([]);
  const [editItem, setEditItem] = useState<any>(null);
  const [editForm, setEditForm] = useState({ name: "", description: "", price: "", unit: "", category: "", image_url: "" });
  const [editVariants, setEditVariants] = useState<VariantRow[]>([]);
  const [editGroups, setEditGroups] = useState<OptionGroupRow[]>([]);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);

  const request = useRef(0);
  useEffect(() => {
    if (!user || (restaurantId && !isAdmin)) return;
    let cancelled = false;
    let query = supabase.from("restaurants").select("id,name,featured_menu_item_ids");
    query = restaurantId ? query.eq("id", restaurantId) : query.eq("owner_id", user.id);
    void query.then(({ data, error }) => {
      if (cancelled) return;
      if (error) { toast.error(error.message); setLoading(false); return; }
      setRestaurants(data || []);
      setSelectedRest(data?.[0]?.id || "");
    });
    return () => { cancelled = true; request.current++; };
  }, [user?.id, restaurantId, isAdmin]);

  const menuItemsRef = useRef<any[]>([]);
  menuItemsRef.current = menuItems;
  const fetchMenu = async () => {
    if (!selectedRest) return;
    const seq = ++request.current;
    setLoading(prev => prev || menuItemsRef.current.length === 0);
    const { data, error } = await supabase.from("menu_items").select("*").eq("restaurant_id", selectedRest).order("category").limit(151);
    if (seq !== request.current) return;
    if (error) toast.error(error.message);
    else setMenuItems(data || []);
    setLoading(false);
  };
  useEffect(() => { setMenuItems([]); setSelected([]); setSearch(""); setCatFilter("all"); void fetchMenu(); return () => { request.current++; }; }, [selectedRest]);

  useEffect(() => {
    setFeatured(restaurants.find(r => r.id === selectedRest)?.featured_menu_item_ids || []);
  }, [selectedRest, restaurants]);

  const toggleFeatured = async (item: any) => {
    if (!canStarDishes || featuredLock.current) return;
    if (!featured.includes(item.id) && !item.image_url) { toast.error(tr("Add real photo for main dish first", "مرکزی ڈش کے لیے پہلے اصل تصویر لگائیں")); return; }
    if (!featured.includes(item.id) && featured.length >= 4) { toast.error(tr("Select up to 4 main dishes", "زیادہ سے زیادہ 4 مرکزی ڈشیں منتخب کریں")); return; }
    const next = featuredSelection(featured, item);
    featuredLock.current = true;
    setSavingFeatured(true);
    const { data: saved, error } = await supabase.from("restaurants").update({ featured_menu_item_ids: next }).eq("id", selectedRest).select("id").single();
    featuredLock.current = false;
    setSavingFeatured(false);
    if (error || !saved) { toast.error(restaurantSaveErrorMessage(error?.message || tr("Main dishes not saved", "مرکزی ڈشیں محفوظ نہیں ہوئیں"))); return; }
    setFeatured(next);
    setRestaurants(previous => previous.map(r => r.id === selectedRest ? { ...r, featured_menu_item_ids: next } : r));
    void queryClient.invalidateQueries({ queryKey: ["food-restaurant-detail", selectedRest] });
    toast.success(tr("Main dishes saved", "مرکزی ڈشیں محفوظ ہو گئیں"));
  };

  const uploadImage = async (file: File): Promise<string | null> => {
    if (!canEditDishes) return null;
    if (!selectedRest) { toast.error(tr("Select restaurant first", "پہلے ریسٹورنٹ منتخب کریں")); return null; }
    if (file.size > 5 * 1024 * 1024) throw new Error(tr("Image must be less than 5MB", "تصویر 5MB سے کم ہونی چاہیے"));
    setUploading(true);
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `menu/${selectedRest}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("product-images").upload(path, file);
    setUploading(false);
    if (error) throw new Error(tr("Upload failed: ", "اپلوڈ ناکام: ") + error.message);
    const { data } = supabase.storage.from("product-images").getPublicUrl(path);
    toast.success(tr("Photo uploaded", "تصویر اپلوڈ ہو گئی"));
    return data.publicUrl;
  };

  // Base (main) size is stored as the first variant so customers always see it
  const buildVariants = (unit: string, price: string, extra: VariantRow[]) => {
    const rest = sanitizeVariants(extra);
    const base = unit.trim() && Number(price) > 0
      ? [{ id: "base", label: unit.trim(), price: Number(price) }]
      : [];
    if (base.length === 0 && rest.length === 0) return [];
    return [...base, ...rest];
  };

  const addItem = async () => {
    if (!canEditDishes || itemLock.current || uploading) return;
    const invalid = validateMenuDraft(form, selectedRest);
    if (invalid) { toast.error(invalid === "restaurant" ? tr("Select restaurant first", "پہلے ریسٹورنٹ منتخب کریں") : tr("Enter an item name and a positive price", "آئٹم کا نام اور 0 سے زیادہ قیمت درج کریں")); return; }
    itemLock.current = true;
    setSavingItem(true);
    try {
    const { data: current, error: readError } = await supabase.from("menu_items").select("id,name,variants").eq("restaurant_id", selectedRest).limit(151);
    if (readError || !current) throw readError || new Error("Menu unavailable");
    assertMenuBatch([{ ...form, price: Number(form.price) }], current);
    const { data: saved, error } = await supabase.from("menu_items").insert({
      restaurant_id: selectedRest,
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      category: form.category.trim() || "Main",
      image_url: form.image_url,
      variants: buildVariants(form.unit, form.price, formVariants) as any,
      option_groups: sanitizeGroups(formGroups) as any,
    } as any).select("id").single();
    if (error || !saved) { toast.error(error?.message || tr("Item not saved", "آئٹم محفوظ نہیں ہوئی")); return; }
    toast.success(tr("Item added!", "آئٹم شامل ہو گئی!"));
    setShowAdd(false);
    setForm({ name: "", description: "", price: "", unit: "", category: "Main", image_url: "" });
    setFormVariants([]); setFormGroups([]);
    fetchMenu();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr("Item could not be saved", "آئٹم محفوظ نہیں ہو سکی"));
    } finally { itemLock.current = false; setSavingItem(false); }
  };

  const toggleAvailability = async (id: string, current: boolean) => {
    setMenuItems(prev => prev.map(m => m.id === id ? { ...m, is_available: !current } : m));
    const { error } = await supabase.from("menu_items").update({ is_available: !current }).eq("id", id).eq("restaurant_id", selectedRest);
    if (error) { setMenuItems(prev => prev.map(m => m.id === id ? { ...m, is_available: current } : m)); toast.error(error.message); return; }
    toast.success(tr("Updated", "اپڈیٹ ہو گیا"));
    fetchMenu();
  };

  const deleteItem = async (id: string) => {
    if (!canEditDishes) return;
    if (!window.confirm(tr("Delete this menu item? This cannot be undone.", "یہ مینو آئٹم حذف کریں؟ اسے واپس نہیں لایا جا سکے گا۔"))) return;
    const { error } = await supabase.from("menu_items").delete().eq("id", id).eq("restaurant_id", selectedRest);
    if (error) { toast.error(error.message); return; }
    toast.success(tr("Deleted", "حذف ہو گیا"));
    fetchMenu();
  };

  const openEdit = (item: any) => {
    setEditItem(item);
    setPriceDraft(menuPricingDraft(item));
    setEditForm({
      name: item.name,
      description: item.description || "",
      price: String(item.price),
      category: item.category || "Main",
      unit: (((item.variants || []) as VariantRow[]).find((v) => v.id === "base")?.label) || "",
      image_url: item.image_url || "",
    });
    setEditVariants(((item.variants || []) as VariantRow[]).filter((v) => v.id !== "base"));
    setEditGroups((item.option_groups || []) as OptionGroupRow[]);
  };

  const saveEdit = async () => {
    if (itemLock.current || uploading || !editItem) return;
    if (!canEditDishes) {
      if (!priceDraft) return;
      let patch;
      try { patch = menuPricingPatch(editItem, priceDraft); }
      catch { toast.error(tr("Enter valid prices; dish and size prices must be above 0", "درست قیمتیں درج کریں؛ ڈش اور سائز کی قیمت 0 سے زیادہ ہو")); return; }
      itemLock.current = true; setSavingItem(true);
      try {
        const { data, error } = await supabase.from("menu_items").update(patch as any).eq("id", editItem.id).eq("restaurant_id", selectedRest).select("id").single();
        if (error || !data) throw error || new Error(tr("Price not saved", "قیمت محفوظ نہیں ہوئی"));
        toast.success(tr("Prices updated", "قیمتیں اپڈیٹ ہو گئیں"));
        setEditItem(null); setPriceDraft(null); await fetchMenu();
        void queryClient.invalidateQueries({ queryKey: ["food-restaurant-detail", selectedRest] });
      } catch (error) { toast.error((error as Error).message); }
      finally { itemLock.current = false; setSavingItem(false); }
      return;
    }
    if (validateMenuDraft(editForm, selectedRest)) { toast.error(tr("Enter an item name and a positive price", "آئٹم کا نام اور 0 سے زیادہ قیمت درج کریں")); return; }
    itemLock.current = true;
    setSavingItem(true);
    try {
    const { data: current, error: readError } = await supabase.from("menu_items").select("id,name,variants").eq("restaurant_id", selectedRest).limit(151);
    if (readError || !current) throw readError || new Error("Menu unavailable");
    assertMenuBatch([{ ...editForm, price: Number(editForm.price) }], current.filter(i => i.id !== editItem.id));
    const { data: saved, error } = await supabase.from("menu_items").update({
      name: editForm.name.trim(),
      description: editForm.description.trim(),
      price: Number(editForm.price),
      category: editForm.category.trim() || "Main",
      image_url: editForm.image_url,
      variants: buildVariants(editForm.unit, editForm.price, editVariants) as any,
      option_groups: sanitizeGroups(editGroups) as any,
    } as any).eq("id", editItem.id).eq("restaurant_id", selectedRest).select("id").single();
    if (error || !saved) { toast.error(error?.message || tr("Item not saved", "آئٹم محفوظ نہیں ہوئی")); return; }
    toast.success(tr("Item updated!", "آئٹم اپڈیٹ ہو گئی!"));
    setEditItem(null);
    fetchMenu();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tr("Item could not be saved", "آئٹم محفوظ نہیں ہو سکی"));
    } finally { itemLock.current = false; setSavingItem(false); }
  };

  const categories = Array.from(new Set(menuItems.map((m) => m.category || "Main")));
  const visibleItems = menuItems.filter((m) =>
    (catFilter === "all" || (m.category || "Main") === catFilter) &&
    matchesSearch(search, m.name)
  );
  const allVisibleSelected = visibleItems.length > 0 && visibleItems.every((m) => selected.includes(m.id));

  const toggleSelect = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleSelectAll = () =>
    setSelected(allVisibleSelected ? [] : visibleItems.map((m) => m.id));

  const bulkAvailability = async (value: boolean) => {
    if (selected.length === 0) return;
    const { error } = await supabase.from("menu_items").update({ is_available: value }).in("id", selected).eq("restaurant_id", selectedRest);
    if (error) { toast.error(error.message); return; }
    toast.success(`${selected.length} ${tr("Items", "آئٹمز")} ${value ? "فعال" : "بند"} ${tr("Done", "کر دی گئیں")}`);
    setSelected([]);
    fetchMenu();
  };

  if (restaurants.length === 0) return <Card><CardContent className="p-8 text-center text-muted-foreground">{t("rest.addRestaurantFirst")}</CardContent></Card>;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <CardTitle>{t("common.menu")}</CardTitle>
          <select disabled={!!restaurantId || savingItem || uploading || savingFeatured} className="border rounded-md p-1.5 bg-background text-foreground text-sm" value={selectedRest} onChange={(e) => setSelectedRest(e.target.value)}>
            {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        {onboarding && <>
        <MenuQuickAdd key={`quick-${selectedRest}`} existing={menuItems} onSave={async items => { await saveMenuBatch(selectedRest, items); toast.success(tr(`${items.length} dishes saved`, `${items.length} ڈشیں محفوظ ہو گئیں`)); await fetchMenu(); }} />
        <AiSetupAssistant key={`scan-${selectedRest}`} kind="menu" existingMenu={menuItems} onSave={async items => { await saveMenuBatch(selectedRest, items); toast.success(tr(`${items.length} dishes saved`, `${items.length} ڈشیں محفوظ ہو گئیں`)); await fetchMenu(); }} />
        </>}
        {canEditDishes && <>
        <Dialog open={showAdd} onOpenChange={open => { if (!savingItem && !uploading) setShowAdd(open); }}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="h-4 w-4 mr-1" /> {t("rest.newItem")}</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{t("rest.newMenuItem")}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <MenuBasicFields value={form} onChange={setForm} />
              <div className="space-y-2">
                <Input placeholder={t("rest.imageUrl")} value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} />
                <ProductPhotoUploader onDone={async (photos) => {
                  const photo = photos[0]; if (!photo) return;
                  const url = await uploadImage(photo.file);
                  if (url) setForm((prev) => ({ ...prev, image_url: url }));
                }} />
                <DishPhotoLibrary dishName={form.name} value={form.image_url} disabled={uploading || savingItem} onPick={(url) => setForm((prev) => ({ ...prev, image_url: url }))} />
                <PhotoTips />
                {uploading && <p className="text-[11px] text-muted-foreground">{t("rest.uploading")}</p>}
                {form.image_url && <img src={form.image_url} alt="preview" className="w-20 h-20 rounded-lg object-cover" />}
              </div>
              <VariantsEditor value={formVariants} onChange={setFormVariants} />
              <OptionGroupsEditor value={formGroups} onChange={setFormGroups} />
              <Button className="w-full" disabled={savingItem || uploading} onClick={addItem}>{savingItem ? tr("Saving…", "محفوظ ہو رہا ہے…") : t("rest.add")}</Button>
            </div>
          </DialogContent>
        </Dialog>
        </>}
      </CardHeader>
      <CardContent>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Input
            placeholder={t("rest.searchItem")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 w-full max-w-[220px] text-xs"
          />
          <select
            className="h-8 rounded-md border bg-background px-2 text-xs text-foreground"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="all">{t("rest.allCategories")}</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <span className="text-[11px] text-muted-foreground">{visibleItems.length} {t("rest.items")}</span>
          {canStarDishes && <span className="flex items-center gap-1 text-xs font-semibold text-primary"><Star className="h-3.5 w-3.5" />{tr("Main dishes", "مرکزی ڈشیں")} {featured.length}/4</span>}
          {selected.length > 0 && (
            <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-2 py-1">
              <span className="text-[11px]">{selected.length} {t("rest.selected")}</span>
              <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => bulkAvailability(true)}>{t("rest.enableAll")}</Button>
              <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => bulkAvailability(false)}>{t("rest.disableAll")}</Button>
              <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => setSelected([])}>{t("common.cancel")}</Button>
            </div>
          )}
        </div>
        {loading ? <p className="text-muted-foreground">{t("common.loading")}</p> : (
          <Table className="admin-mobile-table">
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll} aria-label={t("rest.selectAll")} />
                </TableHead>
                <TableHead>{t("rest.name")}</TableHead>
                <TableHead>{t("rest.category")}</TableHead>
                <TableHead>{t("rest.priceShort")}</TableHead>
                <TableHead>{t("rest.available")}</TableHead>
                <TableHead>{t("rest.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleItems.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>
                    <input type="checkbox" checked={selected.includes(m.id)} onChange={() => toggleSelect(m.id)} aria-label={m.name} />
                  </TableCell>
                  <TableCell className="font-medium"><div className="flex items-center gap-2">{m.image_url && <img src={m.image_url} alt={m.name} loading="lazy" className="h-12 w-12 shrink-0 rounded-md object-cover" />}<span>{m.name}</span></div></TableCell>
                  <TableCell>{m.category}</TableCell>
                  <TableCell>Rs {m.price}</TableCell>
                  <TableCell>
                    <Badge className={m.is_available ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground"}>
                      {m.is_available ? t("rest.yes") : t("rest.no")}
                    </Badge>
                  </TableCell>
                  <TableCell className="flex gap-1">
                    {canStarDishes && <Button size="icon" variant={featured.includes(m.id) ? "default" : "outline"} className="h-7 w-7 shrink-0" disabled={savingFeatured} title={tr("Main dish", "مرکزی ڈش")} aria-label={`${m.name} ${tr("Main dish", "مرکزی ڈش")}`} aria-pressed={featured.includes(m.id)} onClick={() => void toggleFeatured(m)}><Star className={`h-3.5 w-3.5 ${featured.includes(m.id) ? "fill-current" : ""}`} /></Button>}
                    <Button size="sm" variant="outline" className="h-7 text-xs" aria-label={`${m.name} ${tr("Edit", "ترمیم")}`} onClick={() => openEdit(m)}>
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => toggleAvailability(m.id, m.is_available)}>
                      {m.is_available ? t("rest.disable") : t("rest.enable")}
                    </Button>
                    {canEditDishes && <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={() => deleteItem(m.id)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>}
                  </TableCell>
                </TableRow>
              ))}
              {visibleItems.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">{t("rest.noItems")}</TableCell></TableRow>}
            </TableBody>
          </Table>
        )}

        {/* Edit Dialog */}
        <Dialog open={!!editItem} onOpenChange={(open) => { if (!open && !savingItem && !uploading) setEditItem(null); }}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{canEditDishes ? t("rest.editItem") : tr("Update prices", "قیمتیں بدلیں")} — {editItem?.name}</DialogTitle></DialogHeader>
            <div className="space-y-3">
              {canEditDishes ? <>
              <MenuBasicFields value={editForm} onChange={setEditForm} />
              <div className="space-y-2">
                <Input placeholder={t("rest.imageUrl")} value={editForm.image_url} onChange={(e) => setEditForm({ ...editForm, image_url: e.target.value })} />
                <ProductPhotoUploader onDone={async (photos) => {
                  const photo = photos[0]; if (!photo) return;
                  const url = await uploadImage(photo.file);
                  if (!url) return;
                  setEditForm((prev) => ({ ...prev, image_url: url }));
                }} />
                <DishPhotoLibrary dishName={editForm.name} value={editForm.image_url} disabled={uploading || savingItem} onPick={(url) => setEditForm((prev) => ({ ...prev, image_url: url }))} />
                <PhotoTips />
                {uploading && <p className="text-[11px] text-muted-foreground">{t("rest.uploading")}</p>}
                {editForm.image_url && <img src={editForm.image_url} alt="preview" className="w-20 h-20 rounded-lg object-cover" />}
              </div>
              <VariantsEditor value={editVariants} onChange={setEditVariants} />
              <OptionGroupsEditor value={editGroups} onChange={setEditGroups} />
              </> : editItem && priceDraft ? <MenuPriceFields item={editItem} draft={priceDraft} onChange={setPriceDraft} disabled={savingItem} /> : null}
              <Button className="w-full" disabled={savingItem || uploading} onClick={saveEdit}>{savingItem ? tr("Saving…", "محفوظ ہو رہا ہے…") : t("rest.update")}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

