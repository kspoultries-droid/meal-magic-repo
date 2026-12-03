import { Button } from "@/components/ui/button";
import { Heart, History, Percent, Star, Store, Truck, Zap, Flame } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type QuickChannel = { key: string; icon: LucideIcon; en: string; ur: string; active?: boolean; onClick: () => void };

export const CHANNEL_ICONS = { flash: Zap, discount: Percent, nationwide: Truck, top: Star, best: Flame, shops: Store, wishlist: Heart, recent: History };

const TONES = ["bg-gradient-to-br from-destructive to-warning text-destructive-foreground", "bg-gradient-to-br from-warning to-destructive text-warning-foreground", "bg-gradient-to-br from-primary to-success text-primary-foreground", "bg-gradient-to-br from-warning to-primary text-primary-foreground"];

const BazarQuickChannels = ({ channels, lang }: { channels: QuickChannel[]; lang: string }) => (
  <section className="w-full px-3 pt-3 sm:px-6" aria-label={lang === "ur" ? "فوری راستے" : "Quick channels"}>
    <div className="grid grid-cols-4 gap-x-2 gap-y-3 py-2 sm:grid-cols-8">
      {channels.map(({ key, icon: Icon, en, ur, active, onClick }, index) => (
        <Button variant="ghost" key={key} type="button" onClick={onClick} aria-pressed={active} className="flex h-auto min-h-20 min-w-0 flex-col items-center gap-1.5 whitespace-normal rounded-lg p-1 text-center">
          <span className={`grid size-12 place-items-center rounded-2xl shadow-soft ${active ? "ring-2 ring-foreground ring-offset-2 " : ""}${TONES[index % TONES.length]}`}><Icon className="size-5" /></span>
          <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-foreground">{lang === "ur" ? ur : en}</span>
        </Button>
      ))}
    </div>
  </section>
);
export default BazarQuickChannels;
