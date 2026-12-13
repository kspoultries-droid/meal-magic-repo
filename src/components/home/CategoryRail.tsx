import { tr } from "@/lib/i18n/tr";
import { foodCategories } from "@/lib/foodCategories";
import { Button } from "@/components/ui/button";

const TINTS = ["bg-accent", "bg-secondary", "bg-muted"];

interface Props { active: string; onSelect: (slug: string) => void }

/** Food categories filter the home list in place; tapping the active one clears it. */
const CategoryRail = ({ active, onSelect }: Props) => {

  return (
    <section className="pt-3 pb-1">
      <div className="container mx-auto flex items-baseline justify-between gap-2 px-4 pb-2">
        <h2 className="text-base font-extrabold text-foreground">{tr("What are you craving?", "آج کیا کھانا ہے؟")}</h2>
        {active !== "All" && <Button variant="link" size="sm" className="h-auto p-0 text-xs font-bold" onClick={() => onSelect("All")}>{tr("Show all", "سب دکھائیں")}</Button>}
      </div>

      <div className="container mx-auto flex gap-3 overflow-x-auto scrollbar-hide px-4 pb-2">
        {foodCategories.map((cat, i) => { const on = active === cat.slug; return (
          <Button variant="ghost"
            key={cat.slug}
            aria-pressed={on}
            onClick={() => onSelect(on ? "All" : cat.slug)}
            className="group flex h-auto w-[76px] shrink-0 flex-col items-center gap-1.5 whitespace-normal p-0 hover:bg-transparent"
          >
            <span className={`relative size-[72px] overflow-hidden rounded-full ${TINTS[i % TINTS.length]} p-1.5 shadow-soft ${on ? "ring-2 ring-primary" : "ring-1 ring-border/50"}`}>
              <img
                src={cat.image}
                alt={tr(cat.name, cat.ur)}
                width={360}
                height={360}
                loading="lazy"
                decoding="async"
                className="h-full w-full rounded-full object-contain"
              />
            </span>
            <span className={`w-full truncate text-center text-[11px] font-bold ${on ? "text-primary" : "text-foreground"}`}>{tr(cat.name, cat.ur)}</span>
          </Button>
        ); })}
      </div>
    </section>
  );
};

export default CategoryRail;
