import { useEffect, useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Briefcase, Check, Home, LocateFixed, MapPin, MapPinned, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { reverseGeocode, useDeliveryLocation, type DeliveryLocation } from "@/hooks/useDeliveryLocation";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { addressCity } from "@/lib/addressCity";
import { tr } from "@/lib/i18n/tr";
import { receiptAddress } from "@/lib/receiptAddress";
import PinPicker, { type Pin } from "./PinPicker";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelected?: (loc: DeliveryLocation) => void;
}

const hasPin = (a: DeliveryLocation) => a.lat != null && a.lng != null;
const LABELS = [
  { en: "Home", ur: "گھر", icon: Home },
  { en: "Office", ur: "دفتر", icon: Briefcase },
  { en: "Other", ur: "دوسرا", icon: MapPin },
];

/** One place for every way of choosing a delivery address: current location, a saved address, or a new one pinned on the map. */
const LocationSheet = ({ open, onOpenChange, onSelected }: Props) => {
  const { location, saved, loading, select, detect, saveNew, refresh } = useDeliveryLocation();
  // null = form closed; { id } = adding the missing map point to that saved address; {} = a brand-new address.
  const [form, setForm] = useState<{ id?: string } | null>(null);
  const [text, setText] = useState("");
  const [label, setLabel] = useState(0);
  const [pin, setPin] = useState<Pin | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: cityNames = [] } = useQuery({
    queryKey: ["city-names"],
    enabled: open,
    staleTime: 10 * 60 * 1000,
    queryFn: async () => ((await supabase.from("cities").select("name").order("name")).data || []).map((c) => c.name as string),
  });

  useEffect(() => {
    if (open) refresh();
    else setForm(null);
  }, [open, refresh]);

  const use = (loc: DeliveryLocation) => {
    select(loc);
    onSelected?.(loc);
    onOpenChange(false);
  };

  const openForm = (a?: DeliveryLocation) => {
    setForm(a?.id ? { id: a.id } : {});
    setText(a?.address || "");
    setLabel(0);
    setPin(null);
  };

  const save = async () => {
    if (!pin || saving) return;
    setSaving(true);
    try {
      // The customer's own words are kept as written; the map supplies the exact point.
      const address = text.trim() || (await reverseGeocode(pin.lat, pin.lng));
      let loc: DeliveryLocation;
      if (form?.id) {
        const current = saved.find((a) => a.id === form.id);
        const { data, error } = await supabase.from("user_addresses").update({ address, lat: pin.lat, lng: pin.lng }).eq("id", form.id).select("id").maybeSingle();
        if (error || !data) throw error ?? new Error("not saved");
        loc = { id: form.id, label: current?.label || tr("Address", "پتہ"), address, lat: pin.lat, lng: pin.lng };
        select(loc);
        await refresh();
      } else {
        loc = await saveNew({ label: tr(LABELS[label].en, LABELS[label].ur), address, lat: pin.lat, lng: pin.lng });
      }
      toast.success(tr("Address saved with its map point", "پتہ نقشے کے مقام کے ساتھ محفوظ ہو گیا"));
      setForm(null);
      onSelected?.(loc);
      onOpenChange(false);
    } catch {
      toast.error(tr("The address could not be saved. Please try again.", "پتہ محفوظ نہیں ہو سکا۔ دوبارہ کوشش کریں۔"));
    } finally {
      setSaving(false);
    }
  };

  const active = (a: DeliveryLocation) => (a.id && location?.id ? a.id === location.id : location?.address === a.address);
  const startPin = location && hasPin(location) ? { lat: Number(location.lat), lng: Number(location.lng) } : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="z-[80] max-h-[90vh] overflow-y-auto rounded-t-3xl">
        <SheetHeader className="text-start">
          <SheetTitle className="flex items-center gap-2 text-base font-extrabold">
            <MapPin className="h-4 w-4 text-primary" /> {tr("Delivery address", "ڈیلیوری کا پتہ")}
          </SheetTitle>
          <SheetDescription className="text-xs">
            {tr("Choose where the rider should bring your order.", "منتخب کریں کہ رائیڈر آپ کا آرڈر کہاں پہنچائے۔")}
          </SheetDescription>
        </SheetHeader>

        {form ? (
          <div className="mt-4 space-y-3" data-testid="address-form">
            <div className="flex items-center justify-between">
              <p className="text-sm font-extrabold text-foreground">
                {form.id ? tr("Add the map point for this address", "اس پتے کا نقشے پر مقام لگائیں") : tr("New address", "نیا پتہ")}
              </p>
              <button type="button" aria-label={tr("Back to addresses", "پتوں کی فہرست پر واپس")} onClick={() => setForm(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <PinPicker start={startPin} startIsOwnPosition={!form.id && location?.source === "gps"} onChange={setPin} />
            <Input
              aria-label={tr("House, street and area", "مکان، گلی اور علاقہ")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={200}
              placeholder={tr("House no., street, area, city", "مکان نمبر، گلی، علاقہ، شہر")}
              className="h-11 rounded-xl"
            />
            <p className="text-[11px] text-muted-foreground">
              {tr("Leave it empty to use the address found for the pin.", "خالی چھوڑیں تو پن والے مقام کا پتہ خود لکھ دیا جائے گا۔")}
            </p>
            {!form.id && (
              <div className="flex gap-2" role="radiogroup" aria-label={tr("Address name", "پتے کا نام")}>
                {LABELS.map((l, i) => (
                  <button key={l.en} type="button" role="radio" aria-checked={label === i} onClick={() => setLabel(i)}
                    className={`flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors ${label === i ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground"}`}>
                    <l.icon className="h-3.5 w-3.5" /> {tr(l.en, l.ur)}
                  </button>
                ))}
              </div>
            )}
            {!pin && <p data-testid="pin-not-placed" className="text-[11px] font-bold text-foreground">{tr("Place the pin on the map first.", "پہلے نقشے پر پن اپنی جگہ رکھیں۔")}</p>}
            <Button className="h-12 w-full rounded-xl bg-gradient-primary font-bold" disabled={!pin || saving} onClick={save}>
              <Check className="me-1 h-4 w-4" /> {saving ? tr("Saving…", "محفوظ ہو رہا ہے…") : tr("Save and deliver here", "محفوظ کریں اور یہیں منگوائیں")}
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                className="h-auto min-h-12 flex-col gap-1 rounded-2xl border-primary/40 py-2.5 text-xs font-bold text-primary"
                disabled={loading}
                onClick={async () => {
                  const loc = await detect();
                  if (!loc) return toast.error(tr("Location not found — allow it in your browser, or pin it on the map.", "لوکیشن نہیں مل سکی — براؤزر میں اجازت دیں یا نقشے پر مقام لگائیں۔"));
                  toast.success(tr("Location set", "لوکیشن سیٹ ہو گئی"));
                  onSelected?.(loc);
                  onOpenChange(false);
                }}
              >
                <LocateFixed className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} />
                {tr("Use my current location", "موجودہ لوکیشن استعمال کریں")}
              </Button>
              <Button variant="outline" data-testid="new-address" className="h-auto min-h-12 flex-col gap-1 rounded-2xl border-primary/40 py-2.5 text-xs font-bold text-primary" onClick={() => openForm()}>
                <MapPinned className="h-5 w-5" />
                {tr("New address on the map", "نقشے پر نیا پتہ")}
              </Button>
            </div>

            {saved.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-muted-foreground">{tr("Saved addresses", "محفوظ شدہ پتے")}</p>
                {saved.map((a) => {
                  const on = active(a);
                  const city = addressCity(a.address, cityNames);
                  return (
                    <div key={a.id || a.address} data-testid="saved-address" className={`rounded-2xl border p-3 transition-all ${on ? "border-primary bg-primary/10" : "border-border bg-card"}`}>
                      <button type="button" onClick={() => use(a)} className="flex w-full items-start gap-2 text-start">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-foreground">
                            {a.label}
                            {city && <span data-testid="saved-address-city" className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-extrabold text-primary">{city}</span>}
                          </span>
                          <span className="block line-clamp-2 text-[11px] text-muted-foreground">{receiptAddress(a.address)}</span>
                        </span>
                        {on && <Check className="h-4 w-4 shrink-0 text-primary" />}
                      </button>
                      {!hasPin(a) && a.id && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-muted px-2.5 py-1.5">
                          <span data-testid="saved-address-no-pin" className="text-[11px] font-bold text-foreground">{tr("No map point yet — delivery needs one", "نقشے کا مقام نہیں — ڈیلیوری کے لیے ضروری ہے")}</span>
                          <button type="button" onClick={() => openForm(a)} className="shrink-0 rounded-full bg-primary px-3 py-1 text-[11px] font-bold text-primary-foreground">
                            <Plus className="me-0.5 inline h-3 w-3" />{tr("Add point", "مقام لگائیں")}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default LocationSheet;
