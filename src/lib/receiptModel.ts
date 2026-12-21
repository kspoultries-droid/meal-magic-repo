import { customerDeliveryCharge, deliveryIsFree } from './firstOrderPromo';
import { orderCashDue, orderWalletPaid, walletRefunded } from './walletPay';
import { receiptAddress } from './receiptAddress';

export type ReceiptKind = 'kitchen' | 'picking' | 'bill';
export type ReceiptOptions = { restaurantName?: string; ntn?: string | null; taxPercent?: number; width?: 58 | 80; service?: 'food' | 'shop' | 'ration'; helpline?: string; referenceOnly?: boolean };
export type ReceiptLine = { text: string; right?: string; size?: number; bold?: boolean; center?: boolean; rule?: boolean; qr?: boolean };
export const RECEIPT_SITE = 'https://easylife.apnahub.online';
export const RECEIPT_APP_URL = `${RECEIPT_SITE}/install`;

/** Presentation only: persisted accepted prices and collection snapshots remain authoritative. */
export const receiptLines = (order: any, kind: ReceiptKind, opts: ReceiptOptions = {}): ReceiptLine[] => {
  const L: ReceiptLine[] = [];
  const bill = kind === 'bill';
  const shop = opts.service === 'shop';
  L.push({ text: 'EasyLife', size: 38, bold: true, center: true });
  L.push({ text: bill ? 'گاہک کا بل' : kind === 'picking' ? 'سامان کی پکنگ سلپ' : 'کچن سلپ', size: 25, bold: true, center: true });
  if (opts.restaurantName) L.push({ text: `آرڈر کا کاروبار: ${opts.restaurantName}`, size: 20, center: true });
  if (bill && opts.ntn) L.push({ text: `کاروبار NTN: ${opts.ntn}`, size: 18, center: true });
  L.push({ text: `#${String(order.id).slice(0, 8).toUpperCase()}`, size: 30, bold: true, center: true });
  const date = new Date(order.created_at);
  if (!Number.isNaN(date.getTime())) L.push({ text: date.toLocaleString('en-PK', { timeZone: 'Asia/Karachi', hour12: true }), size: 19, center: true });
  const provisional = shop && ['pending', 'confirmed', 'picking', 'preparing', 'packed'].includes(order.status);
  if (bill && provisional) L.push({ text: 'ابتدائی بل — پیکنگ کے بعد رقم بدل سکتی ہے', bold: true, center: true });
  if (bill && order.receiver_name) L.push({ text: `وصول کنندہ: ${order.receiver_name}`, size: 20 });
  if (bill && order.delivery_address) L.push({ text: `ڈیلیوری پتہ: ${receiptAddress(order.delivery_address)}`, size: 20 });
  if (bill && order.receiver_phone) L.push({ text: `رابطہ: ***${String(order.receiver_phone).slice(-4)}`, size: 19 });
  L.push({ text: '', rule: true });
  const items = order.order_items || order.items || [];
  for (const i of items) {
    const qty = Number(i.quantity ?? i.requested_qty ?? 0);
    const line = Number(i.final_line_total ?? Number(i.price ?? i.unit_price ?? 0) * qty);
    L.push({ text: `${qty}× ${i.name}${i.variant_label ? ' — ' + i.variant_label : ''}`, right: bill ? String(Math.round(line)) : undefined, bold: true });
    if (bill && i.price != null) L.push({ text: `فی عدد: Rs ${Number(i.price)}`, size: 18 });
    if (i.weight_kg) L.push({ text: `وزن: ${i.weight_kg} kg`, size: 19 });
    if (Array.isArray(i.options) && i.options.length) L.push({ text: i.options.map((o: any) => `${o.quantity > 1 ? o.quantity + '× ' : ''}${o.choice}`).join(' • '), size: 20 });
  }
  L.push({ text: '', rule: true });
  const notes = order.special_instructions || order.notes;
  if (notes) { L.push({ text: `ہدایات: ${notes}`, size: 20 }); L.push({ text: '', rule: true }); }
  if (!bill) return L;
  const total = Math.max(0, Number(order.final_amount ?? order.total_amount) || 0);
  const discount = Math.max(0, Number(order.discount_amount) || 0);
  const fee = customerDeliveryCharge(order);
  const courier = ['courier', 'intercity'].includes(order.delivery_mode_calc || order.delivery_method);
  if (!opts.referenceOnly) {
    L.push({ text: 'اشیا کا حساب', right: `Rs ${Math.round(Math.max(0, total - fee + discount))}` });
    if (discount) L.push({ text: 'واؤچر / رعایت', right: `− Rs ${Math.round(discount)}` });
    L.push({ text: courier ? 'شپنگ (اس بل میں)' : 'ڈیلیوری', right: deliveryIsFree(order) ? 'مفت' : `Rs ${fee}` });
    L.push({ text: 'کل', right: `Rs ${Math.round(total)}`, size: 30, bold: true });
    if (orderWalletPaid(order) > 0) L.push({ text: walletRefunded(order) ? 'والیٹ میں واپس' : 'والیٹ سے ادا', right: `Rs ${orderWalletPaid(order)}` });
    if (['cancelled', 'returned_to_store'].includes(order.status)) L.push({ text: 'منسوخ / واپس — نقد وصول نہ کریں', bold: true, center: true });
    else if (order.cash_received_at && order.cash_received != null) L.push({ text: 'نقد وصول شدہ', right: `Rs ${Number(order.cash_received)}`, bold: true });
    else if (opts.service === 'ration') L.push({ text: 'یہ حوالہ ہے — منظور شدہ بل کے مطابق ادائیگی', size: 20 });
    else if (courier) {
      L.push({ text: 'کورئیر پارسل — رائیڈر کی نقد وصولی نہیں', bold: true, center: true });
      if (order.courier_payment_type) L.push({ text: `کورئیر ادائیگی: ${order.courier_payment_type}`, size: 19 });
      if (order.tracking_number) L.push({ text: `ٹریکنگ: ${order.tracking_number}`, size: 19 });
    } else if (!order.payment_method || order.payment_method === 'cod') L.push({ text: provisional ? 'ابتدائی باقی نقد' : 'باقی نقد رقم', right: `Rs ${Math.round(orderCashDue(order))}`, size: 28, bold: true });
    else L.push({ text: `ادائیگی کا طریقہ: ${order.payment_method}`, size: 20 });
  } else L.push({ text: 'فہرست کا حوالہ — قابل وصول بل نہیں', bold: true, center: true });
  L.push({ text: '', rule: true });
  L.push({ text: 'EasyLife کے ساتھ آسان خریداری', size: 24, bold: true, center: true });
  L.push({ text: 'کھانا • گروسری • بازار', size: 21, center: true });
  L.push({ text: 'ایپ کھولنے کے لیے اسکین کریں', size: 19, center: true });
  L.push({ text: '', qr: true, center: true });
  L.push({ text: 'easylife.apnahub.online', size: 19, center: true });
  if (opts.helpline && /^\+?[0-9]{10,15}$/.test(opts.helpline)) L.push({ text: `EasyLife مدد: ${opts.helpline}`, size: 20, center: true });
  L.push({ text: 'شکریہ — EasyLife', size: 23, bold: true, center: true });
  return L;
};
