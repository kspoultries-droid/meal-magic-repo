/** Display-only formatting for bills and address cards: never changes the saved address or delivery pin. */
export const receiptAddress = (address: string): string => {
  const parts = address.split(/[,،\n]+/).map(p => p.trim()).filter(Boolean);
  const seen = new Set<string>();
  const compact: string[] = [];
  for (const part of parts) {
    if (/^(?:pakistan|پاکستان|punjab|پنجاب|sindh|سندھ|balochistan|بلوچستان|khyber pakhtunkhwa|خیبر پختونخوا|\d{5})$/i.test(part)) continue;
    if (/^.+\s+(?:division|ڈویژن)$/i.test(part)) continue;
    // The geocoder repeats the city as its district/tehsil. Keep it once.
    const name = part.replace(/\s+(?:tehsil|district)$/i, '').replace(/^(?:تحصیل|ضلع)\s+/, '').trim();
    const key = name.toLocaleLowerCase().replace(/\s+/g, ' ');
    if (!seen.has(key)) { seen.add(key); compact.push(name); }
  }
  // Never erase an address entirely when it contains only administrative text.
  return compact.length ? compact.join(', ') : address.trim();
};