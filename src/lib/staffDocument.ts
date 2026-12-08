import { supabase } from "@/integrations/supabase/client";

/** Fetches a private document through the staff check and returns a local object URL (no shareable link leaves the server). */
export async function openStaffDocument(opts: { body: { bucket?: string; path: string } }): Promise<{ data: { signedUrl: string } | null; error: Error | null }> {
  const { data, error } = await supabase.functions.invoke("staff-private-document", opts);
  if (error) return { data: null, error };
  if (!(data instanceof Blob)) return { data: null, error: new Error("ثبوت نہیں ملا") };
  return { data: { signedUrl: URL.createObjectURL(data) }, error: null };
}
