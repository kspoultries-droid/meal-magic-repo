import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { tr } from "@/lib/i18n/tr";
import { FIRST_ORDER_MIN, firstOrderShortfall } from "@/lib/firstOrderPromo";

/** Shown below Rs 500 only when the server says this account still qualifies for the first-order offer. */
export default function FirstOrderHint({ subtotal, userId }: { subtotal: number; userId: string }) {
  const [eligible, setEligible] = useState(false);
  useEffect(() => {
    let live = true;
    (supabase.rpc as any)("my_food_first_order_subsidy", { _subtotal: FIRST_ORDER_MIN, _fee: 1 })
      .then(({ data, error }: any) => { if (live) setEligible(!error && Number(data) > 0); });
    return () => { live = false; };
  }, [userId]);
  if (!eligible) return null;
  const left = firstOrderShortfall(subtotal);
  return (
    <p data-testid="first-order-hint" className="rounded-lg bg-primary/10 px-2 py-1.5 text-xs font-bold text-primary">
      {tr(`Add Rs ${left} more for free delivery on your first order`, `مزید Rs ${left} کی اشیاء شامل کریں — پہلے آرڈر پر مفت ڈیلیوری`)}
    </p>
  );
}
