export function parseBusinessRelocation(description: string) {
  const business = /^Business relocation: (restaurant|grocery) ([0-9a-f-]{36}) — /i.exec(description);
  const gps = /\nGPS: (-?\d+\.\d+), (-?\d+\.\d+); accuracy (\d+)m/.exec(description);
  if (!business || !gps) return null;
  const lat = Number(gps[1]), lng = Number(gps[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { kind: business[1] as "restaurant" | "grocery", id: business[2], lat, lng, accuracy: Number(gps[3]) };
}
