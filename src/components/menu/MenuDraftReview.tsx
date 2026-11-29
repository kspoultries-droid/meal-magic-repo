import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Trash2 } from 'lucide-react';
import { menuConflicts, type MenuSeed, type ExistingMenu } from '@/lib/menuOnboarding';
import { tr } from '@/lib/i18n/tr';
export default function MenuDraftReview({ items, existing, onChange, disabled }: { items: MenuSeed[]; existing: ExistingMenu[]; onChange: (items: MenuSeed[]) => void; disabled?: boolean }) {
  const conflicts = menuConflicts(items, existing);
  const patch = (index: number, value: Partial<MenuSeed>) => onChange(items.map((item, i) => i === index ? { ...item, ...value } : item));
  return <div className="space-y-2">{items.map((item, index) => <div key={index} className="border border-border rounded-md p-3 space-y-2">
    <div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">{index + 1}</span><Input aria-label={tr(`Dish name ${index + 1}`, `ڈش کا نام ${index + 1}`)} disabled={disabled} value={item.name} onChange={e => patch(index, { name: e.target.value })} /><Button size="icon" variant="ghost" disabled={disabled} title={tr('Remove draft', 'مسودہ ہٹائیں')} aria-label={tr(`Remove draft ${index + 1}`, `مسودہ ہٹائیں ${index + 1}`)} onClick={() => onChange(items.filter((_, i) => i !== index))}><Trash2 className="size-4" /></Button></div>
    {item.name_ur && <p className="text-xs text-muted-foreground">{item.name_ur}</p>}
    <div className="grid grid-cols-2 gap-2"><label className="text-xs">{tr('Price (Rs)', 'قیمت (Rs)')}<Input aria-label={tr(`Price ${index + 1}`, `قیمت ${index + 1}`)} disabled={disabled} type="number" min="0.01" step="any" value={item.price || ''} onChange={e => patch(index, { price: Number(e.target.value) })} /></label><label className="text-xs">{tr('Size / serving', 'سائز / مقدار')}<Input aria-label={tr(`Serving ${index + 1}`, `مقدار ${index + 1}`)} disabled={disabled} value={item.unit} onChange={e => patch(index, { unit: e.target.value })} /></label></div>
    <label className="block text-xs">{tr('Category', 'زمرہ')}<Input aria-label={tr(`Category ${index + 1}`, `زمرہ ${index + 1}`)} disabled={disabled} value={item.category} onChange={e => patch(index, { category: e.target.value })} /></label>
    {conflicts[index] && <p role="status" className="text-xs text-destructive">{conflicts[index] === 'existing' ? tr('Already in this menu (same name and serving)', 'اسی نام اور مقدار سے مینو میں موجود ہے') : tr('Repeated in this draft (same name and serving)', 'اسی نام اور مقدار کا مسودہ دوبارہ موجود ہے')}</p>}
  </div>)}</div>;
}
