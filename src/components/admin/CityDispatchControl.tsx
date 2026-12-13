import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { tr } from "@/lib/i18n/tr";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";

export default function CityDispatchControl({ city, onSaved }: {
  city: { id: string; name: string; auto_dispatch: boolean; max_dispatch_km: number; rider_count: number };
  onSaved: () => void;
}) {
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      if (!isAdmin) throw new Error(tr("Admin access required", "ایڈمن کی اجازت ضروری ہے"));
      const { data, error } = await supabase.from("cities")
        .update({ auto_dispatch: !city.auto_dispatch }).eq("id", city.id)
        .eq("auto_dispatch", city.auto_dispatch).select("id,auto_dispatch").single();
      if (error) throw error;
      if (!data || data.id !== city.id || data.auto_dispatch !== !city.auto_dispatch)
        throw new Error(tr("City settings changed or access was denied. Refresh and retry.", "شہر کی ترتیب بدل گئی یا اجازت نہیں ملی۔ تازہ کریں اور دوبارہ کوشش کریں۔"));
    },
    onSuccess: () => { setOpen(false); toast.success(tr("Dispatch setting saved", "ڈسپیچ کی ترتیب محفوظ ہو گئی")); onSaved(); },
    onError: () => setError(tr("Could not save. Refresh if another admin changed this city, then retry.", "محفوظ نہیں ہو سکا۔ کسی دوسرے ایڈمن کی تبدیلی ہو تو تازہ کریں، پھر دوبارہ کوشش کریں۔")),
  });
  const confirm = async () => {
    if (lock.current) return;
    lock.current = true; setError("");
    try { await mutation.mutateAsync(); } catch { /* mutation retains the dialog and reports the error */ }
    finally { lock.current = false; }
  };
  return <section aria-label={`${tr("Rider dispatch", "رائیڈر ڈسپیچ")} — ${city.name.trim()}`} className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong className="text-xs">{tr("Auto rider dispatch", "خودکار رائیڈر ڈسپیچ")}</strong>
      <Badge variant={city.auto_dispatch ? "default" : "secondary"}>{city.auto_dispatch ? tr("Automatic", "خودکار") : tr("Manual only", "صرف دستی")}</Badge>
    </div>
    <p className="text-xs text-muted-foreground">{tr("Applies to local food and grocery rider offers, not home-service workers or intercity couriers. Manual assignment remains available.", "مقامی فوڈ اور گروسری کی رائیڈر آفرز کے لیے؛ ہوم سروسز کے کاریگر یا بین الشہری کوریئر کے لیے نہیں۔ دستی تفویض دستیاب رہتی ہے۔")}</p>
    <p className="text-xs">{tr("Dispatch radius", "ڈسپیچ کا دائرہ")}: {city.max_dispatch_km} km · {tr("Offer duration: 45 seconds · Maximum 3 riders tried", "آفر کی مدت: 45 سیکنڈ · زیادہ سے زیادہ 3 رائیڈرز کو کوشش")}</p>
    {city.rider_count === 0 && <p className="text-xs text-destructive">{tr("No available city riders reported. Enabling dispatch does not guarantee assignment.", "اس شہر میں دستیاب رائیڈرز کی تعداد 0 ہے۔ فعال کرنے سے تفویض کی ضمانت نہیں ہوتی۔")}</p>}
    <Button size="sm" variant="outline" disabled={!isAdmin || mutation.isPending} onClick={() => { setError(""); setOpen(true); }}>{city.auto_dispatch ? tr("Turn off automatic dispatch", "خودکار ڈسپیچ بند کریں") : tr("Enable automatic dispatch", "خودکار ڈسپیچ فعال کریں")}</Button>
    {!isAdmin && <p className="text-xs text-muted-foreground">{tr("Only an admin can change this setting.", "یہ ترتیب صرف ایڈمن بدل سکتا ہے۔")}</p>}
    <Dialog open={open} onOpenChange={value => { if (!lock.current) setOpen(value); }}>
      <DialogContent className="max-w-md"><DialogHeader>
        <DialogTitle>{city.name.trim()} — {city.auto_dispatch ? tr("Turn off automatic dispatch?", "خودکار ڈسپیچ بند کریں؟") : tr("Enable automatic dispatch?", "خودکار ڈسپیچ فعال کریں؟")}</DialogTitle>
        <DialogDescription>{tr("Only this city's new automatic offers change. This does not cancel existing offers or assigned deliveries, close shops, or change fares. Turning on does not immediately dispatch all waiting orders.", "صرف اس شہر کی نئی خودکار آفرز کی ترتیب بدلے گی۔ جاری آفرز یا تفویض شدہ ڈیلیوریز منسوخ نہیں ہوں گی، دکانیں بند یا کرائے تبدیل نہیں ہوں گے۔ فعال کرتے ہی تمام منتظر آرڈرز فوراً تفویض نہیں ہوں گے۔")}</DialogDescription>
      </DialogHeader>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="outline" disabled={mutation.isPending} onClick={() => setOpen(false)}>{tr("Cancel", "منسوخ کریں")}</Button><Button disabled={mutation.isPending} onClick={() => void confirm()}>{mutation.isPending ? tr("Saving…", "محفوظ ہو رہا ہے…") : tr("Confirm change", "تبدیلی کی تصدیق کریں")}</Button></div>
      </DialogContent>
    </Dialog>
  </section>;
}