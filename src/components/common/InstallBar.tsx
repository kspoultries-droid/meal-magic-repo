import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { Download, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { tr } from "@/lib/i18n/tr";
import { getStoredRef } from "@/lib/referral";
import { canPromptInstall, onInstallAvailability, promptInstall } from "@/lib/installPrompt";
import { installOffer, installPlatform } from "@/lib/installOffer";

const KEY = "easylife:install-bar-closed-at";
const HIDE_MS = 7 * 24 * 60 * 60 * 1000;

/** Top bar inviting customers to put EasyLife on their home screen; browsing continues underneath and no sign-in is asked. */
export const InstallBar = () => {
  const { pathname } = useLocation();
  const { user, loading, isAdmin, isRestaurantOwner, isRider, isStaff, isMechanic, isServiceManager } = useAuth();
  const [canPrompt, setCanPrompt] = useState(canPromptInstall());
  const [installed, setInstalled] = useState(() => !!window.matchMedia?.("(display-mode: standalone)").matches);
  const [steps, setSteps] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < HIDE_MS; } catch { return false; }
  });
  useEffect(() => onInstallAvailability(() => setCanPrompt(canPromptInstall())), []);
  const offer = installOffer({
    native: Capacitor.isNativePlatform(), installed, dismissed, path: pathname, canPrompt,
    partner: loading || isAdmin || isRestaurantOwner || isRider || isStaff || isMechanic || isServiceManager,
    platform: installPlatform(navigator.userAgent || "", navigator.platform, navigator.maxTouchPoints),
  });
  if (offer === "none") return null;
  const close = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ } setDismissed(true); };
  const install = async () => {
    if (offer !== "install") { setSteps(value => !value); return; }
    if (await promptInstall()) { setInstalled(true); toast.success(tr("EasyLife added to your home screen", "ایزی لائف آپ کی ہوم اسکرین پر لگ گئی")); }
  };
  const gift = !user && !!getStoredRef();
  return (
    <div data-testid="install-bar" className="border-b border-border bg-card print:hidden animate-in slide-in-from-top duration-300">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-2">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-extrabold text-primary-foreground">EL</div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{tr("EasyLife app", "ایزی لائف ایپ")}</p>
          <p className="text-xs text-muted-foreground">{gift
            ? tr("Your friend's gift: free delivery on your first food order of Rs 500 or more", "دوست کا تحفہ: Rs 500 یا زیادہ کے پہلے فوڈ آرڈر پر مفت ڈیلیوری")
            : tr("Add it to your home screen for faster ordering", "تیز آرڈر کے لیے ہوم اسکرین پر لگائیں")}</p>
        </div>
        <Button size="sm" className="shrink-0" aria-expanded={offer === "install" ? undefined : steps} onClick={() => void install()}>
          <Download className="me-1 h-4 w-4" />{offer === "install" ? tr("Install", "انسٹال") : tr("How to add", "طریقہ")}
        </Button>
        <button type="button" aria-label={tr("Close app offer", "ایپ کی پیشکش بند کریں")} onClick={close} className="shrink-0 p-1 text-muted-foreground"><X className="h-4 w-4" /></button>
      </div>
      {steps && offer !== "install" && (
        <p role="status" className="mx-auto max-w-7xl px-3 pb-2 text-xs text-foreground">{offer === "ios"
          ? tr("In Safari tap the Share button, then \"Add to Home Screen\".", "Safari میں Share بٹن دبائیں، پھر \"Add to Home Screen\" چنیں۔")
          : tr("In Chrome tap the ⋮ menu (top right), then \"Add to Home screen\" or \"Install app\".", "Chrome میں اوپر دائیں ⋮ مینو دبائیں، پھر \"Add to Home screen\" یا \"Install app\" چنیں۔")}</p>
      )}
    </div>
  );
};
