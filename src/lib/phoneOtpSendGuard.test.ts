import { describe, expect, it } from "vitest";
import { MAX_REFUSED_LINKS, sendBlockReason } from "../../supabase/functions/phone-otp/sendGuard";

describe("phone OTP pre-send guard", () => {
  it("sends no code when the number is already verified on another account", () => {
    expect(sendBlockReason("link", "me", "someone-else")).toBe("phone_taken");
  });
  it("still sends when the number is free or already the caller's own", () => {
    expect(sendBlockReason("link", "me", null)).toBeNull();
    expect(sendBlockReason("link", "me", "me")).toBeNull();
  });
  it("requires a signed-in account to link a number", () => {
    expect(sendBlockReason("link", null, null)).toBe("not_signed_in");
  });
  it("leaves phone login and older clients to the existing rules", () => {
    expect(sendBlockReason("login", null, "someone-else")).toBeNull();
    expect(sendBlockReason(undefined, "me", "someone-else")).toBeNull();
  });
  it("stops an account that keeps trying numbers that belong to others", () => {
    expect(sendBlockReason("link", "me", null, MAX_REFUSED_LINKS)).toBe("too_many_codes");
  });
});
