const KEY = "easylife.ref";
// Shared links open the shop itself (browse first, sign in only to buy); the code is captured at app start on any page.
export const SHARE_BASE = "https://easylife.apnahub.online/";

export function captureRefFromUrl() {
  try {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && /^[A-Za-z0-9]{4,12}$/.test(ref)) localStorage.setItem(KEY, ref.toUpperCase());
  } catch {}
}

export function getStoredRef(): string {
  try { return localStorage.getItem(KEY) || ""; } catch { return ""; }
}

export function shareLink(code?: string | null) {
  return code ? `${SHARE_BASE}?ref=${encodeURIComponent(code)}` : SHARE_BASE;
}

export function clearStoredRef() {
  try { localStorage.removeItem(KEY); } catch {}
}
