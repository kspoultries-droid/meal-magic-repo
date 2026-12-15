import { distanceKm } from "@/lib/groceryReach";

/** Beyond this distance between the phone and the chosen delivery pin, checkout asks the customer to confirm the address. */
export const FAR_AWAY_KM = 25;

type Point = { lat?: number | null; lng?: number | null } | null | undefined;
const valid = (p: Point): p is { lat: number; lng: number } =>
  !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat as number) <= 90 && Math.abs(p.lng as number) <= 180;

/** Whole kilometres between the phone and the delivery pin when it exceeds the limit; null when near or unknown.
 *  Advisory only: ordering for another place is allowed, and the server still decides delivery. */
export const farAwayKm = (device: Point, pin: Point, limitKm = FAR_AWAY_KM): number | null => {
  if (!valid(device) || !valid(pin)) return null;
  const km = distanceKm(device.lat, device.lng, pin.lat, pin.lng);
  return km > limitKm ? Math.round(km) : null;
};
