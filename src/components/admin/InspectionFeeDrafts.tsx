import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { tr } from "@/lib/i18n/tr";
import { validInspectionFee } from "@/lib/serviceOperations";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export default function InspectionFeeDrafts() {
  const client = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const { data, isLoading, error } = useQuery({ queryKey: ["inspection-fee-drafts"], queryFn: async () => {
    const { data, error } = await supabase.from("services").select("id,name,inspection_fee_draft").order("name");
    if (error) throw error;
    return data;
  } });
  const save = useMutation({ mutationFn: async ({ id, amount }: { id: string; amount: string }) => {
    if (!validInspectionFee(amount)) throw new Error(tr("Enter a valid non-negative fee", "درست غیر منفی فیس لکھیں"));
    const { error } = await supabase.rpc("set_service_inspection_fee_draft", { _service_id: id, _amount: Number(amount) });
    if (error) throw error;
  }, onSuccess: async (_, { id }) => {
    setDrafts(prev => { const next = { ...prev }; delete next[id]; return next; });
    await client.invalidateQueries({ queryKey: ["inspection-fee-drafts"] });
    toast.success(tr("Inspection fee draft saved", "معائنہ فیس کا مسودہ محفوظ ہو گیا"));
  }, onError: (error: Error) => toast.error(error.message) });
  return <Card><CardHeader><CardTitle>{tr("Inspection fee drafts", "معائنہ فیس کے مسودے")}</CardTitle></CardHeader><CardContent className="space-y-3">
    <p className="text-sm text-muted-foreground">{tr("Per-service manual control. Draft only: no charge is added to bookings or bills until collection and bill-credit rules are activated.", "ہر سروس کی فیس الگ مقرر کریں۔ ابھی صرف مسودہ ہے؛ وصولی اور بل میں ایڈجسٹمنٹ کے اصول فعال ہونے تک کسی بکنگ یا بل میں شامل نہیں ہوگی۔")}</p>
    {isLoading && <p>{tr("Loading...", "لوڈ ہو رہا ہے...")}</p>}
    {error && <p role="alert">{tr("Fees could not be loaded", "فیس لوڈ نہیں ہو سکی")}</p>}
    {data?.map(s => { const amount = drafts[s.id] ?? String(s.inspection_fee_draft); return <div key={s.id} className="space-y-2 rounded-lg border p-3">
      <p className="text-sm font-medium"><bdi>{s.name}</bdi></p>
      <div className="flex gap-2"><Input aria-label={`${tr("Inspection fee", "معائنہ فیس")} — ${s.name}`} type="number" min="0" step="0.01" value={amount} onChange={e => setDrafts(prev => ({ ...prev, [s.id]: e.target.value }))} />
      <Button disabled={save.isPending || !validInspectionFee(amount)} onClick={() => save.mutate({ id: s.id, amount })}>{tr("Save draft", "مسودہ محفوظ کریں")}</Button></div>
    </div>; })}
  </CardContent></Card>;
}
