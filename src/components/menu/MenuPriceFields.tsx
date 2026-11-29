import { Input } from "@/components/ui/input";
import { tr } from "@/lib/i18n/tr";
import type { MenuPricingDraft, MenuPricingItem } from "@/lib/restaurantMenuWorkspace";

export default function MenuPriceFields({ item, draft, onChange, disabled }: { item: MenuPricingItem; draft: MenuPricingDraft; onChange: (draft: MenuPricingDraft) => void; disabled: boolean }) {
  return <div className="space-y-3">
    <label className="block text-sm">{tr("Price (Rs)", "قیمت (Rs)")}<Input aria-label={tr("Price (Rs)", "قیمت (Rs)")} type="number" min="0.01" step="any" value={draft.price} disabled={disabled} onChange={e => onChange({ ...draft, price: e.target.value })} /></label>
    {(item.variants || []).map((variant, i) => variant.id === "base" ? null : <label key={variant.id} className="block text-sm">{variant.label}<Input aria-label={`${variant.label} ${tr("price", "قیمت")}`} type="number" min="0.01" step="any" disabled={disabled} value={draft.variants[i]} onChange={e => onChange({ ...draft, variants: draft.variants.map((value, index) => index === i ? e.target.value : value) })} /></label>)}
    {(item.option_groups || []).map((group, i) => <fieldset key={group.id} className="space-y-2"><legend className="text-sm font-semibold">{group.name}</legend>{group.choices.map((choice, j) => <label key={choice.id} className="block text-sm">{choice.label}<Input aria-label={`${group.name} ${choice.label} ${tr("extra price", "اضافی قیمت")}`} type="number" step="any" value={draft.choices[i][j]} disabled={disabled} onChange={e => onChange({ ...draft, choices: draft.choices.map((values, index) => index === i ? values.map((value, choiceIndex) => choiceIndex === j ? e.target.value : value) : values) })} /></label>)}</fieldset>)}
  </div>;
}