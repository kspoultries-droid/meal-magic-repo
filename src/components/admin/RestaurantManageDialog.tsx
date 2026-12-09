import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Settings2, Save, RefreshCw } from 'lucide-react';
import { tr } from '@/lib/i18n/tr';
import { toast } from 'sonner';
import BannerPicker from '@/components/media/BannerPicker';
import BusinessLocationDialog from './BusinessLocationDialog';
import RestaurantMenuManager from '@/components/menu/RestaurantMenuManager';
import { restaurantSaveErrorMessage } from '@/lib/restaurantSaveError';
import { validateRestaurantSettings, type RestaurantSettingsDraft } from '@/lib/restaurantSettingsDraft';

type RestaurantRecord = { id: string; owner_id: string; name: string; image_url: string | null; description: string | null; opening_time: string | null; closing_time: string | null; delivery_time: string | null; delivery_mode: string | null; pays_delivery_fee: boolean | null; auto_print: boolean | null; ntn: string | null; tax_percent: number | null; city_id: string | null; pickup_address: string | null; pickup_lat: number | null; pickup_lng: number | null; minimum_order: number | null; free_delivery_above: number | null };
export default function RestaurantManageDialog({ restaurantId, name, onChanged }: { restaurantId: string; name: string; onChanged: () => void }) {
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [record, setRecord] = useState<RestaurantRecord | null>(null);
  const [draft, setDraft] = useState<RestaurantSettingsDraft | null>(null);
  const [ownerPhone, setOwnerPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const lock = useRef(false);
  const request = useRef(0);
  const load = async () => {
    if (!isAdmin) return;
    const seq = ++request.current;
    setError(false);
    const { data, error: readError } = await supabase.from('restaurants').select('*').eq('id', restaurantId).single();
    if (seq !== request.current) return;
    if (readError || !data) { setError(true); return; }
    const rest = data as RestaurantRecord;
    setRecord(rest);
    setDraft({ description: rest.description || '', opening_time: rest.opening_time || '08:00', closing_time: rest.closing_time || '22:00', delivery_time: rest.delivery_time || '', delivery_mode: rest.delivery_mode || 'platform', pays_delivery_fee: !!rest.pays_delivery_fee, auto_print: !!rest.auto_print, ntn: rest.ntn || '', tax_percent: String(rest.tax_percent ?? 0), minimum_order: String(rest.minimum_order ?? 200), free_delivery_above: rest.free_delivery_above ? String(rest.free_delivery_above) : '' });
    const { data: owner } = await supabase.from('profiles').select('phone').eq('id', rest.owner_id).maybeSingle();
    if (seq === request.current) setOwnerPhone(owner?.phone || '');
  };
  useEffect(() => { if (open) { setRecord(null); setDraft(null); void load(); } return () => { request.current++; }; }, [open, restaurantId, isAdmin]);
  const update = (patch: Partial<RestaurantSettingsDraft>) => setDraft(prev => prev ? { ...prev, ...patch } : prev);
  const save = async () => {
    if (!draft || lock.current || !isAdmin) return;
    const invalid = validateRestaurantSettings(draft);
    if (invalid) { toast.error(invalid === 'time' ? tr('Choose valid, different opening and closing times', 'کھلنے اور بند ہونے کے درست، مختلف اوقات منتخب کریں') : invalid === 'minimum' ? tr('Minimum order must be Rs 0–5000', 'کم از کم آرڈر Rs 0 سے 5000 تک ہو') : invalid === 'free' ? tr('Free delivery amount must be Rs 0–100000', 'فری ڈیلیوری کی رقم Rs 0 سے 100000 تک ہو') : tr('Check delivery mode and tax (0–30%)', 'ڈیلیوری موڈ اور ٹیکس (0–30%) چیک کریں')); return; }
    lock.current = true; setBusy(true);
    try {
      const { data, error: writeError } = await supabase.from('restaurants').update({ ...draft, description: draft.description.trim(), ntn: draft.ntn.trim() || null, tax_percent: Number(draft.tax_percent), minimum_order: Number(draft.minimum_order || 0), free_delivery_above: Number(draft.free_delivery_above) > 0 ? Number(draft.free_delivery_above) : null }).eq('id', restaurantId).select('id').single();
      if (writeError || !data) throw writeError || new Error(tr('Settings not saved', 'ترتیب محفوظ نہیں ہوئی'));
      toast.success(tr('Settings saved', 'ترتیب محفوظ ہو گئی')); onChanged();
    } catch (e) { toast.error(restaurantSaveErrorMessage((e as Error).message)); }
    finally { lock.current = false; setBusy(false); }
  };
  if (!isAdmin) return null;
  return <Dialog open={open} onOpenChange={next => { if (!lock.current) setOpen(next); }}><DialogTrigger asChild><Button size="sm" variant="outline" className="h-7 text-xs" aria-label={tr(`Manage ${name}`, `${name} کی ترتیب`)}><Settings2 className="size-3.5" />{tr('Manage', 'ترتیب')}</Button></DialogTrigger><DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto"><DialogHeader><DialogTitle>{name}</DialogTitle></DialogHeader>
    {error ? <div role="alert"><p>{tr('Restaurant could not be read', 'ریسٹورنٹ نہیں پڑھا جا سکا')}</p><Button variant="outline" onClick={() => void load()}><RefreshCw className="size-4" />{tr('Retry', 'دوبارہ کوشش')}</Button></div> : !draft || !record ? <p>{tr('Loading…', 'لوڈ ہو رہا ہے…')}</p> : <Tabs defaultValue="settings"><TabsList className="flex flex-wrap h-auto justify-start"><TabsTrigger value="settings">{tr('Details & hours', 'تفصیل اور اوقات')}</TabsTrigger><TabsTrigger value="menu">{tr('Menu & main dishes', 'مینو اور مرکزی ڈشیں')}</TabsTrigger><TabsTrigger value="delivery">{tr('Delivery & printing', 'ڈیلیوری اور پرنٹ')}</TabsTrigger></TabsList>
      <TabsContent value="settings" className="space-y-4"><div className="space-y-2">{record.image_url && <img className="w-full aspect-[3/1] object-cover rounded-md" src={record.image_url} alt={name} />}<BannerPicker vertical="restaurant" category={`${name} ${record.description || ''}`} hasBanner={!!record.image_url} folder={`restaurants/${restaurantId}`} recordId={restaurantId} onSave={async url => { const { data, error: saveError } = await supabase.from('restaurants').update({ image_url: url }).eq('id', restaurantId).select('id').single(); if (saveError || !data) throw saveError || new Error(tr('Banner not saved', 'بینر محفوظ نہیں ہوا')); setRecord(prev => prev ? { ...prev, image_url: url } : prev); onChanged(); }} /></div>
      <label className="block text-sm">{tr('Description', 'تعارف')}<Textarea value={draft.description} onChange={e => update({ description: e.target.value })} disabled={busy} /></label><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="text-sm">{tr('Opening time', 'کھلنے کا وقت')}<Input aria-label={tr('Opening time', 'کھلنے کا وقت')} type="time" disabled={busy} value={draft.opening_time} onChange={e => update({ opening_time: e.target.value })} /></label><label className="text-sm">{tr('Closing time', 'بند ہونے کا وقت')}<Input aria-label={tr('Closing time', 'بند ہونے کا وقت')} type="time" disabled={busy} value={draft.closing_time} onChange={e => update({ closing_time: e.target.value })} /></label></div>
      <p className="text-xs text-muted-foreground">{tr('Pakistan time', 'پاکستان کا وقت')} · {tr('Owner contact', 'اونر کا رابطہ')}: {ownerPhone || tr('Not recorded', 'درج نہیں')}</p><BusinessLocationDialog business={record} kind="restaurant" onChanged={() => { onChanged(); }} /><Button disabled={busy} onClick={() => void save()}><Save className="size-4" />{tr('Save settings', 'ترتیب محفوظ کریں')}</Button></TabsContent>
      <TabsContent value="menu"><RestaurantMenuManager restaurantId={restaurantId} /></TabsContent>
      <TabsContent value="delivery" className="space-y-4"><label className="block text-sm">{tr('Delivery mode', 'ڈیلیوری موڈ')}<select aria-label={tr('Delivery mode', 'ڈیلیوری موڈ')} disabled={busy} className="h-10 w-full border border-border rounded-md bg-background px-2" value={draft.delivery_mode} onChange={e => update({ delivery_mode: e.target.value })}><option value="platform">{tr('EasyLife rider', 'EasyLife رائیڈر')}</option><option value="self">{tr('Restaurant delivery', 'ریسٹورنٹ کی ڈیلیوری')}</option><option value="both">{tr('Both', 'دونوں')}</option></select></label><label className="block text-sm">{tr('Delivery estimate', 'ڈیلیوری کا تخمینی وقت')}<Input disabled={busy} value={draft.delivery_time} onChange={e => update({ delivery_time: e.target.value })} /></label>
      <label className="flex items-center gap-2 text-sm"><Checkbox disabled={busy} checked={draft.pays_delivery_fee} onCheckedChange={value => update({ pays_delivery_fee: value === true })} />{tr('Restaurant funds customer delivery fee', 'گاہک کی ڈیلیوری کا خرچ ریسٹورنٹ دے گا')}</label><label className="flex items-center gap-2 text-sm"><Checkbox disabled={busy} checked={draft.auto_print} onCheckedChange={value => update({ auto_print: value === true })} />{tr('Open kitchen slip on acceptance', 'قبول کرنے پر کچن سلپ کھولیں')}</label><div className="grid grid-cols-2 gap-3"><label className="text-sm">{tr('Minimum order (Rs)', 'کم از کم آرڈر (Rs)')}<Input aria-label={tr('Minimum order (Rs)', 'کم از کم آرڈر (Rs)')} disabled={busy} type="number" min={0} max={5000} value={draft.minimum_order} onChange={e => update({ minimum_order: e.target.value })} /></label><label className="text-sm">{tr('Free delivery above (Rs)', 'اس رقم سے اوپر فری ڈیلیوری (Rs)')}<Input aria-label={tr('Free delivery above (Rs)', 'اس رقم سے اوپر فری ڈیلیوری (Rs)')} disabled={busy} type="number" min={0} placeholder={tr('Off', 'بند')} value={draft.free_delivery_above} onChange={e => update({ free_delivery_above: e.target.value })} /></label></div><p className="text-xs text-muted-foreground">{tr('Above this amount the restaurant pays the delivery fee. Leave empty to turn off.', 'اس رقم سے زیادہ آرڈر پر ڈیلیوری کا خرچ ریسٹورنٹ دے گا۔ بند کرنے کے لیے خالی چھوڑیں۔')}</p><div className="grid grid-cols-2 gap-3"><label className="text-sm">NTN<Input disabled={busy} value={draft.ntn} onChange={e => update({ ntn: e.target.value })} /></label><label className="text-sm">{tr('Tax %', 'ٹیکس %')}<Input disabled={busy} type="number" min={0} max={30} step="any" value={draft.tax_percent} onChange={e => update({ tax_percent: e.target.value })} /></label></div><Button disabled={busy} onClick={() => void save()}><Save className="size-4" />{tr('Save settings', 'ترتیب محفوظ کریں')}</Button></TabsContent>
    </Tabs>}
  </DialogContent></Dialog>;
}
