import { hasRealSizeChoices } from "./menuQuickAdd";

export type CompanionCandidate = { id: string; name: string; image_url?: string | null; category?: string | null; price: number; variants?: unknown[]; option_groups?: unknown[] };

const SIDE_PATTERN = /drink|beverage|cola|juice|water|fries|side|dessert|raita|رائتہ|فرائز|ڈرنک|مشروب|میٹھا/i;

/** Same-restaurant "frequently bought together" picks: simple priced items only, sides/drinks first, other categories next, then same-category items so the sheet is never empty. */
export function pickCompanions<T extends CompanionCandidate>(menu: T[], selected: CompanionCandidate | null, limit = 6): T[] {
  if (!selected) return [];
  const simple = menu.filter(item => item.id !== selected.id && item.price > 0 && !hasRealSizeChoices(item) && !(item.option_groups?.length));
  const sides = simple.filter(item => SIDE_PATTERN.test(`${item.name} ${item.category || ""}`));
  const others = simple.filter(item => !sides.includes(item) && (item.category || "") !== (selected.category || ""));
  const rest = simple.filter(item => !sides.includes(item) && !others.includes(item));
  const byPhoto = (list: T[]) => [...list].sort((a, b) => Number(!!b.image_url) - Number(!!a.image_url));
  return [...byPhoto(sides), ...byPhoto(others), ...byPhoto(rest)].slice(0, limit);
}
