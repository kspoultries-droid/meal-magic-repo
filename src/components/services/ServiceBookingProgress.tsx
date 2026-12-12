import { CheckCircle, Clock } from "lucide-react";
import { serviceBookingPresentation } from "@/lib/serviceBookingPresentation";

export default function ServiceBookingProgress({ booking, lang }: { booking: any; lang: string }) {
 const view = serviceBookingPresentation(booking);
 const index = lang === "ur" ? 1 : 0;
 const steps = [["Booking received", "بکنگ موصول"], ["Provider assigned", "کاریگر تفویض"], ["Visit / inspection", "آمد / معائنہ"], ["Work in progress", "کام جاری"], ["Completed", "مکمل"]];
 return <section aria-label={lang === "ur" ? "بکنگ کی پیش رفت" : "Booking progress"} className="rounded-xl border bg-primary/5 p-4 space-y-4">
  <h3 className="font-bold">{lang === "ur" ? "بکنگ کی پیش رفت" : "Booking progress"}</h3>
  <p className="leading-relaxed">{view.note[index]}</p>
  {!view.cancelled && <ol className="space-y-3">{steps.map((step, n) => <li key={step[0]} aria-current={n === view.current ? "step" : undefined} className={`flex items-center gap-3 ${n <= view.current ? "text-primary" : "text-muted-foreground"}`}>
   {n < view.current || booking.status === "completed" ? <CheckCircle aria-hidden className="h-4 w-4 shrink-0"/> : <Clock aria-hidden className="h-4 w-4 shrink-0"/>}
   <span className={n === view.current ? "font-semibold" : ""}>{step[index]}</span>
  </li>)}</ol>}
 </section>;
}