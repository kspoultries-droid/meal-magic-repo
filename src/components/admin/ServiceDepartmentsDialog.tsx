import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { tr } from "@/lib/i18n/tr";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Assign service departments (categories) to one service supervisor. Writes only service_manager_categories (admin RLS). */
const ServiceDepartmentsDialog = ({ userId, name, onClose, onChanged }: { userId: string | null; name?: string; onClose: () => void; onChanged?: () => void }) => {
  const db = supabase as any;
  const [cats, setCats] = useState<any[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    if (!userId) return;
    const [{ data: c }, { data: m, error }] = await Promise.all([
      db.from("service_categories").select("id,name").order("sort_order"),
      db.from("service_manager_categories").select("id,category_id").eq("user_id", userId),
    ]);
    if (error) toast.error(error.message);
    setCats(c || []);
    setRows(m || []);
  };
  useEffect(() => { load(); }, [userId]);

  const toggle = async (categoryId: string) => {
    if (!userId || busy) return;
    setBusy(categoryId);
    const existing = rows.find((r) => r.category_id === categoryId);
    const { error } = existing
      ? await db.from("service_manager_categories").delete().eq("id", existing.id)
      : await db.from("service_manager_categories").insert({ user_id: userId, category_id: categoryId });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success(existing ? tr("Department removed", "شعبہ ہٹا دیا گیا") : tr("Department assigned", "شعبہ تفویض ہو گیا"));
    await load();
    onChanged?.();
  };

  return (
    <Dialog open={userId !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{tr("Service departments", "سروس شعبے")}</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">{name} — {tr("Bookings of selected departments only, in permitted cities.", "صرف منتخب شعبوں کی بکنگز، اجازت شدہ شہروں میں۔")}</p>
        <div className="space-y-1.5">
          {cats.map((c) => {
            const on = rows.some((r) => r.category_id === c.id);
            return (
              <Button key={c.id} variant={on ? "default" : "outline"} className="h-9 w-full justify-between text-sm" disabled={busy !== null} aria-pressed={on} onClick={() => toggle(c.id)}>
                <span>{c.name}</span>
                {on && <Check className="size-4" />}
              </Button>
            );
          })}
          {cats.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">{tr("No service category found", "کوئی سروس کیٹیگری نہیں ملی")}</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ServiceDepartmentsDialog;
