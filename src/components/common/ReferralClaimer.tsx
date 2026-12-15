import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { clearStoredRef, getStoredRef } from "@/lib/referral";

/**
 * Attaches a friend's remembered code after any sign-in (Google, email, phone). The server accepts it only for a
 * brand-new account with no orders; the sign-up forms keep their own editable code field, so wait while one is open.
 */
export function ReferralClaimer() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const formOpen = pathname === "/auth" || pathname === "/checkout";

  useEffect(() => {
    if (!user || formOpen) return;
    const code = getStoredRef();
    if (!code) return;
    (supabase.rpc as any)("claim_signup_referral", { _code: code }).then(
      // Keep the code only when the request never reached the server, so it can retry on the next page.
      ({ error }: any) => { if (!error || error.code) clearStoredRef(); },
      () => { /* offline: retry later */ },
    );
  }, [user?.id, formOpen]);

  return null;
}
