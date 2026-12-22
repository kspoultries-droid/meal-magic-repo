/** Decides which "add the app" offer a visitor sees, so customers get the home-screen app and never an APK file. */
export type InstallPlatform = "ios" | "android" | "other";
export type InstallOffer = "none" | "install" | "ios" | "android";

const SHOPPING = /^\/(grocery|bazar|wholesale|restaurant|product|category|search|services)(\/|$)/;

export function installPlatform(ua: string, platform = "", touchPoints = 0): InstallPlatform {
  if (/iPhone|iPad|iPod/i.test(ua) || (platform === "MacIntel" && touchPoints > 1)) return "ios";
  return /Android/i.test(ua) ? "android" : "other";
}

export function installOffer(s: { native: boolean; installed: boolean; partner: boolean; dismissed: boolean; path: string; platform: InstallPlatform; canPrompt: boolean }): InstallOffer {
  if (s.native || s.installed || s.partner || s.dismissed) return "none";
  if (s.path !== "/" && !SHOPPING.test(s.path)) return "none";
  if (s.canPrompt) return "install";
  return s.platform === "other" ? "none" : s.platform;
}

/** A shared /install link opens the shop itself for a new visitor; partners and signed-in users keep the install page. */
export function installLinkOpensShop(s: { search: string; signedIn: boolean; partner: boolean }): boolean {
  return !s.signedIn && !s.partner && new URLSearchParams(s.search).get("for") !== "partner";
}
