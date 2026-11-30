import { describe, expect, it } from "vitest";
import { normalizePhone, smsPayload } from "../../supabase/functions/phone-otp/smsPayload";

describe("phone OTP SMS transport", () => {
  it("puts the brand on its own line before the verification text", () => {
    expect(smsPayload("03028679895", "001234").message).toBe(
      "EasyLife\nverification code: 001234. Do not share this code.",
    );
  });
  it.each(["03251400340", "3251400340", "923251400340", "+923251400340"])(
    "sends %s to the same local Pakistani recipient",
    (phone) => {
      expect(smsPayload(phone, "001234").recipients).toEqual(["03251400340"]);
      expect(normalizePhone(phone)).toBe("03251400340");
    },
  );
  it("retains all six OTP digits including leading zeros in transport", () => {
    const payload = smsPayload("03028679895", "001234");
    expect(payload.message.match(/\b\d{6}\b/g)).toEqual(["001234"]);
  });
  it.each(["0687654321", "0300123456", "", "+8801712345678"])(
    "rejects an invalid destination %s before sending",
    (phone) => expect(() => smsPayload(phone, "123456")).toThrow("invalid_sms_payload"),
  );
  it.each(["12345", "1234567", "12a456", ""])(
    "rejects malformed OTP %s",
    (code) => expect(() => smsPayload("03251400340", code)).toThrow("invalid_sms_payload"),
  );
});