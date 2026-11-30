/** Keep the account identity canonical; only SMS transport uses the local number. */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (/^923\d{9}$/.test(digits)) digits = "0" + digits.slice(2);
  else if (/^3\d{9}$/.test(digits)) digits = "0" + digits;
  return /^03\d{9}$/.test(digits) ? digits : null;
}

export function smsPayload(phone: string, code: string) {
  const recipient = normalizePhone(phone);
  if (!recipient || !/^\d{6}$/.test(code)) throw new Error("invalid_sms_payload");
  // Plain SMS pilot: no domain-bound WebOTP footer. Manual entry remains available.
  return {
    recipients: [recipient],
    message: `EasyLife\nverification code: ${code}. Do not share this code.`,
  };
}