import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { tr } from "@/lib/i18n/tr";
import { validServicePricing, type ServicePricingDraft } from "@/lib/servicePricing";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export default function InspectionFeeDrafts() {
  const client = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, ServicePricingDraft>>({});
  const { data, isLoading, error } = useQuery({ queryKey: ["inspection-fee-drafts"], queryFn: async () => {
    const { data, error } = await supabase.from("services").select("id,name,price,inspection_fee,pricing_mode,fixed_scope,is_active").order("name");
    if (error) throw error;
    return data;
  } });
  const save = useMutation({ mutationFn: async ({ id, draft, price }: { id: string; draft: ServicePricingDraft; price: number }) => {
    if (!validServicePricing(draft, price)) throw new Error(tr("Review the pricing and included work", "قیمت اور شامل کام کی تفصیل درست کریں"));
    const { data, error } = await supabase.rpc("set_service_pricing", { _service_id: id, _mode: draft.mode, _scope: draft.scope, _inspection_fee: Number(draft.fee) });
    if (error) throw error;
    if (data !== id) throw new Error(tr("Save was not confirmed", "محفوظ ہونے کی تصدیق نہیں ہوئی"));
  }, onSuccess: async (_, { id }) => {
    setDrafts(prev => { const next = { ...prev }; delete next[id]; return next; });
    await client.invalidateQueries({ queryKey: ["inspection-fee-drafts"] });
    toast.success(tr("Service pricing saved", "سروس کی قیمت کا طریقہ محفوظ ہو گیا"));
  }, onError: (error: Error) => toast.error(error.message) });
  return <Card><CardHeader><CardTitle>{tr("Service pricing & inspection fees", "سروس کی قیمت اور معائنہ فیس")}</CardTitle></CardHeader><CardContent className="space-y-3">
    <p className="text-sm text-muted-foreground">{tr("Applies to new bookings only. Fixed prices require clear included work and no inspection fee. Quotation services show an estimate; customer approval is required before work. Existing bookings do not change.", "صرف نئی بکنگز پر لاگو۔ فکس قیمت میں شامل کام واضح کریں؛ معائنہ فیس 0 ہوگی۔ کوٹیشن والی سروس کا نرخ تخمینہ ہے؛ کام سے پہلے گاہک کی منظوری لازم ہے۔ موجودہ بکنگ نہیں بدلے گی۔")}</p>
    {isLoading && <p>{tr("Loading...", "لوڈ ہو رہا ہے...")}</p>}
    {error && <p role="alert">{tr("Fees could not be loaded", "فیس لوڈ نہیں ہو سکی")}</p>}
    {data?.map(s => {
      const draft = drafts[s.id] ?? { mode: s.pricing_mode, scope: s.fixed_scope, fee: String(s.inspection_fee) };
      const update = (patch: Partial<ServicePricingDraft>) => setDrafts(prev => ({ ...prev, [s.id]: { ...draft, ...patch } }));
      return <section key={s.id} className="space-y-2 rounded-lg border p-3" aria-label={s.name}>
        <p className="text-sm font-medium"><bdi>{s.name}</bdi>{!s.is_active && <span className="ms-2 text-muted-foreground">{tr("Inactive", "غیر فعال")}</span>}</p>
        <p className="text-xs">{tr("Catalog price", "فہرست کی قیمت")}: Rs {s.price}</p>
        <label className="block text-xs">{tr("Pricing mode", "قیمت کا طریقہ")}<select className="mt-1 w-full rounded-md border bg-background p-2 text-sm" aria-label={`${tr("Pricing mode", "قیمت کا طریقہ")} — ${s.name}`} value={draft.mode} disabled={save.isPending} onChange={e => update({ mode: e.target.value, ...(e.target.value === "fixed" ? { fee: "0" } : {}) })}>
          <option value="quotation">{tr("Inspection / quotation", "معائنہ / کوٹیشن")}</option><option value="fixed">{tr("Fixed price", "فکس قیمت")}</option>
        </select></label>
        {draft.mode === "fixed" && <label className="block text-xs">{tr("Included work and exclusions (at least 10 characters)", "شامل کام اور خارج سامان کی تفصیل؛ کم از کم 10 حروف")}<textarea className="mt-1 w-full rounded-md border bg-background p-2 text-sm" aria-label={`${tr("Included work", "شامل کام")} — ${s.name}`} rows={2} maxLength={2000} value={draft.scope} disabled={save.isPending} onChange={e => update({ scope: e.target.value })}/></label>}
        <label className="block text-xs">{tr("Inspection fee", "معائنہ فیس")}<Input aria-label={`${tr("Inspection fee", "معائنہ فیس")} — ${s.name}`} type="number" min="0" step="0.01" value={draft.fee} disabled={save.isPending || draft.mode === "fixed"} onChange={e => update({ fee: e.target.value })}/></label>
        <Button disabled={save.isPending || !validServicePricing(draft, Number(s.price))} onClick={() => save.mutate({ id: s.id, draft, price: Number(s.price) })}>{tr("Save pricing", "قیمت کا طریقہ محفوظ کریں")}</Button>
      </section>;
    })}
  </CardContent></Card>;
}
