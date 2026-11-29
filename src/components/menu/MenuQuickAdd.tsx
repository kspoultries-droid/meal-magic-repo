import { useRef, useState } from 'react';
import readXlsxFile from 'read-excel-file/browser';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ListPlus, FileUp, Download } from 'lucide-react';
import { FOOD_MASTER_GROUPS, FOOD_MASTER_ITEMS } from '@/lib/foodMasterCatalog';
import { assertMenuBatch, parseMenuRows, type ExistingMenu, type MenuSeed } from '@/lib/menuOnboarding';
import { parseCsv } from '@/lib/inventoryImport';
import { matchesSearch } from '@/lib/searchMatch';
import { tr } from '@/lib/i18n/tr';
import { toast } from 'sonner';
import MenuDraftReview from './MenuDraftReview';
export default function MenuQuickAdd({ existing, onSave }: { existing: ExistingMenu[]; onSave: (items: MenuSeed[]) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState('all');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<MenuSeed[]>([]);
  const [errors, setErrors] = useState<number[]>([]);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const pick = (item: typeof FOOD_MASTER_ITEMS[number]) => {
    const has = items.some(d => d.name === item.name);
    setItems(has ? items.filter(d => d.name !== item.name) : [...items, { ...item, price: 0, unit: '', description: '' }]);
  };
  const readFile = async (file: File) => {
    if (lock.current) return;
    if (file.size > 2 * 1024 * 1024 || !/\.(csv|xlsx)$/i.test(file.name)) { toast.error(tr('Choose CSV/XLSX under 2 MB', '2 MB سے کم CSV/XLSX منتخب کریں')); return; }
    lock.current = true; setBusy(true);
    try {
      const rows = /\.xlsx$/i.test(file.name) ? ((await readXlsxFile(file))[0]?.data || []) as unknown[][] : parseCsv(await file.text());
      if (rows.length > 151) throw new Error(tr('Maximum 150 dishes per restaurant', 'ہر ریسٹورنٹ میں زیادہ سے زیادہ 150 ڈشیں'));
      const parsed = parseMenuRows(rows);
      setItems(parsed.items); setErrors(parsed.errors); setReview(true);
    } catch (e) { toast.error(e instanceof Error ? e.message : tr('File could not be read', 'فائل نہیں پڑھی جا سکی')); }
    finally { lock.current = false; setBusy(false); }
  };
  const save = async () => {
    if (lock.current || errors.length) return;
    try { assertMenuBatch(items, existing); } catch (e) { toast.error((e as Error).message); return; }
    lock.current = true; setBusy(true);
    try { await onSave(items); setItems([]); setReview(false); setOpen(false); }
    catch (e) { toast.error((e as Error).message || tr('Could not save', 'محفوظ نہیں ہوا')); }
    finally { lock.current = false; setBusy(false); }
  };
  const template = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFFname,price,unit,category,description\r\n'], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'menu-template.csv'; link.click(); URL.revokeObjectURL(url);
  };
  return <Dialog open={open} onOpenChange={next => { if (!lock.current) setOpen(next); }}><DialogTrigger asChild><Button size="sm" variant="outline"><ListPlus className="size-4" />{tr('Quick menu', 'فوری مینو')}</Button></DialogTrigger><DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{tr('Prepare menu', 'مینو تیار کریں')}</DialogTitle></DialogHeader>
    {review ? <><p className="text-sm font-semibold">{tr('Draft dishes', 'مسودے کی ڈشیں')}: {items.length} · {tr('Existing menu', 'موجودہ مینو')}: {existing.length}/150</p>{errors.length > 0 && <p role="alert" className="text-sm text-destructive">{tr('Invalid file rows — correct the file before saving', 'فائل کی غلط قطاریں — محفوظ کرنے سے پہلے فائل درست کریں')}: {errors.join(', ')}</p>}<MenuDraftReview items={items} existing={existing} onChange={setItems} disabled={busy} /><div className="flex flex-wrap gap-2"><Button disabled={busy || !!errors.length || !items.length} onClick={() => void save()}>{busy ? tr('Saving…', 'محفوظ ہو رہا ہے…') : tr(`Save ${items.length} dishes`, `${items.length} ڈشیں محفوظ کریں`)}</Button><Button variant="outline" disabled={busy} onClick={() => setReview(false)}>{tr('Back', 'واپس')}</Button></div></> : <Tabs defaultValue="catalog"><TabsList><TabsTrigger value="catalog">{tr('Dish names', 'ڈشوں کے نام')}</TabsTrigger><TabsTrigger value="file">CSV / XLSX</TabsTrigger></TabsList><TabsContent value="catalog" className="space-y-3"><div className="flex gap-2 flex-wrap"><Input className="sm:max-w-xs" aria-label={tr('Search dish names', 'ڈشوں کے نام تلاش کریں')} value={search} onChange={e => setSearch(e.target.value)} /><select aria-label={tr('Dish group', 'ڈشوں کا گروپ')} className="h-10 border border-border rounded-md bg-background px-2 text-sm" value={group} onChange={e => setGroup(e.target.value)}><option value="all">{tr('All categories', 'تمام زمرے')}</option>{FOOD_MASTER_GROUPS.map(g => <option key={g.category} value={g.category}>{tr(g.category, g.labelUr)}</option>)}</select></div><div className="grid grid-cols-1 gap-1 sm:grid-cols-2">{FOOD_MASTER_ITEMS.filter(i => (group === 'all' || i.category === group) && matchesSearch(search, i.name, i.name_ur)).map(i => <label key={i.name} className="flex items-center gap-2 border-b border-border py-3 text-sm"><input type="checkbox" checked={items.some(d => d.name === i.name)} onChange={() => pick(i)} /><span>{tr(i.name, i.name_ur)}</span></label>)}</div><Button disabled={!items.length} onClick={() => { setErrors([]); setReview(true); }}>{tr(`Review ${items.length} dishes`, `${items.length} ڈشیں دیکھیں`)}</Button></TabsContent><TabsContent value="file" className="space-y-3"><input type="file" ref={fileInput} accept=".csv,.xlsx" className="hidden" aria-label={tr('Menu file', 'مینو فائل')} disabled={busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void readFile(file); }} /><div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => fileInput.current?.click()}><FileUp className="size-4" />{tr('Choose file', 'فائل منتخب کریں')}</Button><Button variant="outline" onClick={template}><Download className="size-4" />{tr('Template', 'نمونہ فائل')}</Button></div></TabsContent></Tabs>}
  </DialogContent></Dialog>;
}
