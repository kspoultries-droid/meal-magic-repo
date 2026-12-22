import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { LocateFixed, MapPin } from "lucide-react";
import { tr } from "@/lib/i18n/tr";

export type Pin = { lat: number; lng: number };
/** Rahim Yar Khan centre: the starting view when no pin is known yet. */
export const DEFAULT_PIN: Pin = { lat: 28.4212, lng: 70.2989 };

interface Props {
  /** Where the map opens. It is only a view: nothing is reported until the customer places the pin. */
  start?: Pin | null;
  /** True when `start` is the customer's own detected position, which counts as placed without moving the map. */
  startIsOwnPosition?: boolean;
  onChange: (pin: Pin) => void;
}

/** A map the customer drags under a fixed centre pin, so the delivery point is chosen by sight, not by numbers. */
export default function PinPicker({ start, startIsOwnPosition = false, onChange }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const report = useRef(onChange);
  report.current = onChange;
  // A pin is reported only after the customer drags the map or jumps to their own position.
  const placed = useRef(false);
  const [locating, setLocating] = useState(false);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!container.current) return;
    const view = start ?? DEFAULT_PIN;
    const instance = L.map(container.current, { zoomAnimation: false, attributionControl: true }).setView([view.lat, view.lng], start ? 17 : 14);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19,
    }).addTo(instance);
    const emit = () => { if (!placed.current) return; const c = instance.getCenter(); report.current({ lat: c.lat, lng: c.lng }); };
    instance.on("dragstart", () => { placed.current = true; });
    instance.on("moveend", emit);
    if (start && startIsOwnPosition) { placed.current = true; emit(); }
    map.current = instance;
    const observer = new ResizeObserver(() => { if (map.current === instance) instance.invalidateSize({ animate: false }); });
    observer.observe(container.current);
    return () => { observer.disconnect(); instance.remove(); map.current = null; };
    // The map is created once; later pin changes come from the customer moving it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goToMe = () => {
    if (!navigator.geolocation) { setDenied(true); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLocating(false); setDenied(false); placed.current = true; map.current?.setView([pos.coords.latitude, pos.coords.longitude], 17, { animate: false }); },
      () => { setLocating(false); setDenied(true); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <div className="space-y-1.5">
      <div className="relative h-56 overflow-hidden rounded-2xl border border-border">
        <div ref={container} data-testid="pin-picker-map" className="relative z-0 h-full w-full" aria-label={tr("Map for choosing the delivery point", "ڈیلیوری کا مقام چننے کا نقشہ")} />
        <MapPin aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-[500] h-9 w-9 -translate-x-1/2 -translate-y-full fill-primary text-primary-foreground drop-shadow-md" />
        <button type="button" onClick={goToMe} disabled={locating} aria-label={tr("Move the map to where I am", "نقشہ میرے موجودہ مقام پر لے جائیں")}
          className="absolute bottom-3 end-3 z-[500] flex h-10 w-10 items-center justify-center rounded-full bg-card text-primary shadow-card active:scale-95">
          <LocateFixed className={`h-5 w-5 ${locating ? "animate-spin" : ""}`} />
        </button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {denied
          ? tr("Your location is not available — move the map by hand to your door.", "آپ کا مقام نہیں مل سکا — نقشہ ہاتھ سے ہلا کر پن اپنے دروازے پر رکھیں۔")
          : tr("Move the map until the pin sits on your door.", "نقشہ ہلائیں یہاں تک کہ پن آپ کے دروازے پر آ جائے۔")}
      </p>
    </div>
  );
}
