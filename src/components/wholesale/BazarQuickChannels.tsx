import { Heart, History, Percent, Star, Store, Truck, Zap, Flame } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type QuickChannel = { key: string; icon: LucideIcon; en: string; ur: string; active?: boolean; onClick: () => void };

export const CHANNEL_ICONS = { flash: Zap, discount: Percent, nationwide: Truck, top: Star, best: Flame, shops: Store, wishlist: Heart, recent: History };

// Daraz-style single scrolling strip: small icon tiles, one row, minimal height.
const BazarQuickChannels = ({ channels, lang }: { channels: QuickChannel[]; lang: string }) => (
  <section className="w-full pt-2" aria-label={lang === "ur" ? "فوری راستے" : "Quick channels"}>
    <div dir={lang === "ur" ? "rtl" : "ltr"} className="no-scrollbar flex gap-1 overflow-x-auto px-3 sm:px-6">
      {channels.map(({ key, icon: Icon, en, ur, active, onClick }) => (
        <button key={key} type="button" onClick={onClick} aria-pressed={active} className="flex w-16 shrink-0 flex-col items-center gap-1 rounded-md py-1 text-center">
          <span className={`grid size-10 place-items-center rounded-xl border ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-primary"}`}><Icon className="size-[18px]" /></span>
          <span className="line-clamp-2 text-[10px] font-medium leading-tight text-foreground">{lang === "ur" ? ur : en}</span>
        </button>
      ))}
    </div>
  </section>
);
export default BazarQuickChannels;
