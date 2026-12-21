/** Renders a receipt as a monochrome-friendly image so thermal printers print Urdu correctly. */
import { escPosRaster } from "./thermalPrinter";
import type { ReceiptLine } from "./receiptModel";
export { receiptLines } from "./receiptModel";
export type { ReceiptLine } from "./receiptModel";

const wrap = (ctx: CanvasRenderingContext2D, text: string, max: number) => {
  const out: string[] = []; let cur = "";
  for (const word of text.split(" ")) {
    // Split even a single long token (URL, SKU or dish name) instead of clipping it.
    const chunks: string[] = []; let chunk = "";
    for (const char of Array.from(word)) {
      if (chunk && ctx.measureText(chunk + char).width > max) { chunks.push(chunk); chunk = char; }
      else chunk += char;
    }
    if (chunk) chunks.push(chunk);
    for (const w of chunks) { const t = cur ? cur + " " + w : w; if (ctx.measureText(t).width > max && cur) { out.push(cur); cur = w; } else cur = t; }
  }
  out.push(cur); return out;
};

/** width in dots: 384 for 58mm, 576 for 80mm printers. */
export const receiptCanvas = (lines: ReceiptLine[], width = 384, qr?: HTMLImageElement): HTMLCanvasElement => {
  const pad = 16, font = (l: ReceiptLine) => `${l.bold ? "bold " : ""}${l.size ?? 24}px "Noto Sans Arabic Variable", Arial, sans-serif`;
  const c = document.createElement("canvas"); const ctx = c.getContext("2d")!;
  const rows: { l: ReceiptLine; parts: string[]; h: number }[] = lines.map((l) => {
    ctx.font = font(l); const h = Math.round((l.size ?? 24) * 1.6);
    if (l.qr) return { l, parts: [""], h: 238 };
    if (l.rule) return { l, parts: [""], h: 16 };
    const rightW = l.right ? ctx.measureText(l.right).width + 12 : 0;
    return { l, parts: wrap(ctx, l.text, width - pad * 2 - rightW), h };
  });
  c.width = width; c.height = rows.reduce((s, r) => s + r.h * r.parts.length, 0) + pad * 2 + 96;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = "#000"; ctx.textBaseline = "middle";
  let y = pad;
  for (const { l, parts, h } of rows) {
    if (l.qr) { if (!qr) throw new Error("Receipt QR is not ready"); ctx.imageSmoothingEnabled = false; ctx.drawImage(qr, Math.floor((width - 222) / 2), y + 8, 222, 222); y += h; continue; }
    if (l.rule) { ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(pad, y + 8); ctx.lineTo(width - pad, y + 8); ctx.stroke(); y += h; continue; }
    ctx.font = font(l); const dir = /[\u0600-\u06FF]/.test(l.text) ? "rtl" : "ltr"; ctx.direction = dir;
    parts.forEach((p, idx) => {
      if (l.center) { ctx.textAlign = "center"; ctx.fillText(p, width / 2, y + h / 2); }
      else { ctx.textAlign = "right"; ctx.fillText(p, width - pad, y + h / 2); }
      if (idx === 0 && l.right) { ctx.direction = "ltr"; ctx.textAlign = "left"; ctx.fillText(l.right, pad, y + h / 2); ctx.direction = dir; }
      y += h;
    });
  }
  return c;
};
export const receiptPng = (lines: ReceiptLine[], width = 384, qr?: HTMLImageElement): string => receiptCanvas(lines, width, qr).toDataURL("image/png");
/** ESC/POS bytes for a direct Bluetooth / USB thermal printer. */
export const receiptEscPos = (lines: ReceiptLine[], width: number, qr?: HTMLImageElement): Uint8Array => {
  const canvas = receiptCanvas(lines, width, qr);
  return escPosRaster(canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height));
};

/** Fallback only for the Android app, whose built-in browser has no Bluetooth / USB access. */
export const RAWBT_PLAY_URL = "https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter";
export const rawbtUrl = (pngDataUrl: string) => `rawbt:${pngDataUrl}`;
/** Chrome Android requires an explicit package intent, triggered by the user's tap. */
export const rawbtIntentUrl = (pngDataUrl: string) => {
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(pngDataUrl)) throw new Error("Invalid receipt image");
  return `intent:${pngDataUrl}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;S.browser_fallback_url=${encodeURIComponent(RAWBT_PLAY_URL)};end;`;
};
export const receiptDots = (width: 58 | 80) => width === 80 ? 576 : 384;
