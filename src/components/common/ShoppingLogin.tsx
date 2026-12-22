import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import PhoneOtpForm from "@/components/auth/PhoneOtpForm";
import { lovable } from "@/integrations/lovable/index";
import { LogIn, Mail } from "lucide-react";
import { tr } from "@/lib/i18n/tr";
import { SHOPPING_LOGIN_EVENT, pendingShopping, rememberShopping, clearPendingShopping } from "@/lib/shoppingAccess";

export default function ShoppingLogin() {
  const { user, loading } = useAuth();
  const { addItems } = useCart();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [pendingItemName, setPendingItemName] = useState("");
  const keepPendingRef = useRef(false);

  useEffect(() => {
    const request = () => {
      const pending = pendingShopping();
      setPendingItemName(pending?.items[0]?.name || "");
      keepPendingRef.current = false;
      setOpen(true);
    };
    window.addEventListener(SHOPPING_LOGIN_EVENT, request);
    return () => window.removeEventListener(SHOPPING_LOGIN_EVENT, request);
  }, []);

  useEffect(() => {
    if (!user || loading || open) return;
    const pending = pendingShopping();
    if (!pending) return;
    clearPendingShopping();
    if (pending.items.length) addItems(pending.items.map(item => ({ ...item, quantity: item.quantity ?? 1 })));
    if (location.pathname + location.search !== pending.path) {
      navigate(pending.path, { replace: true });
    }
  }, [user?.id, loading, open, addItems, navigate, location.pathname, location.search]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      if (!user && !keepPendingRef.current) clearPendingShopping();
      keepPendingRef.current = false;
    }
  };

  const openForManualSignIn = () => {
    rememberShopping();
    setPendingItemName("");
    keepPendingRef.current = false;
    setOpen(true);
  };

  const continueWithEmail = () => {
    keepPendingRef.current = true;
    setOpen(false);
    navigate("/auth?method=email");
  };

  const continueWithGoogle = async () => {
    keepPendingRef.current = true;
    setOauthBusy(true);
    const { error } = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (error) {
      toast.error(error.message || tr("Google sign-in failed", "گوگل لاگ ان ناکام ہو گیا"));
      setOauthBusy(false);
    }
  };

  const shoppingPage = /^\/(grocery|bazar|wholesale|restaurant|product|category|search|services|store)(\/|$)/.test(location.pathname) || location.pathname === "/";
  const showStrip = !user && !loading && shoppingPage;

  return (
    <>
      {showStrip && (
        <div className="border-b border-border bg-background">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-1.5">
            <span className="text-xs text-muted-foreground">{tr("Sign in for your orders", "اپنے آرڈرز کے لیے لاگ ان کریں")}</span>
            <Button size="sm" variant="ghost" className="h-7 shrink-0 text-primary" onClick={openForManualSignIn}>
              <LogIn className="me-1.5 size-3.5" />{tr("Sign in", "لاگ ان")}
            </Button>
          </div>
        </div>
      )}
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent side="bottom" className="z-[70] max-h-[90vh] overflow-y-auto rounded-t-2xl sm:mx-auto sm:max-w-md">
          <SheetHeader className="mb-4 pr-8 text-start">
            <SheetTitle>
              {pendingItemName
                ? tr("Sign in to add to cart", "ٹوکری میں شامل کرنے کے لیے لاگ ان کریں")
                : tr("Sign in to Easy Life", "ایزی لائف میں لاگ ان کریں")}
            </SheetTitle>
            <SheetDescription>
              {pendingItemName
                ? tr(`"${pendingItemName}" will be added as soon as you sign in.`, `لاگ ان کرتے ہی "${pendingItemName}" خود ٹوکری میں شامل ہو جائے گا۔`)
                : tr("Enter your mobile number to log in or create an account", "لاگ اِن یا نیا اکاؤنٹ بنانے کے لیے موبائل نمبر درج کریں")}
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-3">
            <PhoneOtpForm
              purpose="login"
              onDone={(_phone, created) => {
                keepPendingRef.current = true;
                toast.success(created ? t("auth.accountCreated") : t("auth.loginSuccess"));
                setOpen(false);
              }}
            />

            {!Capacitor.isNativePlatform() && (
              <>
                <div className="relative flex items-center justify-center py-1">
                  <div className="w-full border-t border-border" />
                  <span className="absolute bg-background px-3 text-xs text-muted-foreground">{t("auth.or")}</span>
                </div>
                <Button type="button" variant="outline" className="w-full" disabled={oauthBusy} onClick={continueWithGoogle}>
                  <svg className="me-2 h-4 w-4" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                  {t("auth.googleLogin")}
                </Button>
              </>
            )}

            <Button type="button" variant="ghost" className="w-full text-sm" onClick={continueWithEmail}>
              <Mail className="me-2 h-4 w-4" />{tr("Continue with email instead", "ای میل سے جاری رکھیں")}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}