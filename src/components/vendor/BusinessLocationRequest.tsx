import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { MapPin, LocateFixed, Camera } from "lucide-react";
import { toast } from "sonner";
import { tr } from "@/lib/i18n/tr";
import { prepareOriginalPhoto } from "@/lib/imageEnhance";

export default function BusinessLocationRequest({ id, name, kind }: { id: string; name: string; kind: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [pin, setPin] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const uploaded = useRef<string | null>(null);
  const lock = useRef(false);
  const gpsRequest = useRef(0);
  useEffect(() => { if (!file) { setPreview(""); return; } const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url); }, [file]);
  useEffect(() => () => { gpsRequest.current++; }, []);
  const locate = () => {
    if (!navigator.geolocation) { toast.error(tr("GPS is unavailable on this device", "اس آلے پر GPS دستیاب نہیں")); return; }
    const request = ++gpsRequest.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(position => {
      if (request !== gpsRequest.current) return;
      setPin({ lat: position.coords.latitude, lng: position.coords.longitude, accuracy: Math.round(position.coords.accuracy) }); setLocating(false);
    }, () => { if (request !== gpsRequest.current) return; setLocating(false); toast.error(tr("Allow location access and try again", "مقام کی اجازت دیں اور دوبارہ کوشش کریں")); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };
  const send = async () => {
    if (!user || details.trim().length < 8 || lock.current || locating) return;
    lock.current = true; setBusy(true);
    try {
      if (file && !uploaded.current) {
        const prepared = await prepareOriginalPhoto(file);
        const path = `${user.id}/relocation/${crypto.randomUUID()}.webp`;
        const { error } = await supabase.storage.from("product-images").upload(path, prepared, { contentType: prepared.type, upsert: false });
        if (error) throw error;
        uploaded.current = supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
      }
      const gps = pin ? `\nGPS: ${pin.lat.toFixed(6)}, ${pin.lng.toFixed(6)}; accuracy ${pin.accuracy}m\nhttps://www.google.com/maps?q=${pin.lat.toFixed(6)},${pin.lng.toFixed(6)}` : "";
      const { data, error } = await supabase.from("support_tickets").insert({ user_id: user.id, category: "other", order_kind: "food", description: `Business relocation: ${kind} ${id} — ${name.slice(0,100)}${gps}\n${details.trim()}`, photo_url: uploaded.current }).select("id").single();
      if (error || !data) throw error || new Error(tr("Request was not saved", "درخواست محفوظ نہیں ہوئی"));
      toast.success(tr("Request sent for admin review", "درخواست ایڈمن کی جانچ کے لیے بھیج دی گئی")); setOpen(false); setDetails(""); setPin(null); setFile(null); uploaded.current = null;
    } catch (error) { toast.error((error as Error).message); }
    finally { lock.current = false; setBusy(false); }
  };
  return <Dialog open={open} onOpenChange={next => { if (!busy) { setOpen(next); if (!next) { gpsRequest.current++; setLocating(false); } } }}><DialogTrigger asChild><Button variant="outline" size="sm"><MapPin className="me-1.5 size-3.5" />{tr("Request location change", "مقام بدلنے کی درخواست")}</Button></DialogTrigger><DialogContent className="max-h-[90dvh] max-w-sm overflow-y-auto"><DialogHeader><DialogTitle>{tr("Request location change", "مقام بدلنے کی درخواست")}</DialogTitle></DialogHeader>
    <Button variant="outline" disabled={busy || locating} onClick={locate}><LocateFixed className="size-4" />{locating ? tr("Finding location…", "مقام حاصل ہو رہا ہے…") : tr("Use current GPS", "یہاں کا مقام لیں")}</Button>
    {pin && <div className="text-xs"><p>GPS: {pin.lat.toFixed(6)}, {pin.lng.toFixed(6)}</p><p>{tr("Accuracy", "درستگی")}: {pin.accuracy}m</p><a className="text-primary underline" href={`https://www.google.com/maps?q=${pin.lat},${pin.lng}`} target="_blank" rel="noreferrer">{tr("View on map", "نقشے پر دیکھیں")}</a></div>}
    <Textarea aria-label={tr("New address and reason", "نیا پتہ اور وجہ")} placeholder={tr("New address, map link and reason", "نیا پتہ، نقشے کا لنک اور تبدیلی کی وجہ")} value={details} disabled={busy} onChange={event => setDetails(event.target.value)} maxLength={500} />
    <label className="space-y-2 text-xs"><span className="flex items-center gap-2"><Camera className="size-4" />{tr("Shop-front photo (no private documents)", "دکان کے سامنے کی تصویر (ذاتی دستاویزات نہیں)")}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event => {
      const selected = event.target.files?.[0];
      if (!selected) return;
      if (!['image/jpeg','image/png','image/webp'].includes(selected.type) || selected.size > 10 * 1024 * 1024) { toast.error(tr("Choose a JPG, PNG or WebP photo under 10 MB", "10 MB سے کم JPG، PNG یا WebP تصویر منتخب کریں")); event.target.value = ""; return; }
      uploaded.current = null; setFile(selected);
    }} /></label>
    {preview && <img src={preview} alt={tr("Shop-front preview", "دکان کی تصویر")} className="max-h-40 w-full rounded-md object-contain" />}
    <Button disabled={busy || locating || !user || details.trim().length < 8} onClick={() => void send()}>{busy ? tr("Sending…", "بھیجا جا رہا ہے…") : tr("Send request", "درخواست بھیجیں")}</Button>
  </DialogContent></Dialog>;
}
