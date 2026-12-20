import { useEffect, useState } from "react";
import { MapPin, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { farAwayKm } from "@/lib/farFromAddress";

interface Props {
  pin: { lat: number; lng: number } | null;
  onChangeAddress: () => void;
  /** Reports whether the customer still has to answer the notice; checkout holds the order until they do. */
  onPendingChange?: (pending: boolean) => void;
}

/** Asks for confirmation when the phone is far from the chosen delivery pin. Ordering for another place stays allowed
 *  once the customer answers, and it reads the phone position only when location access was already granted, so checkout shows no new prompt. */
const FarAwayNotice = ({ pin, onChangeAddress, onPendingChange }: Props) => {
  const { lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);
  const [device, setDevice] = useState<{ lat: number; lng: number } | null>(null);
  const [confirmedFor, setConfirmedFor] = useState("");

  useEffect(() => {
    if (!navigator.geolocation || !navigator.permissions?.query) return;
    let live = true;
    navigator.permissions.query({ name: "geolocation" as PermissionName }).then((status) => {
      if (!live || status.state !== "granted") return;
      navigator.geolocation.getCurrentPosition(
        (pos) => { if (live) setDevice({ lat: pos.coords.latitude, lng: pos.coords.longitude }); },
        () => { /* Position unknown: stay quiet. */ },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 5 * 60 * 1000 },
      );
    }).catch(() => { /* Permission state unknown: stay quiet. */ });
    return () => { live = false; };
  }, []);

  const km = farAwayKm(device, pin);
  const key = pin ? `${pin.lat},${pin.lng}` : "";
  const pending = km !== null && confirmedFor !== key;
  useEffect(() => { onPendingChange?.(pending); }, [pending, onPendingChange]);
  if (!pending) return null;

  return (
    <div role="status" data-testid="far-away-notice" className="rounded-xl border-2 border-primary/40 bg-muted p-3">
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p className="min-w-0 flex-1 text-xs font-semibold text-foreground">
          {L(`You are about ${km} km away from this address. Should the order be delivered here?`, `آپ اس پتے سے تقریباً ${km} کلومیٹر دور ہیں۔ کیا آرڈر اسی پتے پر پہنچانا ہے؟`)}
        </p>
        <button type="button" aria-label={L("Dismiss", "بند کریں")} onClick={() => setConfirmedFor(key)} className="shrink-0 text-muted-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onChangeAddress}>{L("Change address", "پتہ بدلیں")}</Button>
        <Button type="button" size="sm" onClick={() => setConfirmedFor(key)}>{L("Yes, deliver here", "ہاں، یہی پتہ")}</Button>
      </div>
    </div>
  );
};

export default FarAwayNotice;
