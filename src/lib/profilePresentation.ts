const PHONE_AUTH_EMAIL_SUFFIX = "@phone.easylife.app";

/** Phone-OTP accounts use a private synthetic auth email; it is not customer data. */
export function isInternalPhoneEmail(email?: string | null): boolean {
  return Boolean(email?.toLowerCase().endsWith(PHONE_AUTH_EMAIL_SUFFIX));
}

export function displayEmail(email?: string | null): string {
  return isInternalPhoneEmail(email) ? "" : email || "";
}

/** Never replace the synthetic email that the phone-otp function uses for later sign-ins. */
export function emailChangeForAccount(currentEmail?: string | null, requestedEmail = ""): string | null {
  if (!currentEmail || isInternalPhoneEmail(currentEmail)) return null;
  const next = requestedEmail.trim();
  if (!next || next.toLowerCase() === currentEmail.toLowerCase()) return null;
  return next;
}
