import { serviceInspection } from "@/lib/serviceInspection";
import { tr } from "@/lib/i18n/tr";
export default function ServiceInspectionSummary({ booking }: { booking: any }) {
  const fee = serviceInspection(booking);
  if (fee.fee <= 0) return null;
  return <section className="rounded-lg border bg-card p-3 space-y-2" aria-label={tr("Inspection payment", "معائنہ فیس کی ادائیگی")}>
    <h3 className="font-bold">{tr("Inspection fee", "معائنہ فیس")}: Rs {fee.fee}</h3>
    {fee.refundPending ? <p>{tr("Cancellation is recorded. EasyLife finance will review the reason and evidence before any refund.","منسوخی درج ہو گئی ہے۔ واپسی سے پہلے ایزی لائف مالی جائزے میں وجہ اور ثبوت دیکھے گا۔")}</p> : fee.reviewed ? <>
      {fee.refundAmount > 0 && <p>{tr("Returned to your EasyLife wallet","آپ کے ایزی لائف والیٹ میں واپس")}: Rs {fee.refundAmount}</p>}
      {fee.approvedExpense > 0 && <p>{tr("Reviewed documented expense","جائزے میں منظور شدہ ثابت خرچ")}: Rs {fee.approvedExpense}</p>}
      {!fee.refunded && fee.approvedExpense === fee.fee && <p>{tr("Review completed; the documented expense equals the collected fee, so no refund remains.","جائزہ مکمل؛ ثابت شدہ خرچ وصول شدہ فیس کے برابر ہے، اس لیے واپسی باقی نہیں۔")}</p>}
      {fee.heldAmount > 0 && <p className="text-xs text-muted-foreground">{tr("The retained amount remains held; it is not automatic worker or platform income.","رکھی گئی رقم اب بھی امانت ہے؛ یہ خودکار کاریگر یا پلیٹ فارم کی آمدنی نہیں۔")}</p>}
    </> : fee.fullyRefunded ? <p>{tr("Fully returned to your EasyLife wallet", "پوری فیس آپ کے ایزی لائف والیٹ میں واپس ہو گئی")}</p> : fee.collected ? <p>{tr("Paid to EasyLife from your confirmed wallet balance", "تصدیق شدہ والیٹ بیلنس سے ایزی لائف کو ادا ہو گئی")}</p> : <p>{tr("Payment is not confirmed; departure is blocked", "ادائیگی تصدیق شدہ نہیں؛ روانگی کی اجازت نہیں")}</p>}
    {booking.status !== "cancelled" && fee.collected && !fee.refunded && <p>{tr("Bill credit", "بل میں شمار شدہ فیس")}: Rs {fee.credit} · {tr("Remaining bill", "باقی بل")}: Rs {fee.outstanding}</p>}
    {fee.refundBeforeDeparture && booking.status !== "cancelled" && <p className="text-xs text-muted-foreground">{tr("Cancel before departure for a full refund to the same wallet.", "روانگی سے پہلے منسوخی پر پوری فیس اسی والیٹ میں واپس ہوگی۔")}</p>}
    {booking.status !== "cancelled" && !!booking.inspection_departed_at && !fee.reviewed && <p className="text-xs text-muted-foreground">{tr("After departure: verified worker fault receives a full refund. For customer cancellation, documented expense is reviewed and the remainder is returned.","روانگی کے بعد: کاریگر کی ثابت غلطی پر پوری فیس واپس ہوگی۔ گاہک کی منسوخی پر ثابت خرچ کا جائزہ ہوگا اور باقی رقم واپس ہوگی۔")}</p>}
    {fee.heldExcess > 0 && booking.status !== "cancelled" && <p className="text-xs text-muted-foreground">{tr("Funds awaiting finance review", "مالی جائزے کے منتظر فنڈز")}: Rs {fee.heldExcess}</p>}
  </section>;
}
