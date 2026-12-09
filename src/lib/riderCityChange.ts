import { tr } from "@/lib/i18n/tr";
// Server error codes from request/decide_rider_city_change mapped to bilingual messages.
export function riderCityErrorMessage(raw: string): string {
  const m: Record<string, [string, string]> = {
    CASH_DUE: ["Deposit your cash in hand first (balance must be Rs 0).", "پہلے اپنے پاس موجود نقد رقم جمع کروائیں (بقایا Rs 0 ہونا ضروری ہے)۔"],
    ACTIVE_ORDER: ["Finish your active deliveries first.", "پہلے جاری ڈیلیوریاں مکمل کریں۔"],
    PENDING_EXISTS: ["You already have a pending request.", "آپ کی ایک درخواست پہلے سے زیرِ غور ہے۔"],
    SAME_CITY: ["You are already in this city.", "آپ پہلے ہی اسی شہر میں ہیں۔"],
    INVALID_CITY: ["Choose a valid city.", "درست شہر منتخب کریں۔"],
    NOT_PENDING: ["This request was already decided.", "اس درخواست کا فیصلہ ہو چکا ہے۔"],
    FORBIDDEN: ["You are not allowed to do this.", "آپ کو اس کی اجازت نہیں۔"],
  };
  const key = Object.keys(m).find(k => raw.includes(k));
  return key ? tr(m[key][0], m[key][1]) : raw;
}
