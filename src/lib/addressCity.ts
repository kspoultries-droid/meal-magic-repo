const norm = (s: string) => s.toLowerCase().replace(/[\s\-_.]+/g, "");

/** City or district named inside a saved address, for display only so a customer can tell addresses in different cities apart.
 *  Prefers the earliest known city name (addresses run specific to general), then the district, then the tehsil; null when none is named.
 *  Never used for delivery decisions: the server quotes from the pin. */
export const addressCity = (address: string | null | undefined, knownCities: string[] = []): string | null => {
  const text = (address || "").trim();
  if (!text) return null;
  const flat = norm(text);
  let best: { name: string; at: number } | null = null;
  for (const raw of knownCities) {
    const name = (raw || "").trim();
    if (!name) continue;
    const at = flat.indexOf(norm(name));
    if (at >= 0 && (!best || at < best.at)) best = { name, at };
  }
  if (best) return best.name;
  const parts = text.split(/[,،]/).map((p) => p.trim()).filter(Boolean);
  for (const pattern of [/^ضلع\s+(.+)$/, /^(.+?)\s+District$/i, /^تحصیل\s+(.+)$/, /^(.+?)\s+Tehsil$/i]) {
    for (const part of parts) {
      const m = part.match(pattern);
      if (m) return m[1].trim();
    }
  }
  return null;
};
