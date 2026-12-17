import { describe, it, expect } from "vitest";
import { parseWeightKg, calculateCartWeight, formatDeliveryMode, formatFeeBreakdown, type DeliveryQuote } from "@/lib/deliveryPricing";

const quote = (over: Partial<DeliveryQuote["breakdown"]> = {}): DeliveryQuote => ({
  mode: "loader",
  distance_km: 4,
  weight_kg: 50,
  vehicle_code: "rickshaw",
  vehicle_name: "رکشہ",
  vehicle_type_id: "id",
  fee: 500,
  needs_quote: false,
  breakdown: { base: 350, per_km: 35, distance_fee: 140, weight_fee: 10, rate_card: "loader", ...over },
});

describe("cart weight", () => {
  it("multiplies per-item weight by quantity", () => {
    expect(calculateCartWeight([{ quantity: 2, weight_kg: 50 }, { quantity: 3, weight_kg: 1 }])).toBe(103);
  });

  it("falls back to a half-kilo default when weight is missing", () => {
    expect(calculateCartWeight([{ quantity: 4 }])).toBe(2);
  });

  it("keeps zero at the minimum and uses the parcel fallback for invalid text", () => {
    expect(calculateCartWeight([{ quantity: 1, weight_kg: 0 }])).toBeCloseTo(0.1);
    expect(calculateCartWeight([{ quantity: 1, weight: "bhaari" }])).toBeCloseTo(0.5);
  });
});

describe("weight from product size", () => {
  it("counts rice 5kg bags by their real weight instead of the 0.5 kg default", () => {
    expect(calculateCartWeight([
      { quantity: 1, weight_kg: 0.5, name: "Peek Freans Cake Up", unit: "pack" },
      { quantity: 1, weight_kg: 0.5, name: "باسمتی چاول / Basmati Rice 5kg", unit: "5kg" },
      { quantity: 2, weight_kg: 0.5, name: "سیلا چاول / Sella Rice 5kg", unit: "5kg" },
    ])).toBeCloseTo(15.5);
  });
  it("reads grams", () => {
    expect(calculateCartWeight([{ quantity: 2, name: "Tea 250 gm" }])).toBeCloseTo(0.5);
  });
});

describe("delivery mode labels", () => {
  it("names each mode in Urdu", () => {
    expect(formatDeliveryMode("rider")).toBe("مقامی رائیڈر");
    expect(formatDeliveryMode("loader")).toBe("لوڈر / رکشہ");
    expect(formatDeliveryMode("intercity")).toBe("انٹرسٹی کیریج");
    expect(formatDeliveryMode("courier")).toBe("کورئیر");
    expect(formatDeliveryMode(null)).toBe("ڈلیوری");
  });
});

describe("fee breakdown", () => {
  it("lists every charged component", () => {
    expect(formatFeeBreakdown(quote())).toBe("بیس Rs 350 + فاصلہ Rs 140 + وزن Rs 10");
  });

  it("hides components that cost nothing", () => {
    expect(formatFeeBreakdown(quote({ distance_fee: 0, weight_fee: 0 }))).toBe("بیس Rs 350");
  });

  it("explains a fully free delivery", () => {
    expect(formatFeeBreakdown(quote({ base: 0, distance_fee: 0, weight_fee: 0 }))).toBe("کوئی اضافی فیس نہیں");
  });
});

describe("explicit heavy mass units", () => {
 it.each([["Sarya Grade 60 (1 Ton)",1000],["2 tonnes",2000],["3 ton",3000],["1 ٹن",1000],["30 maund",1200],["2 من",80],["50 kg bag",50],["250 gm",0.25]])("parses %s", (text, kg) => expect(parseWeightKg(String(text))).toBe(kg));
 it("does not invent a bag weight", () => { expect(parseWeightKg("1 bag")).toBeNull(); expect(parseWeightKg("1 بوری")).toBeNull(); });
 it("quick add and stored default resolve the same tonne", () => { expect(calculateCartWeight([{quantity:1,name:"Sarya Grade 60 (1 Ton)",unit:"ton"}])).toBe(1000); expect(calculateCartWeight([{quantity:1,name:"Sarya Grade 60 (1 Ton)",weight_kg:0.5}])).toBe(1000); });
 it("preserves an explicit merchant weight", () => expect(calculateCartWeight([{quantity:2,name:"Rice 50 kg",weight_kg:48}])).toBe(96));
});
