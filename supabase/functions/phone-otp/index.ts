import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";
import { normalizePhone, smsPayload } from "./smsPayload.ts";
import { sendBlockReason } from "./sendGuard.ts";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const PEPPER = Deno.env.get("PHONE_OTP_PEPPER") ?? "";
const SMS_KEY = Deno.env.get("TEXTBEE_API_KEY") ?? "";
const SMS_DEVICE = Deno.env.get("TEXTBEE_DEVICE_ID") ?? "";
const smsReady = () => Boolean(SMS_KEY && SMS_DEVICE && PEPPER);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function hmac(text: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(PEPPER), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const now = () => new Date().toISOString();
const randomSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");

async function countRows(kind: string, prefix: string, afterIso = now()) {
  const { count } = await admin.from("webauthn_challenges").select("challenge", { count: "exact", head: true })
    .eq("kind", kind).like("challenge", `${prefix}%`).gt("expires_at", afterIso);
  return count ?? 0;
}

async function verifiedOwner(phone: string): Promise<string | null> {
  const { data } = await admin.from("webauthn_challenges").select("user_id")
    .eq("kind", "phone_verified").like("challenge", `pv:%:${phone}`).limit(1);
  return data?.[0]?.user_id ?? null;
}

async function releaseUnverifiedClash(phone: string, userId: string) {
  const { data: clash } = await admin.from("profiles").select("id").eq("phone", phone).neq("id", userId).limit(1);
  if (clash?.length) await admin.from("profiles").update({ phone: null, phone_verified: false }).eq("id", clash[0].id);
}

async function markVerified(userId: string, phone: string) {
  await releaseUnverifiedClash(phone, userId);
  await admin.from("webauthn_challenges").delete().eq("kind", "phone_verified").eq("user_id", userId);
  const { error: e1 } = await admin.from("webauthn_challenges").insert({ challenge: `pv:${userId}:${phone}`, kind: "phone_verified", user_id: userId, expires_at: "2999-01-01T00:00:00Z" });
  if (e1) throw e1;
  const { error } = await admin.from("profiles").update({ phone, phone_verified: true }).eq("id", userId);
  if (error) throw error;
}

async function userFromAuth(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data?.user ?? null;
}

const Send = z.object({ action: z.literal("send"), phone: z.string().min(10).max(16), purpose: z.enum(["login", "link"]).optional() });
const Verify = z.object({
  action: z.literal("verify"), phone: z.string().min(10).max(16), code: z.string().regex(/^\d{6}$/),
  purpose: z.enum(["login", "link"]), full_name: z.string().trim().max(80).optional(),
});
const Status = z.object({ action: z.literal("status") });
const Body = z.discriminatedUnion("action", [Send, Verify, Status]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let parsed;
  try { parsed = Body.safeParse(await req.json()); } catch { return json({ error: "invalid_json" }, 400); }
  if (!parsed.success) return json({ error: "invalid_input", fields: parsed.error.flatten().fieldErrors }, 400);
  const body = parsed.data;

  try {
    if (body.action === "status") {
      const user = await userFromAuth(req);
      let verified_phone: string | null = null;
      if (user) {
        const { data } = await admin.from("webauthn_challenges").select("challenge").eq("kind", "phone_verified").eq("user_id", user.id).limit(1);
        const phone = (data?.[0]?.challenge ?? "").split(":")[2];
        const { data: prof } = await admin.from("profiles").select("phone").eq("id", user.id).maybeSingle();
        if (phone && prof?.phone === phone) verified_phone = phone;
      }
      return json({ sms_ready: smsReady(), verified_phone });
    }

    const phone = normalizePhone(body.phone);
    if (!phone) return json({ error: "invalid_phone" }, 400);

    if (body.action === "send") {
      if (!smsReady()) return json({ error: "sms_not_configured" }, 503);
      // Refuse before the SMS is sent when this number is already verified on another account.
      if (body.purpose === "link") {
        const user = await userFromAuth(req);
        const refused = user ? await countRows("phone_otp_refused", `refused:${user.id}:`) : 0;
        const block = sendBlockReason("link", user?.id ?? null, await verifiedOwner(phone), refused);
        if (block === "phone_taken") {
          await admin.from("webauthn_challenges").insert({ challenge: `refused:${user!.id}:${crypto.randomUUID()}`, kind: "phone_otp_refused", user_id: user!.id, expires_at: inMinutes(60) });
        }
        if (block) return json({ error: block }, block === "not_signed_in" ? 401 : block === "phone_taken" ? 409 : 429);
      }
      if (await countRows("phone_otp_send", `send:${phone}:`, inMinutes(59)) >= 1) return json({ error: "wait_before_resend", retry_after: 60 }, 429);
      if (await countRows("phone_otp_send", `send:${phone}:`) >= 5) return json({ error: "too_many_codes" }, 429);

      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
      const digest = await hmac(`${phone}:${code}`);
      await admin.from("webauthn_challenges").delete().eq("kind", "phone_otp").like("challenge", `otp:${phone}:%`);
      await admin.from("webauthn_challenges").insert({ challenge: `otp:${phone}:${digest}`, kind: "phone_otp", expires_at: inMinutes(5) });
      await admin.from("webauthn_challenges").insert({ challenge: `send:${phone}:${crypto.randomUUID()}`, kind: "phone_otp_send", expires_at: inMinutes(60) });

      const res = await fetch(`https://api.textbee.dev/api/v1/gateway/devices/${SMS_DEVICE}/send-sms`, {
        method: "POST",
        headers: { "x-api-key": SMS_KEY, "Content-Type": "application/json" },
        body: JSON.stringify(smsPayload(phone, code)),
      });
      if (!res.ok) {
        console.error("sms gateway", res.status, (await res.text()).slice(0, 300));
        await admin.from("webauthn_challenges").delete().eq("challenge", `otp:${phone}:${digest}`);
        return json({ error: "sms_failed" }, 502);
      }
      return json({ sent: true, expires_in: 300 });
    }

    // verify
    if (await countRows("phone_otp_fail", `fail:${phone}:`) >= 5) return json({ error: "too_many_attempts" }, 429);
    const digest = await hmac(`${phone}:${body.code}`);
    const { data: hit } = await admin.from("webauthn_challenges").delete()
      .eq("challenge", `otp:${phone}:${digest}`).eq("kind", "phone_otp").gt("expires_at", now()).select("challenge");
    if (!hit?.length) {
      await admin.from("webauthn_challenges").insert({ challenge: `fail:${phone}:${crypto.randomUUID()}`, kind: "phone_otp_fail", expires_at: inMinutes(15) });
      return json({ error: "wrong_code" }, 400);
    }
    await admin.from("webauthn_challenges").delete().eq("kind", "phone_otp_fail").like("challenge", `fail:${phone}:%`);

    const owner = await verifiedOwner(phone);

    if (body.purpose === "link") {
      const user = await userFromAuth(req);
      if (!user) return json({ error: "not_signed_in" }, 401);
      if (owner && owner !== user.id) return json({ error: "phone_taken" }, 409);
      await markVerified(user.id, phone);
      return json({ verified_phone: phone });
    }

    // Phone login/signup: the verified code authorises a fresh one-time password for that phone's account.
    const secret = randomSecret();
    let userId = owner;
    let email: string | null = null;
    let created = false;
    if (userId) {
      const { data: existing } = await admin.auth.admin.getUserById(userId);
      email = existing?.user?.email ?? null;
      // Never replace the password of an email account that merely linked this phone.
      if (!email?.endsWith("@phone.easylife.app")) return json({ error: "email_account" }, 409);
      const { error } = await admin.auth.admin.updateUserById(userId, { password: secret });
      if (error) throw error;
    } else {
      email = `p${phone}@phone.easylife.app`;
      const { data, error } = await admin.auth.admin.createUser({
        email, password: secret, email_confirm: true, user_metadata: { full_name: body.full_name || "", phone },
      });
      if (error || !data.user) throw error ?? new Error("create failed");
      userId = data.user.id;
      created = true;
      await admin.from("profiles").upsert({ id: userId, full_name: body.full_name || null });
      await markVerified(userId, phone);
    }
    if (!email) return json({ error: "account_unavailable" }, 409);
    return json({ email, secret, created });
  } catch (e) {
    console.error("phone-otp", e);
    return json({ error: "server_error" }, 500);
  }
});
