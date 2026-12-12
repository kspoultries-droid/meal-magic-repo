type Booking = { status: string; work_stage?: string; provider_id?: string | null; advance_fee?: number; advance_paid?: boolean };

// Presentation only: never infer collection method or payment from a quote/status.
export function serviceBookingPresentation(booking: Booking) {
 const terminal = booking.status === "cancelled" || booking.status === "completed";
 const stage = terminal ? booking.status : booking.work_stage || booking.status;
 const current = stage === "completed" ? 4 : booking.status === "in_progress" || stage === "working" ? 3
  : ["en_route", "inspecting", "awaiting_quote", "quote_approved"].includes(stage) ? 2
  : booking.provider_id || booking.status === "confirmed" ? 1 : 0;
 const notes: Record<string, [string, string]> = {
  pending: booking.provider_id
   ? ["A provider has been assigned. Their acceptance is still pending.", "کاریگر تفویض ہو چکا ہے۔ اس کی قبولیت کا انتظار ہے۔"]
   : ["Your booking has been received. Provider assignment is pending; arrival is not yet confirmed.", "آپ کی بکنگ موصول ہو چکی ہے۔ کاریگر کی تفویض کا انتظار ہے؛ آمد ابھی تصدیق شدہ نہیں۔"],
  accepted: ["The provider has accepted your booking. Departure is not yet confirmed.", "کاریگر نے بکنگ قبول کر لی ہے۔ روانگی ابھی تصدیق شدہ نہیں۔"],
  confirmed: ["Your booking is confirmed. Check here for the next update.", "آپ کی بکنگ تصدیق شدہ ہے۔ اگلی اطلاع یہاں دیکھیں۔"],
  en_route: ["The provider is on the way.", "کاریگر راستے میں ہے۔"],
  inspecting: ["The provider is inspecting the job before work begins.", "کام شروع کرنے سے پہلے کاریگر معائنہ کر رہا ہے۔"],
  awaiting_quote: ["Review the proposed quotation below. Work awaits your decision.", "نیچے دی گئی کوٹیشن دیکھیں۔ کام آپ کے فیصلے کا منتظر ہے۔"],
  quote_approved: ["Your quotation is approved. Work has not yet been marked as started.", "آپ کی کوٹیشن منظور ہو گئی ہے۔ کام کا آغاز ابھی درج نہیں ہوا۔"],
  working: ["Work is in progress. Completion updates and any attached bill will appear here.", "کام جاری ہے۔ تکمیل کی اطلاع اور منسلک بل یہاں دکھائی دیں گے۔"],
  in_progress: ["Work is in progress. Completion updates will appear here.", "کام جاری ہے۔ تکمیل کی اطلاع یہاں دکھائی جائے گی۔"],
  completed: ["Work is marked complete. Review the details and share your feedback.", "کام کی تکمیل درج ہو گئی ہے۔ تفصیل دیکھیں اور اپنی رائے دیں۔"],
  cancelled: ["This booking is cancelled. Its history remains available below.", "یہ بکنگ منسوخ ہے۔ سابقہ تفصیل نیچے موجود ہے۔"],
 };
 return { current, cancelled: stage === "cancelled", note: notes[stage] || ["Check here for booking updates.", "بکنگ کی تازہ اطلاع یہاں دیکھیں۔"], showAdvance: Number(booking.advance_fee) > 0 || booking.advance_paid === true };
}