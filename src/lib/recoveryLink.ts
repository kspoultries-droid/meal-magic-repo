/** Read the password-reset link before the auth client consumes the URL, so the reset form never waits on it. */
export function parseRecoveryLink(hash: string, search: string) {
  const h = new URLSearchParams(hash.replace(/^#/, ""));
  const q = new URLSearchParams(search);
  return {
    accessToken: h.get("type") === "recovery" ? h.get("access_token") || "" : "",
    error: h.get("error_code") || h.get("error") || q.get("error_code") || q.get("error") || "",
  };
}

export const recoveryLink = (() => {
  try { return parseRecoveryLink(window.location.hash, window.location.search); } catch { return { accessToken: "", error: "" }; }
})();
