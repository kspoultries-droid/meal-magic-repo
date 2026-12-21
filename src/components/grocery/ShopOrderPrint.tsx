import { useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { printOrderReceipt } from '@/lib/receiptPrint';
import { tr } from '@/lib/i18n/tr';
import { toast } from 'sonner';

/** Refresh exact order and packing lines before printing; never mutate checkout or dispatch. */
export default function ShopOrderPrint({ orderId, storeId }: { orderId: string; storeId: string }) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const print = async (kind: 'picking' | 'bill') => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try {
      const { data: order, error } = await supabase.from('grocery_cart_orders').select('*').eq('id', orderId).eq('store_id', storeId).single();
      if (error || !order) throw new Error(tr('Could not refresh this order. Retry before printing.', 'آرڈر کا تازہ بل نہیں مل سکا۔ دوبارہ کوشش کریں۔'));
      const { data: lines, error: lineError } = await supabase.from('grocery_order_items').select('*').eq('order_id', orderId).order('line_index');
      if (lineError) throw new Error(tr('Could not load packing changes. Retry before printing.', 'پیکنگ کی تبدیلیاں نہیں مل سکیں۔ دوبارہ کوشش کریں۔'));
      const items = lines?.length ? lines.map(i => ({
        name: i.status === 'unavailable' ? `${i.name} — دستیاب نہیں` : i.substitute_name || i.name,
        variant_label: i.variant_label,
        quantity: i.status === 'unavailable' ? 0 : i.substitute_qty ?? i.picked_qty ?? i.requested_qty,
        weight_kg: i.picked_weight_kg,
        final_line_total: i.status === 'unavailable' ? 0 : i.final_line_total,
      })) : order.items;
      printOrderReceipt({ ...order, items }, kind, { service: 'shop' });
    } catch (error) { toast.error(error instanceof Error ? error.message : tr('Receipt could not open', 'رسید نہیں کھل سکی')); }
    finally { lock.current = false; setBusy(false); }
  };
  return <div className="flex flex-wrap gap-2">
    <Button size="sm" variant="outline" disabled={busy} onClick={() => void print('picking')}>{tr('Print picking slip', 'پکنگ سلپ پرنٹ')}</Button>
    <Button size="sm" variant="outline" disabled={busy} onClick={() => void print('bill')}>{tr('Print customer bill', 'گاہک کا بل پرنٹ')}</Button>
  </div>;
}
