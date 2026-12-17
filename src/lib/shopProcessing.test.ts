import { describe, expect, it } from "vitest";
import { shopProcessingMessage } from "./shopProcessing";
const now = Date.parse("2026-12-17T22:00:00Z");
const processing = { open_now: false, next_open_at: "2026-12-18T04:00:00Z", opens_at: "09:00", closes_at: "21:00" };
describe("Bazar processing, not delivery promises", () => {
 it("uses the 9am shop's own Pakistan-time schedule without promising arrival", () => { const s = shopProcessingMessage({ mode: "rider", processing }, "en", now); expect(s).toContain("9:00 am"); expect(s).toContain("Delivery time is not confirmed"); });
 it("uses the 12pm shop's different schedule", () => expect(shopProcessingMessage({ mode: "loader", processing: { ...processing, next_open_at: "2026-12-18T07:00:00Z" } }, "en", now)).toContain("12:00 pm"));
 it.each(["courier", "intercity"] as const)("does not disturb %s customers with local processing hours", mode => expect(shopProcessingMessage({ mode, processing }, "en", now)).toBeNull());
 it("does not turn an old snapshot into a future opening", () => expect(shopProcessingMessage({ mode: "rider", processing }, "en", now + 86400000)).toContain("Await shop confirmation"));
 it("shows no closure when already open", () => expect(shopProcessingMessage({ mode: "rider", processing: { ...processing, open_now: true } }, "en", now)).toBeNull());
});
