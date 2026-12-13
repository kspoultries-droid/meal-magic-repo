import { validInspectionFee } from "./serviceOperations";
export type ServicePricingDraft = { mode: string; scope: string; fee: string };
export function validServicePricing(draft: ServicePricingDraft, price: number): boolean {
  if (!["fixed", "quotation"].includes(draft.mode) || !validInspectionFee(draft.fee) || draft.scope.length > 2000) return false;
  return draft.mode !== "fixed" || (Number(draft.fee) === 0 && draft.scope.trim().length >= 10 && Number.isFinite(price) && price > 0);
}
export function servicePricing(service: { pricing_mode?: string; price?: number | string; inspection_fee?: number | string }) {
  const fixed = service.pricing_mode === "fixed";
  return { fixed, mode: fixed ? "fixed" as const : "quotation" as const, price: Number(service.price || 0), fee: Number(service.inspection_fee || 0) };
}
