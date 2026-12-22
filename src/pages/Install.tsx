import { tr } from "@/lib/i18n/tr";
import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Download, Smartphone, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { captureRefFromUrl, getStoredRef } from "@/lib/referral";
import { useAuth } from "@/hooks/useAuth";
import { canPromptInstall, onInstallAvailability, promptInstall } from "@/lib/installPrompt";
import { installLinkOpensShop, installPlatform } from "@/lib/installOffer";

const APK_URL = "https://github.com/kspoultries-droid/meal-magic-repo/releases/latest/download/EasyLife.apk";

const Install = () => {
  const navigate = useNavigate();
  const [ref, setRef] = useState("");
  const [params, setParams] = useSearchParams();
  const { user, loading, isAdmin, isRestaurantOwner, isRider, isStaff, isMechanic, isServiceManager } = useAuth();
  // APK is only for partners/team (background alerts, GPS); customers install the browser app without a file download or security warning.
  const isPartner = isAdmin || isRestaurantOwner || isRider || isStaff || isMechanic || isServiceManager || params.get("for") === "partner";
  const [canInstall, setCanInstall] = useState(canPromptInstall());
  const [installed, setInstalled] = useState(() => window.matchMedia?.("(display-mode: standalone)").matches);
  useEffect(() => onInstallAvailability(() => setCanInstall(canPromptInstall())), []);
  const installNow = async () => {
    try { navigator.vibrate?.(40); } catch { /* ignore */ }
    const ok = await promptInstall();
    if (ok) { setInstalled(true); toast.success(tr("EasyLife added to your home screen", "ایزی لائف آپ کی ہوم اسکرین پر لگ گئی")); }
  };

  useEffect(() => {
    captureRefFromUrl();
    setRef(getStoredRef());
  }, []);

  const platform = useMemo(() => installPlatform(navigator.userAgent || "", navigator.platform, navigator.maxTouchPoints), []);

  // A new visitor from a shared link sees the shop first; the top bar there offers the app and sign-in waits until they buy.
  if (loading) return <div className="min-h-screen bg-background" aria-busy="true" />;
  if (installLinkOpensShop({ search: params.toString() ? `?${params}` : "", signedIn: !!user, partner: isPartner })) return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <Button variant="ghost" size="sm" className="absolute left-4 top-4" onClick={() => navigate("/")}>
            <ArrowLeft className="h-4 w-4 mr-1" /> {tr("Back", "واپس")}
          </Button>
          <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-4">
            <Smartphone className="w-8 h-8 text-primary-foreground" />
          </div>
          <CardTitle className="text-2xl font-bold">{tr("Easy Life App", "Easy Life ایپ")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {ref && (
            <div className="p-4 rounded-lg bg-primary/10 border border-primary/30 text-center space-y-2">
              <p className="text-sm text-muted-foreground">{tr("Your friend's gift — free delivery on your first food order of Rs 500 or more", "دوست کا تحفہ — Rs 500 یا زیادہ کے پہلے فوڈ آرڈر پر مفت ڈیلیوری")}</p>
              <p className="text-3xl font-bold tracking-widest text-primary" dir="ltr">{ref}</p>
              <p className="text-xs text-muted-foreground">{tr("The code is added automatically when you create your account.", "اکاؤنٹ بناتے وقت یہ کوڈ خود لگ جائے گا۔")}</p>
            </div>
          )}

          {platform === "ios" ? (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-secondary text-sm space-y-1">
                <p className="font-semibold">{tr("🍎 For iPhone", "🍎 آئی فون کے لیے")}</p>
                <p className="text-muted-foreground">{tr("Tap the Share button in Safari → \"Add to Home Screen\" — The app icon will be added to your home screen.", "Safari میں Share بٹن دبائیں → \"Add to Home Screen\" — ایپ کا آئیکن ہوم اسکرین پر آ جائے گا۔")}</p>
              </div>
              <Button className="w-full" size="lg" onClick={() => navigate("/")}>
                {tr("Open EasyLife and order", "ایزی لائف کھولیں اور آرڈر کریں")}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {installed ? (
                <Button className="w-full" size="lg" onClick={() => navigate("/")}>{tr("Open EasyLife", "ایزی لائف کھولیں")}</Button>
              ) : canInstall ? (
                <Button className="w-full active:scale-95 transition-transform" size="lg" onClick={installNow}>
                  <Download className="w-5 h-5 mr-2" /> {tr("Install app", "ایپ انسٹال کریں")}
                </Button>
              ) : (
                <div className="p-3 rounded-lg bg-secondary text-sm space-y-1">
                  <p className="font-semibold">{tr("Add to home screen", "ہوم اسکرین پر لگائیں")}</p>
                  <p className="text-muted-foreground">{tr("In Chrome tap the ⋮ menu (top right) → \"Add to Home screen\" or \"Install app\".", "Chrome میں اوپر دائیں ⋮ مینو دبائیں ← \"Add to Home screen\" یا \"Install app\"۔")}</p>
                </div>
              )}
              {!installed && <Button variant="outline" className="w-full" onClick={() => navigate("/")}>{tr("Open EasyLife and order", "ایزی لائف کھولیں اور آرڈر کریں")}</Button>}
              {!isPartner && (
                <Button variant="link" className="h-auto w-full whitespace-normal text-xs" onClick={() => setParams({ for: "partner" })}>{tr("Rider or shop partner? Get the partner app (APK)", "رائیڈر یا دکاندار ہیں؟ پارٹنر ایپ (APK) لیں")}</Button>
              )}
              {isPartner && (
                <div className="rounded-lg border p-3 space-y-2">
                  <p className="text-xs font-semibold">{tr("Riders and shop partners", "رائیڈرز اور دکان پارٹنرز")}</p>
                  <p className="text-xs text-muted-foreground">{tr("Android only. Gives order alerts and rider location even when the app is closed. If Android warns, tap \"Download anyway\".", "صرف اینڈرائیڈ۔ ایپ بند ہو تب بھی آرڈر کی اطلاع اور رائیڈر کا مقام چلتا ہے۔ اینڈرائیڈ تنبیہ دے تو \"Download anyway\" دبائیں۔")}</p>
                  <Button asChild variant="secondary" className="w-full">
                    <a href={APK_URL} onClick={() => toast.success(tr("Download started — check the notification bar.", "ڈاؤن لوڈ شروع — نوٹیفکیشن بار دیکھیں۔"), { id: "apk-download" })}>
                      <Download className="w-4 h-4 mr-2" /> {tr("Partner app (APK)", "پارٹنر ایپ (APK)")}
                    </a>
                  </Button>
                </div>
              )}
              {platform === "other" && (
                <p className="text-muted-foreground text-xs text-center">{tr("iPhone users: open this page in Safari and select \"Add to Home Screen\".", "آئی فون والے یہ صفحہ Safari میں کھول کر \"Add to Home Screen\" کریں۔")}</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Install;
