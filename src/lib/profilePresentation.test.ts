import { describe, expect, it } from "vitest";
import { displayEmail, emailChangeForAccount, isInternalPhoneEmail } from "./profilePresentation";
import { staffAccountEmail } from "./profilePresentation";

describe("phone account profile presentation", () => {
  it("recognizes only the internal phone-auth email domain", () => {
    expect(isInternalPhoneEmail("p03251400340@phone.easylife.app")).toBe(true);
    expect(isInternalPhoneEmail("P03251400340@PHONE.EASYLIFE.APP")).toBe(true);
    expect(isInternalPhoneEmail("customer@example.com")).toBe(false);
    expect(isInternalPhoneEmail("customer@phone.easylife.app.example.com")).toBe(false);
  });

  it("never exposes the synthetic phone-auth email as profile data", () => {
    expect(displayEmail("p03251400340@phone.easylife.app")).toBe("");
    expect(displayEmail("customer@example.com")).toBe("customer@example.com");
  });

  it("blocks email changes for phone-auth accounts so later OTP sign-in keeps working", () => {
    expect(emailChangeForAccount("p03251400340@phone.easylife.app", "new@example.com")).toBeNull();
  });

  it("keeps normal email-account changes and trims the requested address", () => {
    expect(emailChangeForAccount("old@example.com", "  new@example.com  ")).toBe("new@example.com");
    expect(emailChangeForAccount("same@example.com", "same@example.com")).toBeNull();
    expect(emailChangeForAccount("old@example.com", "")).toBeNull();
  });
});

describe("staffAccountEmail", () => {
  it("maps a Pakistani mobile to its phone account", () => {
    expect(staffAccountEmail("+92 325 1400340")).toBe("p03251400340@phone.easylife.app");
    expect(staffAccountEmail("03251400340")).toBe("p03251400340@phone.easylife.app");
  });
  it("keeps emails and rejects other text", () => {
    expect(staffAccountEmail(" a@b.com ")).toBe("a@b.com");
    expect(staffAccountEmail("12345")).toBeNull();
  });
});
