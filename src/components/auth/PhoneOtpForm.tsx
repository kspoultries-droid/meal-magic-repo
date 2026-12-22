import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { supabase } from "@/integrations/supabase/client";
import { Gift, User } from "lucide-react";
import { captureRefFromUrl, clearStoredRef, getStoredRef } from "@/lib/referral";
import { tr } from "@/lib/i18n/tr";
import { normalizePkMobile, otpErrorText, sendOtp, verifyOtpLink, verifyOtpLogin } from "@/lib/phoneOtp";

type Props = {
  purpose: "login" | "link";
  initialPhone?: string;
  onDone: (phone: string, created?: boolean) => void;
};

/** Phone + 6-digit SMS code. Uses Chrome's WebOTP to fill and submit the code automatically when supported. */
export default function PhoneOtpForm({ purpose, initialPhone = "", onDone }: Props) {
  const [phone, setPhone] = useState(initialPhone);
  const [name, setName] = useState("");
  const [referral, setReferral] = useState(() => { captureRefFromUrl(); return getStoredRef(); });
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code" | "name">("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const sentPhone = useRef("");

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const verify = async (value: string) => {
    if (busy || !/^\d{6}$/.test(value)) return;
    setBusy(true); setError("");
    try {
      if (purpose === "link") {
        const r = await verifyOtpLink(sentPhone.current, value);
        onDone(r.verified_phone);
      } else {
        const r = await verifyOtpLogin(sentPhone.current, value);
        // New number: ask only for a name after the code proves the SIM, like national apps do.
        if (r.created) setStep("name"); else onDone(sentPhone.current, false);
      }
    } catch (e: any) {
      setError(otpErrorText(e.message));
    } finally {
      setBusy(false);
    }
  };

  const listenForSms = () => {
    if (typeof window === "undefined" || !("OTPCredential" in window)) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    (navigator.credentials as any).get({ otp: { transport: ["sms"] }, signal: ac.signal })
      .then((otp: any) => { if (otp?.code) { setCode(otp.code); void verify(otp.code); } })
      .catch(() => { /* user dismissed or unsupported: manual entry stays available */ });
  };

  const send = async () => {
    const p = normalizePkMobile(phone);
    if (!p) { setError(otpErrorText("invalid_phone")); return; }
    setBusy(true); setError("");
    try {
      await sendOtp(p, purpose);
      sentPhone.current = p;
      setStep("code"); setCode(""); setWait(60);
      listenForSms();
    } catch (e: any) {
      setError(otpErrorText(e.message));
      if (e.message === "wait_before_resend") setWait(60);
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    const n = name.trim();
    if (n.length < 2) { setError(tr("Please enter your name", "براہِ کرم اپنا نام لکھیں")); return; }
    setBusy(true); setError("");
    try {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        await supabase.from("profiles").update({ full_name: n }).eq("id", data.user.id);
        await supabase.auth.updateUser({ data: { full_name: n } });
        const ref = referral.trim().toUpperCase();
        if (ref) {
          const { error: refError } = await (supabase.rpc as any)("claim_signup_referral", { _code: ref });
          if (refError) { setError(/own code/i.test(refError.message) ? tr("You cannot use your own code", "آپ اپنا کوڈ استعمال نہیں کر سکتے") : tr("Referral code not found — check it or leave it empty", "ریفرل کوڈ درست نہیں — دوبارہ دیکھیں یا خالی چھوڑ دیں")); return; }
        }
      }
      clearStoredRef();
      onDone(sentPhone.current, true);
    } catch { setError(otpErrorText("server_error")); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3">
      {step === "phone" ? (
        <>
          <div className="flex items-center gap-2" dir="ltr">
            <span className="flex h-12 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-input bg-muted px-3 text-sm font-semibold">🇵🇰 +92</span>
            <Input aria-label={tr("Mobile number", "موبائل نمبر")} type="tel" inputMode="numeric" autoComplete="tel" placeholder="3001234567" dir="ltr"
              value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, "").slice(0, 13))} className="h-12 text-lg tracking-wide" />
          </div>
          <Button type="button" className="h-12 w-full text-base" disabled={busy || wait > 0} onClick={send}>
            {busy ? tr("Sending…", "بھیجا جا رہا ہے…") : wait > 0 ? tr(`Wait ${wait}s`, `${wait} سیکنڈ انتظار کریں`) : tr("Continue", "جاری رکھیں")}
          </Button>
        </>
      ) : step === "code" ? (
        <>
          <p className="text-sm text-muted-foreground text-center">
            {tr("A 6-digit code was sent by SMS to", "6 ہندسوں کا کوڈ SMS پر بھیجا گیا:")} <span className="font-semibold text-foreground" dir="ltr">{sentPhone.current}</span>
          </p>
          <div className="flex justify-center" dir="ltr">
            <InputOTP aria-label={tr("SMS code", "SMS کوڈ")} maxLength={6} inputMode="numeric" autoComplete="one-time-code" autoFocus
              value={code} onChange={(v) => { const d = v.replace(/\D/g, ""); setCode(d); if (d.length === 6) void verify(d); }}>
              <InputOTPGroup>
                {[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} className="h-12 w-11 text-lg" />)}
              </InputOTPGroup>
            </InputOTP>
          </div>
          <Button type="button" className="w-full" disabled={busy || code.length !== 6} onClick={() => verify(code)}>
            {busy ? tr("Checking…", "جانچ ہو رہی ہے…") : tr("Verify", "تصدیق کریں")}
          </Button>
          <div className="flex justify-between text-xs">
            <button type="button" className="text-primary" onClick={() => { abortRef.current?.abort(); setStep("phone"); setError(""); }}>{tr("Change number", "نمبر بدلیں")}</button>
            <button type="button" className="text-primary disabled:text-muted-foreground" disabled={busy || wait > 0} onClick={send}>
              {wait > 0 ? tr(`Resend in ${wait}s`, `${wait} سیکنڈ بعد دوبارہ بھیجیں`) : tr("Resend code", "کوڈ دوبارہ بھیجیں")}
            </button>
          </div>
        </>
      ) : null}
      {step === "name" && (
        <>
          <p className="text-sm text-center text-foreground">{tr("Number verified. What should we call you?", "نمبر کی تصدیق ہو گئی۔ آپ کا نام کیا ہے؟")}</p>
          <div className="relative">
            <User className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
            <Input aria-label={tr("Your name", "آپ کا نام")} placeholder={tr("Your name", "آپ کا نام")} value={name} onChange={(e) => setName(e.target.value)} className="h-12 pl-10" maxLength={80} autoFocus />
          </div>
          <div className="relative">
            <Gift className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
            <Input aria-label={tr("Friend's referral code (optional)", "دوست کا ریفرل کوڈ (اختیاری)")} placeholder={tr("Friend's referral code (optional)", "دوست کا ریفرل کوڈ (اختیاری)")} value={referral} onChange={(e) => setReferral(e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12))} className="h-12 pl-10 tracking-widest" dir="ltr" />
          </div>
          <Button type="button" className="h-12 w-full text-base" disabled={busy} onClick={saveName}>{tr("Create account", "اکاؤنٹ بنائیں")}</Button>
        </>
      )}
      {error && <p role="alert" className="text-sm text-destructive text-center">{error}</p>}
    </div>
  );
}
