import { supabase } from "@/integrations/supabase/client";
import { tr } from "@/lib/i18n/tr";

/** 03001234567 / 3001234567 / 923001234567 / +92 300 1234567 -> 03001234567, else null. */
export function normalizePkMobile(raw: string): string | null {
  let d = (raw || "").replace(/\D/g, "");
  if (/^923\d{9}$/.test(d)) d = "0" + d.slice(2);
  else if (/^3\d{9}$/.test(d)) d = "0" + d;
  return /^03\d{9}$/.test(d) ? d : null;
}

export type OtpStatus = { sms_ready: boolean; verified_phone: string | null };

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("phone-otp", { body });
  if (error) {
    let code = "server_error";
    try { code = (await (error as any).context?.json())?.error || code; } catch { /* keep default */ }
    throw new Error(code);
  }
  return data as T;
}

export const otpStatus = () => call<OtpStatus>({ action: "status" });
/** The purpose lets the server refuse, before any SMS, a number already verified on another account. */
export const sendOtp = (phone: string, purpose: "login" | "link") => call<{ sent: true }>({ action: "send", phone, purpose });
export const verifyOtpLink = (phone: string, code: string) =>
  call<{ verified_phone: string }>({ action: "verify", purpose: "link", phone, code });

export async function verifyOtpLogin(phone: string, code: string, fullName?: string) {
  const r = await call<{ email: string; secret: string; created: boolean }>({ action: "verify", purpose: "login", phone, code, full_name: fullName || undefined });
  const { error } = await supabase.auth.signInWithPassword({ email: r.email, password: r.secret });
  if (error) throw new Error("server_error");
  return r;
}

export function otpErrorText(code: string): string {
  const m: Record<string, [string, string]> = {
    invalid_phone: ["Enter a valid mobile number, e.g. 03001234567", "درست موبائل نمبر لکھیں، مثلاً 03001234567"],
    sms_not_configured: ["SMS codes are not switched on yet. Please try again later.", "SMS کوڈ کا نظام ابھی فعال نہیں ہوا۔ تھوڑی دیر بعد کوشش کریں۔"],
    wait_before_resend: ["Please wait 1 minute before asking for a new code.", "نیا کوڈ منگوانے سے پہلے 1 منٹ انتظار کریں۔"],
    too_many_codes: ["Too many codes for this number. Try again in an hour.", "اس نمبر پر بہت زیادہ کوڈ منگوائے گئے۔ 1 گھنٹے بعد کوشش کریں۔"],
    sms_failed: ["The SMS could not be sent. Please try again.", "SMS نہیں جا سکا۔ دوبارہ کوشش کریں۔"],
    wrong_code: ["Wrong or expired code.", "کوڈ غلط ہے یا اس کا وقت ختم ہو گیا۔"],
    too_many_attempts: ["Too many wrong codes. Try again in 15 minutes.", "بہت زیادہ غلط کوڈ۔ 15 منٹ بعد کوشش کریں۔"],
    phone_taken: ["This number is already verified on another account. Log in with that number, or enter a different one.", "یہ نمبر پہلے سے دوسرے اکاؤنٹ پر تصدیق شدہ ہے۔ اسی نمبر سے لاگ اِن کریں یا دوسرا نمبر لکھیں۔"],
    email_account: ["This number belongs to an email account. Please log in with your email.", "یہ نمبر ای میل والے اکاؤنٹ سے جڑا ہے۔ براہِ کرم ای میل سے لاگ اِن کریں۔"],
    not_signed_in: ["Please log in first.", "پہلے لاگ اِن کریں۔"],
  };
  const t = m[code] || ["Something went wrong. Please try again.", "کچھ غلط ہو گیا۔ دوبارہ کوشش کریں۔"];
  return tr(t[0], t[1]);
}
