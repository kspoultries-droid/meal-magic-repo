// Turns the server's delivery refusal into plain words; the server stays the only judge of distance.
type Pick = (en: string, ur: string) => string;

export function deliveryQuoteMessage(raw: string | null | undefined, L: Pick): string {
  const text = String(raw || "");
  const far = text.match(/does not deliver (?:this far|to your area) \(([\d.]+) km, limit ([\d.]+) km\)/i);
  if (far) {
    return L(
      `This shop cannot deliver to this location: it is ${far[1]} km away and the shop delivers within ${far[2]} km. Choose a nearer address or a nearer shop.`,
      `یہ دکان اس مقام پر ڈیلیور نہیں کر سکتی: فاصلہ ${far[1]} کلومیٹر ہے اور دکان ${far[2]} کلومیٹر تک ڈیلیور کرتی ہے۔ قریب کا پتہ یا قریب کی دکان منتخب کریں۔`,
    );
  }
  if (/does not deliver to (?:your area|this city)/i.test(text)) {
    return L("This shop does not deliver to this area.", "یہ دکان اس علاقے میں ڈیلیور نہیں کرتی۔");
  }
  if (/location pins are required/i.test(text)) {
    return L("Set your exact delivery location on the map to continue.", "آگے بڑھنے کے لیے نقشے پر اپنا درست ڈیلیوری مقام لگائیں۔");
  }
  if (/Shop is (?:not approved for new orders|closed or not approved)/i.test(text)) return L("This shop is unavailable for new orders. Choose another shop.", "یہ دکان نئے آرڈر نہیں لے سکتی۔ دوسری دکان منتخب کریں۔");
  if (/Shop is (?:closed|not accepting orders)/i.test(text)) return L("This shop is currently closed for orders. Choose another shop or try when it opens.", "یہ دکان فی الحال آرڈر کے لیے بند ہے۔ دوسری دکان منتخب کریں یا کھلنے پر کوشش کریں۔");
  return text || L("Delivery fee could not be calculated", "ڈیلیوری کی فیس نہیں مل سکی");
}
