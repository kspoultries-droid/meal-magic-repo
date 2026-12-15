import { tr } from "@/lib/i18n/tr";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Lock, Eye, EyeOff, ArrowLeft, Mail, MailCheck } from "lucide-react";
import { recoveryLink } from "@/lib/recoveryLink";

/** Never let a stuck auth call freeze the screen. */
const within = <T,>(work: PromiseLike<T>, ms: number): Promise<T> =>
  Promise.race([Promise.resolve(work), new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

const ResetPassword = () => {
  // A valid email link shows the form at once; nothing waits on the session.
  const [checking, setChecking] = useState(!recoveryLink.accessToken && !recoveryLink.error);
  const [hasSession, setHasSession] = useState(!!recoveryLink.accessToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (recoveryLink.accessToken || recoveryLink.error) return;
    let cancelled = false;
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled && session) { setHasSession(true); setChecking(false); }
    });
    within(supabase.auth.getSession(), 4000)
      .then(({ data }) => { if (!cancelled) setHasSession((had) => had || !!data.session); })
      .catch(() => { /* treated as no session: the page offers a new link */ })
      .finally(() => { if (!cancelled) setChecking(false); });
    return () => { cancelled = true; authListener.subscription.unsubscribe(); };
  }, []);

  const resend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      const { error } = await within(supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` }), 15000);
      if (error) throw error;
      setSent(true);
    } catch (error: any) {
      toast.error(error.message === "timeout" ? tr("Could not send. Check your internet and try again.", "لنک نہیں بھیجا جا سکا۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔") : error.message);
    } finally {
      setLoading(false);
    }
  };

  const savePassword = async () => {
    if (recoveryLink.accessToken) {
      // Use the link's own token directly, so a busy or stuck session never blocks saving.
      const res = await within(fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/user`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${recoveryLink.accessToken}` },
        body: JSON.stringify({ password }),
      }), 15000);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) { setHasSession(false); throw new Error(tr("This link has expired. Request a new one below.", "یہ لنک پرانا ہو گیا ہے۔ نیچے سے نیا لنک منگوائیں۔")); }
        throw new Error(body.msg || body.message || body.error_description || tr("Password could not be saved", "پاسورڈ محفوظ نہیں ہو سکا"));
      }
      return;
    }
    const { error } = await within(supabase.auth.updateUser({ password }), 15000);
    if (error) throw error;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (password.length < 6) {
      toast.error(tr("Password must be at least 6 characters", "پاسورڈ کم از کم 6 حروف کا ہو"));
      return;
    }
    if (password !== confirmPassword) {
      toast.error(tr("Passwords do not match", "دونوں پاسورڈ ایک جیسے نہیں"));
      return;
    }
    setLoading(true);
    try {
      await savePassword();
      toast.success(tr("Password changed! Log in with your new password now.", "پاسورڈ بدل گیا! اب نئے پاسورڈ سے لاگ ان کریں۔"));
      await within(supabase.auth.signOut(), 4000).catch(() => { /* the new password is saved either way */ });
      navigate("/auth", { replace: true });
    } catch (error: any) {
      toast.error(error.message === "timeout" ? tr("No response. Check your internet and try again.", "جواب نہیں آیا۔ انٹرنیٹ دیکھ کر دوبارہ کوشش کریں۔") : error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-8 relative">
      <Card className="w-full max-w-md bg-card border-border shadow-elegant animate-scale-in relative">
        <CardHeader className="text-center relative">
          <Button variant="ghost" size="sm" className="absolute left-4 top-4" onClick={() => navigate("/auth")}>
            <ArrowLeft className="h-4 w-4 mr-1" /> {tr("Back", "واپس")}
          </Button>
          <div className="w-16 h-16 mx-auto mb-2 rounded-lg bg-primary flex items-center justify-center shadow-soft">
            <span className="text-primary-foreground font-extrabold text-2xl">EL</span>
          </div>
          <CardTitle className="text-2xl font-bold text-foreground">{tr("New Password", "نیا پاسورڈ")}</CardTitle>
          <CardDescription>{tr("Enter and save your new password", "نیا پاسورڈ لکھ کر محفوظ کریں")}</CardDescription>
        </CardHeader>
        <CardContent>
          {checking ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{tr("Verifying…", "جانچ ہو رہی ہے…")}</p>
          ) : !hasSession ? (
            sent ? (
              <div className="py-4 space-y-4 text-center">
                <MailCheck className="w-12 h-12 text-primary mx-auto" />
                <p className="text-sm text-foreground">{tr("A new link was sent to your email. Open the newest email and tap the link once. Check Spam too.", "نیا لنک آپ کی ای میل پر بھیج دیا گیا ہے۔ سب سے نئی ای میل کھول کر لنک ایک بار دبائیں۔ Spam بھی دیکھیں۔")}</p>
                <Button variant="outline" className="w-full" onClick={() => navigate("/auth")}>{tr("Go to Login Page", "لاگ ان صفحے پر جائیں")}</Button>
              </div>
            ) : (
              <form onSubmit={resend} className="py-2 space-y-4">
                <p role="alert" className="text-sm text-center text-muted-foreground">
                  {recoveryLink.error
                    ? tr("This link has expired or was already used. Enter your email to get a new one.", "یہ لنک پرانا ہو گیا ہے یا پہلے استعمال ہو چکا ہے۔ نیا لنک منگوانے کے لیے اپنی ای میل لکھیں۔")
                    : tr("Open this page from the link in your email. Enter your email to get a new link.", "یہ صفحہ ای میل کے لنک سے کھلتا ہے۔ نیا لنک منگوانے کے لیے اپنی ای میل لکھیں۔")}
                </p>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input type="email" autoComplete="email" dir="ltr" aria-label={tr("Email", "ای میل")} placeholder={tr("Email", "ای میل")} value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" required />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>{loading ? tr("Sending…", "بھیجا جا رہا ہے…") : tr("Send link again", "دوبارہ لنک بھیجیں")}</Button>
                <Button type="button" variant="ghost" className="w-full" onClick={() => navigate("/auth")}>{tr("Go to Login Page", "لاگ ان صفحے پر جائیں")}</Button>
              </form>
            )
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  aria-label={tr("New Password", "نیا پاسورڈ")}
                  autoComplete="new-password"
                  placeholder={tr("New Password", "نیا پاسورڈ")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-10"
                  required
                  minLength={6}
                />
                <button
                  type="button"
                  aria-label={tr("Show Password", "پاسورڈ دیکھیں")}
                  className="absolute right-3 top-3 text-muted-foreground"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  aria-label={tr("Re-enter New Password", "نیا پاسورڈ دوبارہ لکھیں")}
                  autoComplete="new-password"
                  placeholder={tr("Re-enter New Password", "نیا پاسورڈ دوبارہ لکھیں")}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="pl-10"
                  required
                  minLength={6}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? tr("Saving…", "محفوظ ہو رہا ہے…") : tr("Save Password", "پاسورڈ محفوظ کریں")}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ResetPassword;
