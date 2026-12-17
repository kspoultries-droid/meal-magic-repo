import type { DeliveryQuote } from "./deliveryPricing";

/** Processing availability is not a delivery ETA. Courier never inherits local shop-hour guidance. */
export function shopProcessingMessage(quote: Pick<DeliveryQuote, "mode" | "processing">, lang: string, now = Date.now()): string | null {
  if (["courier", "intercity"].includes(quote.mode) || !quote.processing || quote.processing.open_now) return null;
  const L = (en: string, ur: string) => lang === "ur" ? ur : en;
  const next = quote.processing.next_open_at;
  if (next && new Date(next).getTime() > now) {
    const time = new Intl.DateTimeFormat("en-PK", { timeZone: "Asia/Karachi", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(next));
    return L(`This shop is currently outside its processing availability. Its next scheduled opening is ${time} (Pakistan time). Delivery time is not confirmed; dispatch follows shop acceptance and packing.`, `دکان فی الحال سامان تیار نہیں کر رہی۔ اس کا اگلا مقررہ کھلنے کا وقت ${time} (پاکستانی وقت) ہے۔ پہنچنے کا وقت ابھی مصدقہ نہیں؛ دکان کی منظوری اور پیکنگ کے بعد روانگی ہوگی۔`);
  }
  return L("Order received outside the shop's processing availability. Await shop confirmation; delivery time is not confirmed. Dispatch follows packing.", "دکان فی الحال سامان تیار نہیں کر رہی۔ دکان کی تصدیق کا انتظار ہے؛ پہنچنے کا وقت ابھی مصدقہ نہیں۔ پیکنگ کے بعد روانگی ہوگی۔");
}
