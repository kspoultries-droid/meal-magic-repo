import { supabase } from '@/integrations/supabase/client';
import { assertMenuBatch, type MenuSeed } from './menuOnboarding';
/** One atomic insert with a fresh restaurant-scoped read; server caps/RLS remain authoritative. */
export async function saveMenuBatch(restaurantId: string, items: MenuSeed[]) {
  if (!restaurantId) throw new Error('Select restaurant / ریسٹورنٹ منتخب کریں');
  const { data: current, error: readError } = await supabase.from('menu_items').select('id,name,variants').eq('restaurant_id', restaurantId).limit(151);
  if (readError || !current) throw readError || new Error('Menu could not be read / مینو نہیں پڑھا جا سکا');
  assertMenuBatch(items, current);
  const { data: saved, error } = await supabase.from('menu_items').insert(items.map(i => ({
    restaurant_id: restaurantId, name: i.name.trim(), description: i.description.trim(), price: i.price,
    category: i.category.trim() || 'Main', variants: i.unit.trim() ? [{ id: 'base', label: i.unit.trim(), price: i.price }] : [],
  }))).select('id');
  if (error) throw error;
  if (saved?.length !== items.length) throw new Error('Save acknowledgement incomplete; refresh before retry / تصدیق نامکمل ہے؛ دوبارہ کوشش سے پہلے مینو تازہ کریں');
  return saved;
}
