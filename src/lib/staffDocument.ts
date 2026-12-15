import { supabase } from "@/integrations/supabase/client";

/** Fetches a private document through the staff check and returns a local object URL (no shareable link leaves the server).
 *  Uses a direct request because functions.invoke decodes image responses as text, which loses the file. */
export async function openStaffDocument(opts: { body: { bucket?: string; path: string } }): Promise<{ data: { signedUrl: string } | null; error: Error | null }> {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const token = auth.session?.access_token;
    if (!token) return { data: null, error: new Error("Sign in first") };
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/staff-private-document`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify(opts.body),
    });
    if (!res.ok) {
      const message = await res.json().then((b) => String(b?.error || "")).catch(() => "");
      return { data: null, error: new Error(message || "ثبوت نہیں ملا") };
    }
    const blob = await res.blob();
    if (!blob.size) return { data: null, error: new Error("ثبوت نہیں ملا") };
    return { data: { signedUrl: URL.createObjectURL(blob) }, error: null };
  } catch {
    return { data: null, error: new Error("ثبوت نہیں کھل سکا") };
  }
}
