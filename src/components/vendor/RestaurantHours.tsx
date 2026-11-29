import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Clock, Save } from "lucide-react";
import { tr } from "@/lib/i18n/tr";
import { restaurantHoursError } from "@/lib/restaurantHours";
import { restaurantSaveErrorMessage } from "@/lib/restaurantSaveError";
import { toast } from "sonner";
export default function RestaurantHours({ id, opening, closing, onSaved }: { id: string; opening: string | null; closing: string | null; onSaved: () => void }) {
  const { user } = useAuth();
  const [start, setStart] = useState(opening?.slice(0, 5) || "08:00");
  const [end, setEnd] = useState(closing?.slice(0, 5) || "22:00");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => { setStart(opening?.slice(0, 5) || "08:00"); setEnd(closing?.slice(0, 5) || "22:00"); }, [id, opening, closing]);
  const save = async () => {
    if (!user || lock.current) return;
    if (restaurantHoursError(start, end)) { toast.error(tr("Choose valid, different opening and closing times", "کھلنے اور بند ہونے کے درست، مختلف اوقات منتخب کریں")); return; }
    lock.current = true; setBusy(true);
    try {
      const { data, error } = await supabase.from("restaurants").update({ opening_time: start, closing_time: end }).eq("id", id).eq("owner_id", user.id).select("id,opening_time,closing_time").single();
      if (error || !data) throw error || new Error("No saved record returned");
      toast.success(tr("Hours saved", "اوقات محفوظ ہو گئے")); onSaved();
    } catch (error) { toast.error(restaurantSaveErrorMessage((error as Error).message)); }
    finally { lock.current = false; setBusy(false); }
  };
  return <div className="mt-3 space-y-2 border-t border-border pt-3">
    <p className="flex items-center gap-2 text-sm font-bold"><Clock className="size-4" />{tr("Operating hours · Pakistan time", "کاروباری اوقات · پاکستان کا وقت")}</p>
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs">{tr("Opening time", "کھلنے کا وقت")}<Input type="time" aria-label={tr("Opening time", "کھلنے کا وقت")} value={start} onChange={event => setStart(event.target.value)} disabled={busy} /></label>
      <label className="text-xs">{tr("Closing time", "بند ہونے کا وقت")}<Input type="time" aria-label={tr("Closing time", "بند ہونے کا وقت")} value={end} onChange={event => setEnd(event.target.value)} disabled={busy} /></label>
      <Button size="sm" disabled={busy} onClick={() => void save()}><Save className="size-4" />{tr("Save hours", "اوقات محفوظ کریں")}</Button>
    </div>
    {end < start && <p className="text-xs text-muted-foreground">{tr("Closes the following day", "بند ہونے کا وقت اگلے دن کا ہے")}</p>}
  </div>;
}
