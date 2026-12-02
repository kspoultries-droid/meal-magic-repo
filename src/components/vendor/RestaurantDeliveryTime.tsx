import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Bike, Save } from "lucide-react";
import { tr } from "@/lib/i18n/tr";
import { restaurantSaveErrorMessage } from "@/lib/restaurantSaveError";
import { deliveryWindowLabel, parseDeliveryWindow } from "@/lib/deliveryWindow";
import { toast } from "sonner";

/** Owner sets the restaurant-level delivery estimate shown to customers (e.g. "25-35 min"). */
export default function RestaurantDeliveryTime({ id, value, onSaved }: { id: string; value: string | null; onSaved: () => void }) {
  const { user } = useAuth();
  const initial = parseDeliveryWindow(value);
  const [min, setMin] = useState(String(initial.min));
  const [max, setMax] = useState(String(initial.max));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => { const w = parseDeliveryWindow(value); setMin(String(w.min)); setMax(String(w.max)); }, [id, value]);
  const save = async () => {
    if (!user || lock.current) return;
    const label = deliveryWindowLabel(Number(min), Number(max));
    if (!label) { toast.error(tr("Enter minutes between 5 and 120; the second must be larger", "5 سے 120 منٹ کے درمیان لکھیں؛ دوسرا وقت بڑا ہو")); return; }
    lock.current = true; setBusy(true);
    try {
      const { data, error } = await supabase.from("restaurants").update({ delivery_time: label }).eq("id", id).eq("owner_id", user.id).select("id,delivery_time").single();
      if (error || !data) throw error || new Error("No saved record returned");
      toast.success(tr("Delivery time saved", "ڈیلیوری کا وقت محفوظ ہو گیا")); onSaved();
    } catch (error) { toast.error(restaurantSaveErrorMessage((error as Error).message)); }
    finally { lock.current = false; setBusy(false); }
  };
  return <div className="mt-3 space-y-2 border-t border-border pt-3">
    <p className="flex items-center gap-2 text-sm font-bold"><Bike className="size-4" />{tr("Delivery time (minutes)", "ڈیلیوری کا وقت (منٹ)")}</p>
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs">{tr("From", "کم از کم")}<Input className="w-24" type="number" inputMode="numeric" min={5} max={120} aria-label={tr("Delivery from minutes", "کم از کم منٹ")} value={min} onChange={e => setMin(e.target.value)} disabled={busy} /></label>
      <label className="text-xs">{tr("To", "زیادہ سے زیادہ")}<Input className="w-24" type="number" inputMode="numeric" min={5} max={120} aria-label={tr("Delivery to minutes", "زیادہ سے زیادہ منٹ")} value={max} onChange={e => setMax(e.target.value)} disabled={busy} /></label>
      <Button size="sm" disabled={busy} onClick={() => void save()}><Save className="size-4" />{tr("Save time", "وقت محفوظ کریں")}</Button>
    </div>
  </div>;
}
