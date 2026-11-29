import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Phone, User, KeyRound } from "lucide-react";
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
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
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
        const r = await verifyOtpLogin(sentPhone.current, value, name.trim());
        onDone(sentPhone.current, r.created);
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
      await sendOtp(p);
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

  return (
    <div className="space-y-3">
      {step === "phone" ? (
        <>
          {purpose === "login" && (
            <div className="relative">
              <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input aria-label={tr("Your name (new accounts)", "آپ کا نام (نئے اکاؤنٹ کے لیے)")} placeholder={tr("Your name (new accounts)", "آپ کا نام (نئے اکاؤنٹ کے لیے)")}
                value={name} onChange={(e) => setName(e.target.value)} className="pl-10" maxLength={80} />
            </div>
          )}
          <div className="relative">
            <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input aria-label={tr("Mobile number", "موبائل نمبر")} type="tel" inputMode="numeric" autoComplete="tel" placeholder="03001234567" dir="ltr"
              value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, "").slice(0, 13))} className="pl-10" />
          </div>
          <Button type="button" className="w-full" disabled={busy || wait > 0} onClick={send}>
            {busy ? tr("Sending…", "بھیجا جا رہا ہے…") : wait > 0 ? tr(`Wait ${wait}s`, `${wait} سیکنڈ انتظار کریں`) : tr("Send code", "کوڈ بھیجیں")}
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground text-center">
            {tr("A 6-digit code was sent by SMS to", "6 ہندسوں کا کوڈ SMS پر بھیجا گیا:")} <span className="font-semibold text-foreground" dir="ltr">{sentPhone.current}</span>
          </p>
          <div className="relative">
            <KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input aria-label={tr("SMS code", "SMS کوڈ")} inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" dir="ltr" maxLength={6}
              value={code} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) void verify(v); }}
              className="pl-10 tracking-[0.5em] text-center text-lg" autoFocus />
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
      )}
      {error && <p role="alert" className="text-sm text-destructive text-center">{error}</p>}
    </div>
  );
}
