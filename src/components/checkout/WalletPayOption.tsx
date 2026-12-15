import { Wallet } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useLanguage } from "@/contexts/LanguageContext";

type Props = { balance: number; wallet: number; cash: number; checked: boolean; onChange: (value: boolean) => void };

/** Lets the customer put their wallet balance towards the bill and shows what is left to pay in cash. */
export default function WalletPayOption({ balance, wallet, cash, checked, onChange }: Props) {
  const { lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);
  const rs = (value: number) => `Rs ${value.toLocaleString("en-US")}`;
  return (
    <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-3" data-testid="wallet-pay">
      <label htmlFor="use-wallet" className="flex cursor-pointer items-center gap-2.5">
        <Wallet className="h-5 w-5 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold text-foreground">{L("Use wallet balance", "والیٹ کی رقم استعمال کریں")}</span>
          <span className="block text-[11px] text-muted-foreground">{L("Available", "دستیاب")}: {rs(Math.floor(balance))}</span>
        </span>
        <Switch id="use-wallet" checked={checked} onCheckedChange={onChange} />
      </label>
      {checked && wallet > 0 && (
        <div className="mt-2.5 space-y-1 border-t border-primary/20 pt-2.5 text-sm">
          <div className="flex justify-between text-primary"><span>{L("From wallet", "والیٹ سے")}</span><span data-testid="wallet-part" className="font-bold">− {rs(wallet)}</span></div>
          <div className="flex justify-between"><span>{L("Cash on delivery", "ڈیلیوری پر نقد")}</span><span data-testid="cash-part" className="font-bold">{rs(cash)}</span></div>
        </div>
      )}
    </div>
  );
}
