import { tr } from "@/lib/i18n/tr";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { loadVendorEarnings, periodStart, type EarningsKind, type Period, type VendorRow } from "./vendorEarnings";
import { ExternalLink, Wallet } from "lucide-react";
import VendorBankAccounts from "./VendorBankAccounts";

const PERIODS: { key: Period; label: string }[] = [
  { key: "week", label: tr("7 days", "7 دن") },
  { key: "fortnight", label: tr("15 days", "15 دن") },
  { key: "month", label: tr("30 Days", "30 دن") },
];

const KIND_LABEL: Record<string, () => string> = {
  food: () => tr("Restaurant", "ریسٹورنٹ"),
  grocery: () => tr("Grocery", "گروسری"),
  wholesale: () => tr("Bazar", "بازار"),
  service: () => tr("Services", "سروسز"),
};
const kindLabel = (kind: string) => KIND_LABEL[kind]?.() ?? kind;

/** `kind` limits sales and commission to this business; payments stay account-wide because EasyLife pays one account. */
const EarningsPanel = ({ kind }: { kind?: EarningsKind }) => {
  const { user } = useAuth();
  const [period, setPeriod] = useState<Period>("week");
  const [row, setRow] = useState<VendorRow | null>(null);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasBank, setHasBank] = useState<boolean | null>(null);

  const viewReceipt = async (path: string) => {
    const { data, error } = await supabase.storage.from("payout-receipts").createSignedUrl(path, 60);
    if (error || !data?.signedUrl) return;
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      const rows = await loadVendorEarnings(periodStart(period), user.id);
      setRow(rows[0] || null);
      const { data } = await supabase.from("payouts").select("*").eq("vendor_id", user.id).order("created_at", { ascending: false }).limit(20);
      setPayouts(data || []);
      const { count } = await supabase.from("vendor_bank_accounts").select("id", { count: "exact", head: true }).eq("user_id", user.id);
      setHasBank((count || 0) > 0);
      setLoading(false);
    })();
  }, [user?.id, period]);

  return (
    <div className="space-y-2.5">
      {hasBank === false && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs font-bold text-destructive">
          {tr("Add your bank, JazzCash or Easypaisa account below so EasyLife can send your payment.", "اپنی رقم وصول کرنے کے لیے نیچے بینک، جاز کیش یا ایزی پیسہ اکاؤنٹ شامل کریں۔")}
        </div>
      )}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Wallet className="h-4 w-4" /> {tr("My Earnings", "میری کمائی")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            {PERIODS.map((p) => (
              <button key={p.key} onClick={() => setPeriod(p.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border ${period === p.key ? "bg-primary text-primary-foreground border-primary" : "border-border"}`}>
                {p.label}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">{tr("Loading…", "لوڈ ہو رہا ہے…")}</p>
          ) : !row || row.orders === 0 ? (
            <p className="text-sm text-muted-foreground">{tr("No completed orders in this period", "اس عرصے میں کوئی مکمل آرڈر نہیں")}</p>
          ) : (() => {
            const mine = kind ? row.byKind.find((k) => k.kind === kind) : null;
            const others = kind ? row.byKind.filter((k) => k.kind !== kind) : [];
            const shown = kind ? mine ?? { kind, orders: 0, gross: 0, commission: 0, net: 0, rateLabel: "" } : { kind: "", orders: row.orders, gross: row.gross, commission: row.commission, net: row.net, rateLabel: row.rateLabel };
            return (
              <div className="grid grid-cols-2 gap-2 text-center text-xs" data-testid="earnings-summary">
                {kind && <p className="col-span-2 text-start font-bold" data-testid="earnings-scope">{kindLabel(kind)} — {tr("all your businesses of this type", "اس قسم کے آپ کے تمام کاروبار")}</p>}
                <div className="bg-secondary/50 rounded-xl py-2"><p className="text-muted-foreground">{tr("Completed Orders", "مکمل آرڈرز")}</p><p className="text-sm font-extrabold" data-testid="earnings-orders">{shown.orders}</p></div>
                <div className="bg-secondary/50 rounded-xl py-2"><p className="text-muted-foreground">{tr("Total Sales", "کل سیل")}</p><p className="text-sm font-extrabold" data-testid="earnings-gross">Rs {shown.gross}</p></div>
                <div className="bg-secondary/50 rounded-xl py-2"><p className="text-muted-foreground" data-testid="earnings-rate">{tr("Platform Commission", "پلیٹ فارم کمیشن")}{shown.rateLabel ? ` (${shown.rateLabel})` : ""}</p><p className="text-sm font-extrabold text-destructive" data-testid="earnings-commission">− Rs {shown.commission}</p></div>
                <div className="bg-secondary/50 rounded-xl py-2"><p className="text-muted-foreground">{tr("Your share", "آپ کا حصہ")}</p><p className="text-sm font-extrabold" data-testid="earnings-net">Rs {shown.net}</p></div>
                {others.length > 0 && (
                  <div className="col-span-2 rounded-xl border p-2 text-start" data-testid="earnings-others">
                    <p className="mb-1 font-bold">{tr("Your other businesses on this account", "اسی اکاؤنٹ پر آپ کے دوسرے کاروبار")}</p>
                    {others.map((k) => (
                      <p key={k.kind} className="flex justify-between gap-2 text-muted-foreground">
                        <span>{kindLabel(k.kind)} • {k.orders} {tr("orders", "آرڈر")} • <bdi dir="ltr">Rs {k.gross}</bdi></span>
                        <span>{tr("Commission", "کمیشن")} <bdi dir="ltr">{k.rateLabel}</bdi> <bdi dir="ltr">− Rs {k.commission}</bdi></span>
                      </p>
                    ))}
                  </div>
                )}
                <div className="col-span-2 bg-secondary/50 rounded-xl py-2"><p className="text-muted-foreground">{tr("Payment Received", "وصول شدہ ادائیگی")}{others.length > 0 ? ` — ${tr("all businesses", "تمام کاروبار")}` : ""}</p><p className="text-sm font-extrabold text-success">Rs {row.paid}</p></div>
                <div className="col-span-2 bg-primary/10 rounded-xl py-2">
                  <p className="text-muted-foreground">{tr("EasyLife owes you", "EasyLife کے ذمے آپ کی رقم")}{others.length > 0 ? ` — ${tr("all businesses", "تمام کاروبار")}` : ""}</p>
                  <p className="text-base font-extrabold text-primary" data-testid="earnings-pending">Rs {row.pending}</p>
                  {row.pending === 0 && row.paid > 0 && (
                    <p className="text-[11px] text-success">{tr("✅ All payments completed", "✅ تمام ادائیگی ہو چکی ہے")}</p>
                  )}
                </div>
              </div>
            );
          })()}
        </CardContent>
      </Card>

      <VendorBankAccounts />

      <Card>
        <CardHeader><CardTitle className="text-sm">{tr("Received Payments", "وصول شدہ ادائیگیاں")}</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {payouts.length === 0 && <p className="text-sm text-muted-foreground">{tr("No payments received yet", "ابھی کوئی ادائیگی وصول نہیں ہوئی")}</p>}
          {payouts.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 text-xs border-b pb-1.5">
              <span className="text-muted-foreground">
                {p.period_start} → {p.period_end} • {p.payout_method}
                {p.reference_no ? ` • ${p.reference_no}` : ""}
              </span>
              <span className="flex shrink-0 items-center gap-2 font-bold">
                Rs {p.amount}
                {p.receipt_path && (
                  <Button type="button" size="icon" variant="outline" className="h-7 w-7" title={tr("View Bank Receipt", "بینک رسید دیکھیں")} onClick={() => viewReceipt(p.receipt_path)}>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                )}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};

export default EarningsPanel;
