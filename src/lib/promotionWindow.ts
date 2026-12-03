export function promotionIsActive(until: string | null | undefined, now = Date.now()): boolean {
  if (!until) return true;
  const end = Date.parse(until);
  return Number.isFinite(end) && end > now;
}
export function promotionCountdown(until: string | null | undefined, now = Date.now()): string | null {
  if (!until || !promotionIsActive(until, now)) return null;
  const seconds = Math.floor((Date.parse(until) - now) / 1000);
  const hours = Math.floor(seconds / 3600);
  return [hours, Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function voucherIsVisible(v: { valid_until?: string | null; valid_from?: string | null; usage_limit?: number | null; used_count?: number | null }, now = Date.now()): boolean {
  if (!promotionIsActive(v.valid_until, now)) return false;
  if (v.valid_from && (!Number.isFinite(Date.parse(v.valid_from)) || Date.parse(v.valid_from) > now)) return false;
  return v.usage_limit == null || Number(v.used_count || 0) < v.usage_limit;
}
