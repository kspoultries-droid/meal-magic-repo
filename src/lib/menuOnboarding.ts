/** Conservative duplicate checks: never fuzzy-merge recipes, scripts or serving sizes. */
export type MenuSeed = { name: string; name_ur?: string; price: number; unit: string; category: string; description: string };
export type ExistingMenu = { id?: string; name: string; variants?: unknown };
export const MAX_RESTAURANT_DISHES = 150;
const normal = (value: string) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
export const menuIdentity = (name: string, unit = '') => `${normal(name)}\u0000${normal(unit)}`;
export function existingMenuKeys(item: ExistingMenu): string[] {
  const variants = Array.isArray(item.variants) ? item.variants : [];
  const labels = variants.flatMap(v => v && typeof v === 'object' && typeof v.label === 'string' ? [v.label] : []);
  return (labels.length ? labels : ['']).map(label => menuIdentity(item.name, label));
}
export function menuConflicts(drafts: MenuSeed[], existing: ExistingMenu[]) {
  const persisted = new Set(existing.flatMap(existingMenuKeys));
  const seen = new Set<string>();
  return drafts.map(draft => {
    const key = menuIdentity(draft.name, draft.unit);
    const reason = persisted.has(key) ? 'existing' : seen.has(key) ? 'draft' : null;
    seen.add(key);
    return reason;
  });
}
export function assertMenuBatch(drafts: MenuSeed[], existing: ExistingMenu[]) {
  if (!drafts.length || drafts.some(d => !d.name.trim() || !Number.isFinite(d.price) || d.price <= 0)) throw new Error('Every dish needs a name and a positive price / ہر ڈش کا نام اور درست قیمت ضروری ہے');
  if (existing.length + drafts.length > MAX_RESTAURANT_DISHES) throw new Error('Restaurant limit: 150 dishes / ریسٹورنٹ کی حد: 150 ڈشیں');
  if (menuConflicts(drafts, existing).some(Boolean)) throw new Error('Duplicate name and serving: review the menu / نام اور مقدار پہلے سے موجود ہیں؛ مینو دیکھیں');
}
export function parseMenuRows(rows: unknown[][]) {
  const errors: number[] = [];
  const items: MenuSeed[] = [];
  const header = (rows[0] || []).map(v => String(v ?? '').replace(/^\uFEFF/, '').trim().toLowerCase());
  if (!header.includes('name') || !header.includes('price')) return { items, errors: [1] };
  rows.slice(1).forEach((row, i) => {
    if (row.every(v => String(v ?? '').trim() === '')) return;
    const get = (key: string) => String(row[header.indexOf(key)] ?? '').trim();
    const rawPrice = get('price');
    const price = Number(rawPrice.replace(/^rs\.?\s*/i, '').replace(/,/g, ''));
    if (!get('name') || !rawPrice || !Number.isFinite(price) || price <= 0) { errors.push(i + 2); return; }
    items.push({ name: get('name'), price, unit: get('unit'), category: get('category') || 'Main', description: get('description') });
  });
  return { items, errors };
}
export function featuredSelection(current: string[], item: { id: string; image_url?: string | null }) {
  if (current.includes(item.id)) return current.filter(id => id !== item.id);
  if (!item.image_url) throw new Error('photo');
  if (current.length >= 4) throw new Error('limit');
  return [...current, item.id];
}
