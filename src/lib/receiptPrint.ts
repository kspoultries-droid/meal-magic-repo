import { receiptLines, type ReceiptKind, type ReceiptOptions } from "./receiptModel";
import { receiptQrSvg } from "./receiptQr";
export type { ReceiptKind } from "./receiptModel";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));

/** HTML and thermal raster share one persisted bill model. */
export const receiptDocument = (order: any, kind: ReceiptKind, opts: ReceiptOptions = {}) => {
  const width = opts.width ?? 80;
  const rows = receiptLines(order, kind, opts).map(l => l.rule ? '<hr>' : l.qr ? `<div class="qr">${receiptQrSvg()}</div>` :
    `<div class="line ${l.center ? 'center' : ''} ${l.bold ? 'bold' : ''}" style="font-size:${(l.size ?? 24) / 2}px"><span dir="auto">${esc(l.text)}</span>${l.right != null ? `<span class="amount" dir="ltr">${esc(l.right)}</span>` : ''}</div>`).join('');
  return `<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>EasyLife — Receipt</title><style>
@page{size:${width}mm auto;margin:2mm}*{box-sizing:border-box}body{font-family:Arial,sans-serif;width:${width - 6}mm;margin:0;color:#000;background:#fff;padding:2mm 1mm 16mm;line-height:1.7}
.line{display:flex;justify-content:space-between;gap:8px;margin:3px 0;overflow-wrap:anywhere}.line>span{min-width:0}.amount{flex-shrink:0}.center{display:block;text-align:center}.bold{font-weight:700}hr{border:0;border-top:1px dashed #000;margin:6px 0}.qr{text-align:center;margin:8px 0}.qr svg{width:32mm;height:32mm}
</style></head><body>${rows}</body></html>`;
};

export const RECEIPT_PREVIEW_EVENT = "easylife:receipt-preview";
export const printOrderReceipt = (order: any, kind: ReceiptKind, opts: Parameters<typeof receiptDocument>[2] = {}) => {
  window.dispatchEvent(new CustomEvent(RECEIPT_PREVIEW_EVENT, { detail: { html: receiptDocument(order, kind, opts), kind, order, opts } }));
  return true;
};
