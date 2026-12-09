import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { tr } from "@/lib/i18n/tr";
import { riderCityErrorMessage } from "@/lib/riderCityChange";

type Row = { id: string; rider_id: string; from_city_id: string | null; to_city_id: string; reason: string | null; created_at: string };

export default function RiderCityRequests({ riderName }: { riderName: (id: string) => string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [cities, setCities] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const load = async () => {
    const [r, c] = await Promise.all([
      supabase.from("rider_city_requests").select("id, rider_id, from_city_id, to_city_id, reason, created_at").eq("status", "pending").order("created_at").limit(50),
      supabase.from("cities").select("id, name"),
    ]);
    setRows((r.data as Row[]) || []);
    setCities(Object.fromEntries((c.data || []).map((x: any) => [x.id, x.name])));
  };
  useEffect(() => { void load(); }, []);
  const decide = async (id: string, approve: boolean) => {
    setBusy(id);
    const { error } = await supabase.rpc("decide_rider_city_change", { _request: id, _approve: approve, _note: null });
    setBusy(null);
    if (error) { toast.error(riderCityErrorMessage(error.message)); return; }
    toast.success(approve ? tr("Rider moved", "رائیڈر منتقل ہو گیا") : tr("Request rejected", "درخواست مسترد"));
    void load();
  };
  if (!rows.length) return null;
  return <div className="mb-4 space-y-2 rounded-lg border border-warning/40 bg-warning/5 p-3" data-testid="rider-city-requests">
    <p className="text-sm font-bold">{tr("City change requests", "شہر تبدیلی کی درخواستیں")} ({rows.length})</p>
    {rows.map(r => <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs">
      <div><strong>{riderName(r.rider_id) || r.rider_id.slice(0, 8)}</strong> · {cities[r.from_city_id || ""] || "—"} → {cities[r.to_city_id] || "—"}{r.reason ? <p className="text-muted-foreground">{r.reason}</p> : null}</div>
      <div className="flex gap-1"><Button size="sm" disabled={busy === r.id} onClick={() => decide(r.id, true)}>{tr("Approve", "منظور")}</Button><Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => decide(r.id, false)}>{tr("Reject", "مسترد")}</Button></div>
    </div>)}
  </div>;
}
