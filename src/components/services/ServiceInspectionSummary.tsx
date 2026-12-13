import { serviceInspection } from "@/lib/serviceInspection";
import { tr } from "@/lib/i18n/tr";
export default function ServiceInspectionSummary({ booking }: { booking: any }) {
  const fee = serviceInspection(booking);
  if (fee.fee <= 0) return null;
  return <section className="rounded-lg border bg-card p-3 space-y-2" aria-label={tr("Inspection payment", "معائنہ فیس کی ادائیگی")}>
    <h3 className="font-bold">{tr("Inspection fee", "معائنہ فیس")}: Rs {fee.fee}</h3>
    <p>{fee.refunded ? tr("Fully returned to your EasyLife wallet", "پوری فیس آپ کے ایزی لائف والیٹ میں واپس ہو گئی") : fee.collected ? tr("Paid to EasyLife from your confirmed wallet balance", "تصدیق شدہ والیٹ بیلنس سے ایزی لائف کو ادا ہو گئی") : tr("Payment is not confirmed; departure is blocked", "ادائیگی تصدیق شدہ نہیں؛ روانگی کی اجازت نہیں")}</p>
    {booking.status !== "cancelled" && fee.collected && !fee.refunded && <p>{tr("Bill credit", "بل میں شمار شدہ فیس")}: Rs {fee.credit} · {tr("Remaining bill", "باقی بل")}: Rs {fee.outstanding}</p>}
    {fee.refundBeforeDeparture && booking.status !== "cancelled" && <p className="text-xs text-muted-foreground">{tr("Cancel before departure for a full refund to the same wallet.", "روانگی سے پہلے منسوخی پر پوری فیس اسی والیٹ میں واپس ہوگی۔")}</p>}
    {fee.heldExcess > 0 && !fee.refunded && <p className="text-xs text-muted-foreground">{tr("Funds awaiting finance review", "مالی جائزے کے منتظر فنڈز")}: Rs {fee.heldExcess}</p>}
  </section>;
}