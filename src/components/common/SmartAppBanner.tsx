import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useLocation } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { Download, X } from "lucide-react";
import { tr } from "@/lib/i18n/tr";
import { Button } from "@/components/ui/button";

export const APK_URL = "https://github.com/kspoultries-droid/meal-magic-repo/releases/latest/download/EasyLife.apk";
const KEY = "smart_app_banner_dismissed_at";
const HIDE_MS = 3 * 24 * 60 * 60 * 1000;

/** APK is for partners and team only (background alerts/GPS); customers use the browser app, so they never see two install offers. */
export const SmartAppBanner = () => {
  const { pathname } = useLocation();
  const { isAdmin, isRestaurantOwner, isRider, isStaff, isMechanic, isServiceManager } = useAuth();
  const isPartner = isAdmin || isRestaurantOwner || isRider || isStaff || isMechanic || isServiceManager;
  const [hidden, setHidden] = useState(() => {
    try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < HIDE_MS; } catch { return false; }
  });
  if (hidden || !isPartner || Capacitor.isNativePlatform()) return null;
  if (!/Android/i.test(navigator.userAgent || "")) return null;
  if (["/install", "/qr-poster"].includes(pathname) || pathname.startsWith("/store/")) return null;
  const close = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ } setHidden(true); };
  return (
    <div className="mx-2 my-2 flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-xl print:hidden">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-extrabold text-primary-foreground">EL</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{tr("Partner app (APK)", "پارٹنر ایپ (APK)")}</p>
        <p className="truncate text-xs text-muted-foreground">{tr("Order alerts even when the app is closed", "ایپ بند ہو تب بھی آرڈر کی اطلاع")}</p>
      </div>
      <Button asChild size="sm"><a href={APK_URL} onClick={() => { try { navigator.vibrate?.(40); } catch { /* ignore */ } toast.success(tr("Download started. If Android warns, tap \"Download anyway\" — this is our official app.", "ڈاؤن لوڈ شروع ہو گیا۔ اگر اینڈرائیڈ تنبیہ دے تو \"Download anyway\" دبائیں — یہ ہماری آفیشل ایپ ہے۔"), { id: "apk-download", duration: 8000 }); }}><Download className="mr-1 h-4 w-4" />{tr("Get app", "ایپ لیں")}</a></Button>
      <button aria-label={tr("Close", "بند کریں")} onClick={close} className="p-1 text-muted-foreground"><X className="h-4 w-4" /></button>
    </div>
  );
};
