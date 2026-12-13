import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { inspectionRefundDecision } from "@/lib/serviceInspectionRefund";
import { tr } from "@/lib/i18n/tr";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

const PAGE_SIZE = 25;

function RefundCase({ booking, cancellationReason, onReviewed }: { booking: any; cancellationReason?: string; onReviewed: () => Promise<void> }) {
  const { user } = useAuth();
  const [fault, setFault] = useState<"worker" | "customer">("worker");
  const [expense, setExpense] = useState("0");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [evidencePath, setEvidencePath] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const decision = inspectionRefundDecision({ fee: booking.inspection_fee_amount, workerFault: fault === "worker", expense, note, evidencePath: evidencePath || (file ? "selected-file" : null) });

  const submit = async () => {
    if (busyRef.current || !decision.valid || !user) return;
    busyRef.current = true;
    setBusy(true);
    try {
      let path = evidencePath;
      if (!path && file) {
        if (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type)) throw new Error(tr("JPG, PNG, WebP or PDF, up to 5 MB", "JPG، PNG، WebP یا PDF؛ زیادہ سے زیادہ 5 MB"));
        path = `${user.id}/${booking.id}/${crypto.randomUUID()}.${file.type === "application/pdf" ? "pdf" : file.type.split("/")[1]}`;
        const uploaded = await supabase.storage.from("service-evidence").upload(path, file);
        if (uploaded.error) throw uploaded.error;
        setEvidencePath(path);
      }
      const result = await supabase.rpc("review_service_inspection_refund", {
        _booking_id: booking.id,
        _worker_fault: fault === "worker",
        _verified_expense: Number(expense),
        _review_note: note,
        _evidence_path: path || null,
      });
      if (result.error) throw result.error;
      const refunded = result.data?.[0]?.refund_amount ?? 0;
      toast.success(tr(`Review saved; Rs ${refunded} returned to the customer wallet`, `جائزہ محفوظ؛ گاہک کے والیٹ میں Rs ${refunded} واپس کر دیے گئے`));
      await onReviewed();
    } catch (error: any) {
      toast.error(error?.message || tr("Review could not be saved; no new refund was approved", "جائزہ محفوظ نہیں ہوا؛ کوئی نئی واپسی منظور نہیں ہوئی"));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return <section aria-label={`#${booking.id.slice(0, 8)}`} className="rounded-lg border p-3 space-y-3">
    <div className="flex flex-wrap justify-between gap-2">
      <div><b><bdi>{booking.services?.name || booking.id.slice(0, 8)}</bdi></b><p className="text-xs text-muted-foreground">#{booking.id.slice(0, 8)} · {tr("Collected fee", "وصول شدہ فیس")}: Rs {booking.inspection_fee_amount}</p></div>
      <Link className="text-sm text-primary underline" to={`/order-tracking/${booking.id}?type=service`}>{tr("Booking details", "بکنگ کی تفصیل")}</Link>
    </div>
    {cancellationReason && <p className="text-sm"><span className="text-muted-foreground">{tr("Cancellation reason", "منسوخی کی وجہ")}:</span> {cancellationReason}</p>}
    <label className="block text-xs font-medium">{tr("Verified responsibility", "تصدیق شدہ ذمہ داری")}
      <select aria-label={tr("Verified responsibility", "تصدیق شدہ ذمہ داری")} className="mt-1 w-full rounded-md border bg-background p-2 text-sm" value={fault} onChange={event => { const value = event.target.value as "worker" | "customer"; setFault(value); if (value === "worker") setExpense("0"); }}>
        <option value="worker">{tr("Worker fault / work not provided — full refund", "کاریگر کی غلطی / کام نہیں ملا — مکمل واپسی")}</option>
        <option value="customer">{tr("Customer cancellation — review documented expense", "گاہک کی منسوخی — ثابت خرچ کا جائزہ")}</option>
      </select>
    </label>
    <label className="block text-xs font-medium">{tr("Approved documented expense", "منظور شدہ ثابت خرچ")}
      <Input aria-label={tr("Approved documented expense", "منظور شدہ ثابت خرچ")} type="number" min="0" max={booking.inspection_fee_amount} step="0.01" value={expense} disabled={fault === "worker" || busy} onChange={event => setExpense(event.target.value)} />
    </label>
    {fault === "customer" && Number(expense) > 0 && <label className="block text-xs font-medium">{tr("Private expense evidence", "خرچ کا نجی ثبوت")}
      <Input aria-label={tr("Private expense evidence", "خرچ کا نجی ثبوت")} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={event => { setFile(event.target.files?.[0] || null); setEvidencePath(""); }} />
    </label>}
    {evidencePath && <p className="text-xs text-primary">{tr("Evidence is attached; a retry will reuse it without another upload.", "ثبوت منسلک ہے؛ دوبارہ کوشش میں وہی ثبوت استعمال ہوگا۔")}</p>}
    <Textarea aria-label={tr("Review evidence note", "جائزے اور ثبوت کی تفصیل")} placeholder={tr("What was verified, and why this decision is fair", "کیا تصدیق کی گئی اور یہ فیصلہ کیوں مناسب ہے")} value={note} maxLength={2000} disabled={busy} onChange={event => setNote(event.target.value)} />
    {decision.valid && <p className="text-sm font-bold">{tr("Wallet refund", "والیٹ واپسی")}: Rs {decision.refundAmount} · {tr("Expense remains held", "خرچ امانت میں رہے گا")}: Rs {decision.approvedExpense}</p>}
    <p className="text-xs text-muted-foreground">{tr("A retained expense is not automatic worker or platform income; its allocation needs a separate financial decision.", "رکھا گیا خرچ خودکار کاریگر یا پلیٹ فارم کی آمدنی نہیں؛ اس کی تقسیم کے لیے الگ مالی فیصلہ درکار ہے۔")}</p>
    <Button disabled={busy || !decision.valid} onClick={() => void submit()}>{busy ? tr("Saving review...", "جائزہ محفوظ ہو رہا ہے...") : tr("Approve review and refund", "جائزہ اور واپسی منظور کریں")}</Button>
  </section>;
}

export default function ServiceInspectionRefundReview() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const page = Math.max(1, Math.floor(Number(params.get("inspectionRefundPage")) || 1));
  const query = useQuery({
    queryKey: ["service-inspection-refunds", page],
    queryFn: async () => {
      const result = await supabase.from("service_bookings").select("id,created_at,inspection_fee_amount,inspection_collected_at,inspection_departed_at,inspection_reviewed_at,services(name)", { count: "exact" })
        .eq("status", "cancelled").not("inspection_collected_at", "is", null).not("inspection_departed_at", "is", null).is("inspection_reviewed_at", null).gt("inspection_fee_amount", 0)
        .order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (result.error) throw result.error;
      const rows = result.data || [];
      if (!rows.length) return { rows: [], count: result.count || 0 };
      const events = await supabase.from("service_job_events").select("booking_id,action,note,created_at").in("booking_id", rows.map(row => row.id)).in("action", ["cancel", "reject"]).order("created_at", { ascending: false });
      if (events.error) throw events.error;
      return { count: result.count || 0, rows: rows.map(row => ({ ...row, cancellationReason: events.data?.find(event => event.booking_id === row.id)?.note || "" })) };
    },
  });
  const change = (next: number) => setParams(previous => { const updated = new URLSearchParams(previous); updated.set("inspectionRefundPage", String(next)); return updated; });
  const reviewed = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["service-inspection-refunds"] }),
      queryClient.invalidateQueries({ queryKey: ["service-finance-review"] }),
      queryClient.invalidateQueries({ queryKey: ["service-bookings"] }),
    ]);
  };

  return <Card><CardHeader><CardTitle>{tr("Post-departure inspection refunds", "روانگی کے بعد معائنہ فیس کی واپسی")}</CardTitle></CardHeader><CardContent className="space-y-3">
    <p className="text-sm text-muted-foreground">{tr("Worker fault receives a full refund after verification. Customer cancellation allows only documented reviewed expense; the remainder returns to the same wallet.", "کاریگر کی تصدیق شدہ غلطی پر پوری فیس واپس ہوگی۔ گاہک کی منسوخی پر صرف ثابت شدہ منظور خرچ رہے گا؛ باقی رقم اسی والیٹ میں واپس ہوگی۔")}</p>
    <Button variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching}>{tr("Refresh refund reviews", "واپسی کے جائزے تازہ کریں")}</Button>
    {query.isLoading && <p>{tr("Loading...", "لوڈ ہو رہا ہے...")}</p>}
    {query.error && <p role="alert">{tr("Refund cases could not refresh. Existing entries and drafts are unchanged.", "واپسی کے کیسز تازہ نہیں ہوئے۔ موجودہ اندراجات اور مسودات تبدیل نہیں ہوئے۔")}</p>}
    {query.data?.rows.map(booking => <RefundCase key={booking.id} booking={booking} cancellationReason={booking.cancellationReason} onReviewed={reviewed} />)}
    {query.data && !query.data.rows.length && <p>{tr("No post-departure inspection refund is awaiting review", "روانگی کے بعد کوئی معائنہ فیس واپسی جائزے کے منتظر نہیں")}</p>}
    <div className="flex items-center justify-between gap-2"><Button variant="outline" disabled={page === 1 || query.isFetching} onClick={() => change(page - 1)}>{tr("Previous", "پچھلا")}</Button><span className="text-xs">{page} / {Math.max(1, Math.ceil((query.data?.count || 0) / PAGE_SIZE))}</span><Button variant="outline" disabled={!query.data || page * PAGE_SIZE >= query.data.count || query.isFetching} onClick={() => change(page + 1)}>{tr("Next", "اگلا")}</Button></div>
  </CardContent></Card>;
}
