import { describe, expect, it } from "vitest";
import { FAR_AWAY_KM, farAwayKm } from "./farFromAddress";

const ryk = { lat: 28.4212, lng: 70.2989 };
const sukkur = { lat: 27.7052, lng: 68.8574 };

describe("far from delivery address", () => {
  it("warns when the phone is in another city", () => {
    const km = farAwayKm(sukkur, ryk);
    expect(km).toBeGreaterThan(140);
    expect(km).toBeLessThan(180);
  });
  it("stays quiet within 25 km of the address", () => {
    expect(FAR_AWAY_KM).toBe(25);
    expect(farAwayKm({ lat: 28.5, lng: 70.35 }, ryk)).toBeNull();
    expect(farAwayKm(ryk, ryk)).toBeNull();
  });
  it("stays quiet when either position is unknown or invalid", () => {
    expect(farAwayKm(null, ryk)).toBeNull();
    expect(farAwayKm(sukkur, { lat: null, lng: 70 })).toBeNull();
    expect(farAwayKm({ lat: 999, lng: 0 }, ryk)).toBeNull();
  });
});
