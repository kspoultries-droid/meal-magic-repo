import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MapPin } from "lucide-react";
import { toast } from "sonner";
import { tr } from "@/lib/i18n/tr";
import { riderCityErrorMessage } from "@/lib/riderCityChange";

type City = { id: string; name: string };
type Req = { id: string; to_city_id: string; status: string; decision_note: string | null; created_at: string };

export default function RiderCityChange({ riderId, currentCityId }: { riderId: string; currentCityId: string | null }) {
  const [cities, setCities] = useState<City[]>([]);
  const [last, setLast] = useState<Req | null>(null);
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const [c, r] = await Promise.all([
      supabase.from("cities").select("id, name").order("name"),
      supabase.from("rider_city_requests").select("id, to_city_id, status, decision_note, created_at").eq("rider_id", riderId).order("created_at", { ascending: false }).limit(1),
    ]);
    setCities((c.data as City[]) || []);
    setLast((r.data?.[0] as Req) || null);
  };
  useEffect(() => { void load(); }, [riderId]);
  const name = (id: string | null) => cities.find(c => c.id === id)?.name || "—";
  const submit = async () => {
    if (!to || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("request_rider_city_change", { _to_city: to, _reason: reason || null });
    setBusy(false);
    if (error) { toast.error(riderCityErrorMessage(error.message)); return; }
    toast.success(tr("Request sent for approval", "درخواست منظوری کے لیے بھیج دی گئی"));
    setTo(""); setReason(""); void load();
  };
  const pending = last?.status === "pending";
  return <Card data-testid="rider-city-change">
    <CardHeader className="py-3"><CardTitle className="text-base flex items-center gap-2"><MapPin className="h-4 w-4" />{tr("Change city", "شہر کی تبدیلی")}</CardTitle></CardHeader>
    <CardContent className="space-y-2 pt-0 text-sm">
      <p>{tr("Current city", "موجودہ شہر")}: <strong>{name(currentCityId)}</strong></p>
      {last && <p className="text-xs text-muted-foreground">{tr("Last request", "آخری درخواست")}: {name(last.to_city_id)} · {last.status === "pending" ? tr("Pending", "زیرِ غور") : last.status === "approved" ? tr("Approved", "منظور") : tr("Rejected", "مسترد")}{last.decision_note ? ` · ${last.decision_note}` : ""}</p>}
      {!pending && <>
        <Select value={to} onValueChange={setTo}><SelectTrigger aria-label={tr("New city", "نیا شہر")}><SelectValue placeholder={tr("Choose new city", "نیا شہر منتخب کریں")} /></SelectTrigger>
          <SelectContent>{cities.filter(c => c.id !== currentCityId).map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
        <Textarea value={reason} maxLength={300} onChange={e => setReason(e.target.value)} placeholder={tr("Reason (optional)", "وجہ (اختیاری)")} />
        <p className="text-xs text-muted-foreground">{tr("Cash in hand must be Rs 0 and no delivery active. An admin approves the move.", "پاس موجود نقد Rs 0 اور کوئی جاری ڈیلیوری نہ ہو۔ منتقلی ایڈمن منظور کرے گا۔")}</p>
        <Button className="w-full" disabled={!to || busy} onClick={submit}>{tr("Send request", "درخواست بھیجیں")}</Button>
      </>}
    </CardContent>
  </Card>;
}
