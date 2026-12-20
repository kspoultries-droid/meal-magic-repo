import { tr } from "@/lib/i18n/tr";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import CityDispatchControl from "./CityDispatchControl";

interface Row {
  id: string;
  name: string;
  rider_count: number;
  food_enabled: boolean;
  grocery_enabled: boolean;
  wholesale_enabled: boolean;
  auto_hide_without_rider: boolean;
  default_courier: string | null;
  courier_payment_default: string | null;
  courier_advance_percent: number | null;
  auto_dispatch: boolean;
  offer_timeout_seconds: number;
  max_dispatch_km: number;
  max_offers_before_stuck: number;
}

const CitySettingsTab = () => {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: cities, error: cityError }, { data: services, error: serviceError }] = await Promise.all([
      supabase.from("cities").select("*").order("name"),
      (supabase.rpc as any)("get_city_services"),
    ]);
    if (cityError || serviceError) { setReadError(true); setLoading(false); return; }
    setReadError(false);
    const counts: Record<string, number> = {};
    (services || []).forEach((s: any) => { counts[s.id] = s.rider_count; });
    setRows(((cities || []) as any[]).map((c) => ({ ...c, rider_count: counts[c.id] ?? 0 })));
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, []);

  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);

  const addCity = async () => {
    const name = newName.trim();
    if (!name || adding) return;
    if (rows.some((r) => r.name.trim().toLowerCase() === name.toLowerCase())) { toast.error(tr("This city already exists", "یہ شہر پہلے سے موجود ہے")); return; }
    setAdding(true);
    const { error } = await supabase.from("cities").insert({ name, delivery_fee: 0 });
    setAdding(false);
    if (error) { toast.error(error.message); return; }
    toast.success(tr("City added", "شہر شامل ہو گیا"));
    setNewName("");
    fetchAll();
  };

  const deleteCity = async (id: string, name: string) => {
    if (!window.confirm(tr(`Delete the city "${name}"? This cannot be undone.`, `کیا آپ واقعی شہر «${name}» حذف کرنا چاہتے ہیں؟ یہ واپس نہیں ہو گا۔`))) return;
    const { error } = await supabase.from("cities").delete().eq("id", id);
    if (error) {
      toast.error(error.code === "23503"
        ? tr("Cannot delete this city because it has linked orders, shops or riders", "یہ شہر حذف نہیں ہو سکتا کیونکہ اس سے آرڈرز، دکانیں یا رائیڈرز منسلک ہیں")
        : error.message);
      return;
    }
    toast.success(tr("City deleted", "شہر حذف ہو گیا"));
    fetchAll();
  };

  const patch = async (id: string, values: Record<string, any>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...values } : r)));
    const { error } = await supabase.from("cities").update(values as any).eq("id", id);
    if (error) { toast.error(error.message); fetchAll(); return; }
    toast.success(tr("Settings saved ✅", "سیٹنگ محفوظ ہو گئی ✅"));
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{tr("City Settings — Services & Courier", "شہر سیٹنگز — سروسز اور کورئیر")}</CardTitle>
        <Button variant="outline" size="sm" onClick={fetchAll}><RefreshCw className="h-4 w-4" /></Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {readError && <p role="alert" className="text-sm text-destructive">{tr("Could not refresh city settings. Previous values are retained; refresh before changing dispatch.", "شہر کی ترتیبات تازہ نہیں ہو سکیں۔ پچھلی معلومات برقرار ہیں؛ ڈسپیچ بدلنے سے پہلے تازہ کریں۔")}</p>}
        <div className="flex gap-2" data-testid="add-city">
          <Input placeholder={tr("New city name", "نئے شہر کا نام")} value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addCity()} />
          <Button onClick={addCity} disabled={adding || !newName.trim()}><Plus className="me-1 h-4 w-4" /> {tr("Add city", "شہر شامل کریں")}</Button>
        </div>
        {loading ? (
          <p className="text-muted-foreground">{tr("Loading...", "لوڈ ہو رہا ہے...")}</p>
        ) : rows.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">{tr("No cities", "کوئی شہر نہیں")}</p>
        ) : (
          rows.map((c) => {
            const hidden = c.auto_hide_without_rider && c.rider_count === 0;
            return (
              <div key={c.id} data-testid="city-settings-card" className="rounded-xl border p-4 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="font-extrabold">{c.name}</p>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">{tr("🏍️ Riders:", "🏍️ رائیڈرز:")} {c.rider_count}</Badge>
                    {hidden && <Badge variant="destructive" className="text-[10px]">{tr("Auto-Close Food/Grocery", "فوڈ/گروسری خودکار بند")}</Badge>}
                    <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={tr("Delete city", "شہر حذف کریں")} onClick={() => deleteCity(c.id, c.name)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {([
                    ["food_enabled", tr("🍔 Food", "🍔 فوڈ")],
                    ["grocery_enabled", tr("🛒 Grocery", "🛒 گروسری")],
                    ["wholesale_enabled", tr("📦 Bazaar (Courier)", "📦 بازار (کورئیر)")],
                    ["auto_hide_without_rider", tr("Auto-hide if no riders", "رائیڈر نہ ہو تو خودکار چھپائیں")],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between rounded-lg bg-secondary/20 px-3 py-2">
                      <span className="text-xs font-bold">{label}</span>
                      <Switch
                        checked={!!(c as any)[key]}
                        onCheckedChange={(v) => patch(c.id, { [key]: v })}
                      />
                    </label>
                  ))}
                </div>

                <div className="rounded-lg bg-secondary/20 p-3">
                  <label className="text-[11px] font-bold text-muted-foreground">{tr("🛒 Grocery delivery limit (KM from shop)", "🛒 گروسری ڈیلیوری حد (دکان سے کلومیٹر)")}</label>
                  <Input type="number" step="0.5" min="1" className="mt-1 h-8 text-xs" defaultValue={String((c as any).grocery_max_km ?? 6)}
                    onBlur={(e) => { const v = Number(e.target.value); if (v > 0 && v !== (c as any).grocery_max_km) patch(c.id, { grocery_max_km: v }); }} />
                  <p className="mt-1 text-[10px] text-muted-foreground">{tr("Customers farther than this cannot order from this city's grocery shops. Old orders are not affected.", "اس سے زیادہ دور کا گاہک اس شہر کی گروسری دکانوں سے آرڈر نہیں کر سکے گا۔ پرانے آرڈرز پر اثر نہیں پڑے گا۔")}</p>
                </div>

                <div className="rounded-lg bg-secondary/20 p-3">
                  <label className="text-[11px] font-bold text-muted-foreground">{tr("🛍️ Bazar rider limit (KM from shop)", "🛍️ بازار رائیڈر حد (دکان سے کلومیٹر)")}</label>
                  <Input type="number" step="1" min="1" className="mt-1 h-8 text-xs" defaultValue={String((c as any).bazar_max_km ?? 25)}
                    onBlur={(e) => { const v = Number(e.target.value); if (v > 0 && v !== Number((c as any).bazar_max_km)) patch(c.id, { bazar_max_km: v }); }} />
                  <p className="mt-1 text-[10px] text-muted-foreground">{tr("Beyond this distance a Bazar shop is not served by rider: nationwide shops send by courier, local-only shops refuse the order.", "اس فاصلے سے آگے بازار کی دکان پر رائیڈر نہیں جاتا: ملک بھر بھیجنے والی دکان کورئیر سے بھیجتی ہے، صرف مقامی دکان آرڈر نہیں لیتی۔")}</p>
                </div>

                <div className="rounded-lg bg-secondary/20 p-3">
                  <label className="text-[11px] font-bold text-muted-foreground">{tr("Backup delivery fee (Rs)", "متبادل ڈیلیوری فیس (روپے)")}</label>
                  <Input type="number" min="0" className="mt-1 h-8 text-xs" aria-label={tr("Backup delivery fee (Rs)", "متبادل ڈیلیوری فیس (روپے)")} defaultValue={String((c as any).delivery_fee ?? 0)}
                    onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 0 && v !== Number((c as any).delivery_fee ?? 0)) patch(c.id, { delivery_fee: v }); }} />
                  <p className="mt-1 text-[10px] text-muted-foreground">{tr("Not the normal fare. Customers are charged from Delivery Rates; this amount is used only if no local rate card fits an order.", "یہ عام کرایہ نہیں۔ گاہک سے کرایہ «ڈیلیوری ریٹس» کے کارڈ سے لیا جاتا ہے؛ یہ رقم صرف تب لگتی ہے جب کسی آرڈر پر کوئی مقامی ریٹ کارڈ فٹ نہ ہو۔")}</p>
                </div>

                {/* Auto rider dispatch settings */}
                <CityDispatchControl city={c} onSaved={() => void fetchAll()} />
                <label className="block text-xs">{tr("Auto rider search distance (KM from the restaurant or shop)", "خودکار رائیڈر تلاش کا فاصلہ (ریسٹورنٹ یا دکان سے KM)")}
                  <Input type="number" step="0.5" min="0.5" className="mt-1 h-8 text-xs" defaultValue={String(c.max_dispatch_km ?? 5)}
                    onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0 && v !== c.max_dispatch_km) patch(c.id, { max_dispatch_km: v }); }} />
                </label>
                <p className="text-[10px] text-muted-foreground">{tr("Only riders this close to the pickup point get an automatic offer, and only if their recorded capacity covers the order's weight. Heavier orders wait for manual assignment.", "خودکار آفر صرف اسی رائیڈر کو جاتی ہے جو پک اپ مقام سے اتنے فاصلے کے اندر ہو اور جس کی درج گنجائش آرڈر کے وزن کے برابر یا زیادہ ہو۔ زیادہ بھاری آرڈر ہاتھ سے تفویض کا انتظار کرتے ہیں۔")}</p>

                <div className="grid gap-2 sm:grid-cols-3">
                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground">{tr("Default Courier", "ڈیفالٹ کورئیر")}</label>
                    <Input
                      className="h-8 text-xs"
                      placeholder="TCS / Leopards / M&P"
                      defaultValue={c.default_courier || ""}
                      onBlur={(e) => e.target.value !== (c.default_courier || "") && patch(c.id, { default_courier: e.target.value || null })}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground">{tr("Default Payment", "ادائیگی ڈیفالٹ")}</label>
                    <select
                      className="h-8 w-full rounded-md border bg-background px-2 text-xs"
                      value={c.courier_payment_default || "cod"}
                      onChange={(e) => patch(c.id, { courier_payment_default: e.target.value })}
                    >
                      <option value="cod">{tr("COD (Cash on Delivery)", "COD (ڈلیوری پر ادائیگی)")}</option>
                      <option value="advance">{tr("Advance", "ایڈوانس")}</option>
                      <option value="partial">{tr("Partial Advance", "جزوی ایڈوانس")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground">{tr("Advance %", "ایڈوانس %")}</label>
                    <Input
                      type="number"
                      className="h-8 text-xs"
                      defaultValue={String(c.courier_advance_percent ?? 0)}
                      onBlur={(e) => {
                        const v = Number(e.target.value) || 0;
                        if (v !== Number(c.courier_advance_percent ?? 0)) patch(c.id, { courier_advance_percent: v });
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
};

export default CitySettingsTab;
