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
    const { data, error } = await supabase.from("services").select("id,name,inspection_fee").order("name");
    if (error) throw error;
    return data;
  } });
  const save = useMutation({ mutationFn: async ({ id, amount }: { id: string; amount: string }) => {
    if (!validInspectionFee(amount)) throw new Error(tr("Enter a valid non-negative fee", "درست غیر منفی فیس لکھیں"));
    const { error } = await supabase.rpc("set_service_inspection_fee", { _service_id: id, _amount: Number(amount) });
    if (error) throw error;
  }, onSuccess: async (_, { id }) => {
    setDrafts(prev => { const next = { ...prev }; delete next[id]; return next; });
    await client.invalidateQueries({ queryKey: ["inspection-fee-drafts"] });
    toast.success(tr("Inspection fee saved", "معائنہ فیس محفوظ ہو گئی"));
  }, onError: (error: Error) => toast.error(error.message) });
  return <Card><CardHeader><CardTitle>{tr("Inspection fees", "معائنہ فیس")}</CardTitle></CardHeader><CardContent className="space-y-3">
    <p className="text-sm text-muted-foreground">{tr("Applies to new bookings only. Collected from the confirmed EasyLife wallet at booking; full wallet refund before departure. Existing drafts were not activated automatically.", "صرف نئی بکنگز پر لاگو ہوگی۔ بکنگ پر تصدیق شدہ ایزی لائف والیٹ سے وصولی؛ روانگی سے پہلے منسوخی پر پوری رقم والیٹ میں واپس۔ سابقہ مسودے خودکار فعال نہیں کیے گئے۔")}</p>
    {isLoading && <p>{tr("Loading...", "لوڈ ہو رہا ہے...")}</p>}
    {error && <p role="alert">{tr("Fees could not be loaded", "فیس لوڈ نہیں ہو سکی")}</p>}
    {data?.map(s => { const amount = drafts[s.id] ?? String(s.inspection_fee); return <div key={s.id} className="space-y-2 rounded-lg border p-3">
      <p className="text-sm font-medium"><bdi>{s.name}</bdi></p>
      <div className="flex gap-2"><Input aria-label={`${tr("Inspection fee", "معائنہ فیس")} — ${s.name}`} type="number" min="0" step="0.01" value={amount} onChange={e => setDrafts(prev => ({ ...prev, [s.id]: e.target.value }))} />
      <Button disabled={save.isPending || !validInspectionFee(amount)} onClick={() => save.mutate({ id: s.id, amount })}>{tr("Save fee", "فیس محفوظ کریں")}</Button></div>
    </div>; })}
  </CardContent></Card>;
}
