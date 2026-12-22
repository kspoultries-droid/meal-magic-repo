import { describe, expect, it } from "vitest";
import { installLinkOpensShop, installOffer, installPlatform } from "./installOffer";
import { shareLink } from "./referral";

const base = { native: false, installed: false, partner: false, dismissed: false, path: "/", platform: "android" as const, canPrompt: true };

describe("installOffer", () => {
  it("offers the one-tap home-screen app to a customer browsing the shop", () => {
    expect(installOffer(base)).toBe("install");
    expect(installOffer({ ...base, path: "/restaurant/abc" })).toBe("install");
  });
  it("shows the manual steps when the browser has no one-tap install", () => {
    expect(installOffer({ ...base, canPrompt: false })).toBe("android");
    expect(installOffer({ ...base, canPrompt: false, platform: "ios" })).toBe("ios");
    expect(installOffer({ ...base, canPrompt: false, platform: "other" })).toBe("none");
  });
  it("stays hidden inside the app, once installed, after closing it, for partners and off the shop pages", () => {
    for (const change of [{ native: true }, { installed: true }, { dismissed: true }, { partner: true }, { path: "/checkout" }, { path: "/auth" }, { path: "/rider-dashboard" }])
      expect(installOffer({ ...base, ...change })).toBe("none");
  });
});

describe("installLinkOpensShop", () => {
  it("sends a new visitor straight to the shop without a sign-in page", () => {
    expect(installLinkOpensShop({ search: "?ref=ABCD12", signedIn: false, partner: false })).toBe(true);
  });
  it("keeps the install page for partner links, partners and signed-in users", () => {
    expect(installLinkOpensShop({ search: "?for=partner", signedIn: false, partner: false })).toBe(false);
    expect(installLinkOpensShop({ search: "", signedIn: true, partner: false })).toBe(false);
    expect(installLinkOpensShop({ search: "", signedIn: true, partner: true })).toBe(false);
  });
});

describe("share link", () => {
  it("opens the shop home, carrying the friend's code", () => {
    expect(shareLink()).toBe("https://easylife.apnahub.online/");
    expect(shareLink("ABCD12")).toBe("https://easylife.apnahub.online/?ref=ABCD12");
  });
});

describe("installPlatform", () => {
  it("recognises phones", () => {
    expect(installPlatform("Mozilla/5.0 (Linux; Android 14)")).toBe("android");
    expect(installPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)")).toBe("ios");
    expect(installPlatform("Mozilla/5.0 (Windows NT 10.0)")).toBe("other");
  });
});
