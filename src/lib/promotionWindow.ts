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

export type VoucherScheduleError = "invalid-start" | "invalid-end" | "end-before-start" | null;

export function localDateTimeToIso(value: string): string | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

export function isoToLocalDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function voucherScheduleError(validFrom: string, validUntil: string): VoucherScheduleError {
  const from = validFrom ? localDateTimeToIso(validFrom) : null;
  const until = validUntil ? localDateTimeToIso(validUntil) : null;
  if (validFrom && !from) return "invalid-start";
  if (validUntil && !until) return "invalid-end";
  if (from && until && Date.parse(until) <= Date.parse(from)) return "end-before-start";
  return null;
}
