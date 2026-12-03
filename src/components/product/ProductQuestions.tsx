import { useEffect, useState } from "react";
import { MessageCircle, Send, Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";

interface Props {
  productId: string;
  storeId: string;
  storeOwnerId?: string;
}

type Question = {
  id: string;
  question: string;
  answer: string | null;
  created_at: string;
  answered_at: string | null;
};

const ProductQuestions = ({ productId, storeId, storeOwnerId }: Props) => {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [question, setQuestion] = useState("");
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [readError, setReadError] = useState(false);
  const [answerBusy, setAnswerBusy] = useState<string | null>(null);

  const loadQuestions = async () => {
    const { data, error } = await (supabase.from("product_questions" as any).select("id, question, answer, created_at, answered_at").eq("product_id", productId).order("created_at", { ascending: false }) as any);
    if (error) { setReadError(true); return; }
    setReadError(false);
    setQuestions((data || []) as Question[]);
  };

  useEffect(() => {
    void loadQuestions();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void loadQuestions(); }, 20000);
    return () => clearInterval(timer);
  }, [productId]);

  const askQuestion = async () => {
    if (sending) return;
    if (!user) { toast.error(L("Please log in to ask a question", "سوال پوچھنے کے لیے پہلے لاگ اِن کریں")); return; }
    if (!question.trim()) { toast.error(L("Write your question", "اپنا سوال لکھیں")); return; }
    setSending(true);
    const { error } = await (supabase.from("product_questions" as any).insert({ product_id: productId, store_id: storeId, asked_by: user.id, question: question.trim() }) as any);
    setSending(false);
    if (error) { toast.error(error.message); return; }
    setQuestion("");
    toast.success(L("Question sent to the seller", "سوال دکاندار کو بھیج دیا گیا"));
    loadQuestions();
  };

  const answerQuestion = async (item: Question) => {
    const answer = answerDrafts[item.id]?.trim();
    if (!user || !answer || answerBusy) return;
    setAnswerBusy(item.id);
    const { error } = await (supabase.from("product_questions" as any).update({ answer, answered_by: user.id, answered_at: new Date().toISOString() }).eq("id", item.id) as any);
    setAnswerBusy(null);
    if (error) { toast.error(error.message); return; }
    setAnswerDrafts((drafts) => ({ ...drafts, [item.id]: "" }));
    toast.success(L("Answer published", "جواب شائع ہو گیا"));
    loadQuestions();
  };

  const canAnswer = Boolean(user && storeOwnerId && user.id === storeOwnerId);

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-xl bg-accent text-primary"><MessageCircle className="size-4" /></span>
        <div><h2 className="text-sm font-extrabold text-foreground">{L("Customer questions", "صارفین کے سوالات")}</h2><p className="text-[11px] text-muted-foreground">{L("Ask the seller about this product", "پروڈکٹ کے بارے میں دکاندار سے پوچھیں")}</p></div>
      </div>
      <div className="mt-4 flex gap-2">
        <Input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={L("e.g. Is this available in other sizes?", "مثلاً کیا اس میں مختلف سائز دستیاب ہیں؟")} className="h-10 min-w-0" maxLength={500} />
        <Button type="button" size="icon" aria-label={L("Send question", "سوال بھیجیں")} onClick={askQuestion} disabled={sending}><Send className="size-4" /></Button>
      </div>
      {readError && <p role="alert" className="mt-3 text-xs text-destructive">{L("Questions could not load", "سوالات لوڈ نہیں ہو سکے")} <Button variant="ghost" size="sm" onClick={loadQuestions}>{L("Retry", "دوبارہ کوشش")}</Button></p>}
      <div className="mt-4 space-y-3">
        {questions.length === 0 ? <p className="rounded-xl bg-secondary/60 px-3 py-4 text-center text-xs text-muted-foreground">{L("No questions yet. Be the first to ask!", "ابھی کوئی سوال نہیں، پہلا سوال آپ پوچھیں۔")}</p> : questions.map((item) => (
          <article key={item.id} className="rounded-xl border border-border/70 bg-background p-3">
            <div className="flex items-start gap-2"><MessageCircle className="mt-0.5 size-4 shrink-0 text-primary" /><p className="text-sm font-semibold leading-6 text-foreground">{item.question}</p></div>
            {item.answer ? <div className="mt-2 flex items-start gap-2 border-s-2 border-primary/40 ps-3"><Store className="mt-0.5 size-4 shrink-0 text-primary" /><div><p className="text-[10px] font-bold text-primary">{L("Seller's answer", "دکاندار کا جواب")}</p><p className="text-sm leading-6 text-muted-foreground">{item.answer}</p></div></div> : canAnswer ? <div className="mt-3 flex gap-2"><Textarea value={answerDrafts[item.id] || ""} onChange={(event) => setAnswerDrafts((drafts) => ({ ...drafts, [item.id]: event.target.value }))} placeholder={L("Write an answer", "جواب لکھیں")} rows={2} className="min-h-0" /><Button type="button" size="sm" className="shrink-0 self-end" disabled={answerBusy !== null} onClick={() => answerQuestion(item)}>{L("Reply", "جواب دیں")}</Button></div> : <p className="mt-2 text-[11px] text-muted-foreground">{L("Waiting for the seller's answer", "دکاندار کے جواب کا انتظار ہے")}</p>}
          </article>
        ))}
      </div>
    </section>
  );
};

export default ProductQuestions;
