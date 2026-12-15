import BusinessLocationDialog from "@/components/admin/BusinessLocationDialog";
import { parseBusinessRelocation, filterBusinessTickets } from "@/lib/businessRelocation";
import { tr } from "@/lib/i18n/tr";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { elapsedMinutes, SUPPORT_SLA_MINUTES } from "@/lib/staffTiming";

const SLA_MIN = SUPPORT_SLA_MINUTES;

const CATEGORY_LABELS: Record<string, string> = { missing: tr("Missing item", "چیز کم آئی"), wrong: tr("Wrong item", "غلط چیز"), not_as_described: tr("Not as pictured", "تصویر جیسی نہیں"), late: tr("Delayed", "دیر"), quality: tr("Quality", "معیار"), rider: tr("Rider", "رائیڈر"), payment: tr("Payment", "ادائیگی"), other: tr("Other", "دیگر") };

export default function TicketsQueue({ serviceOnly = false, locations = false }: { serviceOnly?: boolean; locations?: boolean }) {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [relocationRecords, setRelocationRecords] = useState<Record<string, unknown>>({});
  const [filter, setFilter] = useState<"open" | "resolved">("open");
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const locks = useRef(new Set<string>());
  const [saving, setSaving] = useState<string[]>([]);
  const [clock, setClock] = useState(Date.now());

  const result = useQuery({
    queryKey: ["support-tickets", user?.id, locations, serviceOnly, filter, page],
    enabled: !!user,
    queryFn: async () => {
    let query = supabase.from("support_tickets").select("id,category,order_id,order_kind,description,photo_url,service_booking_id,staff_reply,created_at", { count: "exact" }).eq("status", filter);
    query = filterBusinessTickets(query, locations);
    if (serviceOnly) query = query.eq("order_kind", "service");
    const { data, error, count: total } = await query.order("created_at", { ascending: filter === "open" }).order("id").range((page - 1) * 20,page * 20 - 1);
    if (error) throw error;
    return { tickets: data || [], count: total || 0 };
  }});
  const tickets = result.data?.tickets || [];
  const count = result.data?.count || 0;
  const load = () => queryClient.invalidateQueries({ queryKey: ["support-tickets", user?.id] });
  useEffect(() => {
    const ch = supabase.channel("tickets").on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, queryClient]);
  useEffect(() => {
    if (result.data && page > Math.max(1, Math.ceil(count / 20))) setPage(Math.max(1, Math.ceil(count / 20)));
  }, [count, page, result.data]);
  useEffect(() => { const t = setInterval(() => setClock(Date.now()),30000); return () => clearInterval(t); }, []);

  const resolve = async (t: any) => {
    if (locks.current.has(t.id)) return;
    const reply = (replies[t.id] || "").trim();
    if (!reply) { toast.error(tr("Write a reply", "جواب لکھیں")); return; }
    locks.current.add(t.id); setSaving([...locks.current]);
    try {
    const { error } = t.service_booking_id ? await supabase.rpc("resolve_service_issue", { _ticket_id:t.id,_reply:reply }) : await (supabase as any).from("support_tickets")
      .update({ status: "resolved", staff_reply: reply, resolved_by: user?.id, resolved_at: new Date().toISOString() }).eq("id", t.id).eq("status", "open").select("id").single();
    if (error) { toast.error(error.message); return; }
    toast.success(tr("Resolved", "حل شدہ")); await load();
    } catch (error) { toast.error((error as Error).message); }
    finally { locks.current.delete(t.id); setSaving([...locks.current]); }
  };

  return (
    <div className="space-y-2">
      {locations && <p className="text-sm text-muted-foreground">{tr("Business location requests — review the evidence before changing a saved pin. Closing a request does not change the location.", "کاروباری مقام کی درخواستیں — محفوظ پن بدلنے سے پہلے ثبوت جانچیں۔ درخواست بند کرنے سے مقام تبدیل نہیں ہوتا۔")}</p>}
      <div className="flex gap-2">
        <Button size="sm" variant={filter === "open" ? "default" : "outline"} onClick={() => { setPage(1); setFilter("open"); }}>{locations ? tr("Open requests", "کھلی درخواستیں") : tr("Open complaints", "کھلی شکایات")}</Button>
        <Button size="sm" variant={filter === "resolved" ? "default" : "outline"} onClick={() => { setPage(1); setFilter("resolved"); }}>{tr("Resolved", "حل شدہ")}</Button>
      </div>
      {result.isLoading && <p role="status">{tr("Loading…", "لوڈ ہو رہا ہے…")}</p>}
      {result.isError && <div role="alert" className="text-sm text-destructive">{tr("Could not refresh. Your reply drafts are retained.", "تازہ معلومات نہیں مل سکیں۔ آپ کے لکھے جواب محفوظ ہیں۔")} <Button variant="outline" size="sm" onClick={() => void result.refetch()}>{tr("Retry", "دوبارہ کوشش")}</Button></div>}
      {!result.isLoading && !result.isError && tickets.length === 0 && <p className="text-center text-sm text-muted-foreground py-6">{locations ? tr("No location requests", "مقام کی کوئی درخواست نہیں") : tr("No complaints", "کوئی شکایت نہیں")}</p>}
      {tickets.map((t) => {
        const relocation = parseBusinessRelocation(t.description || "");
        const age = elapsedMinutes(t.created_at, clock);
        const late = !locations && filter === "open" && age > SLA_MIN;
        return (
          <div key={t.id} className={`rounded-lg border p-3 text-xs space-y-1.5 ${late ? "border-destructive" : ""}`}>
            <div className="flex justify-between gap-2">
              <Badge variant={t.category === "not_as_described" ? "destructive" : "outline"}>{locations ? tr("Location request", "مقام کی درخواست") : CATEGORY_LABELS[t.category] || t.category}</Badge>
              <span className={late ? "text-destructive font-bold" : "text-muted-foreground"}>{age >= 1440 ? `${Math.floor(age / 1440)} ${tr("days ago", "دن پہلے")}` : `${age} ${tr("mins ago", "منٹ پہلے")}`}{late ? tr(" — Overdue", " — وقت سے زیادہ") : ""}</span>
            </div>
            {t.order_id && <p>{tr("Order #", "آرڈر #")}{String(t.order_id).slice(0, 6).toUpperCase()} ({t.order_kind})</p>}
            {t.description && <p>{t.description}</p>}
            {t.photo_url && <a href={t.photo_url} target="_blank" rel="noreferrer"><img src={t.photo_url} alt="" className="h-24 rounded object-cover" /></a>}
            {isAdmin && relocation && <div className="flex flex-wrap items-center gap-2">
              <a className="text-primary underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${relocation.lat},${relocation.lng}`}>{tr("Requested pin", "درخواست والا مقام")} · {relocation.accuracy}m</a>
              {relocationRecords[t.id] ? <BusinessLocationDialog business={relocationRecords[t.id]} kind={relocation.kind} proposedPin={relocation} onChanged={() => { toast.success(tr("Location updated; reply to close the request", "مقام تبدیل ہو گیا؛ جواب دے کر درخواست بند کریں")); }} /> : <Button size="sm" variant="outline" onClick={async () => {
                const { data, error } = await supabase.from(relocation.kind === "restaurant" ? "restaurants" : "grocery_stores").select("*").eq("id", relocation.id).single();
                if (error || !data) { toast.error(error?.message || tr("Business not found", "کاروبار نہیں ملا")); return; }
                setRelocationRecords(previous => ({ ...previous, [t.id]: data }));
              }}>{tr("Review location request", "مقام کی درخواست جانچیں")}</Button>}
            </div>}
            {filter === "open" ? (
              <div className="flex gap-2">
                <Input className="h-8 text-xs" placeholder={locations ? tr("Reply to partner", "پارٹنر کو جواب") : tr("Reply to customer", "گاہک کو جواب")} value={replies[t.id] || ""} onChange={(e) => setReplies({ ...replies, [t.id]: e.target.value })} />
                <Button size="sm" className="h-8" disabled={saving.includes(t.id)} onClick={() => resolve(t)}>{tr("Resolve", "حل کریں")}</Button>
              </div>
            ) : <p className="text-success">{tr("Reply:", "جواب:")} {t.staff_reply}</p>}
          </div>
        );
      })}
      <div className="flex justify-between items-center"><Button variant="outline" size="sm" disabled={page === 1 || result.isFetching} onClick={() => setPage(p => p - 1)}>{tr("Previous", "پچھلا")}</Button><span className="text-xs">{count} {locations ? tr("Requests — Page", "درخواستیں — صفحہ") : tr("Complaints — Page", "شکایات — صفحہ")} {page}</span><Button variant="outline" size="sm" disabled={page * 20 >= count || result.isFetching} onClick={() => setPage(p => p + 1)}>{tr("Next", "اگلا")}</Button></div>
    </div>
  );
}
