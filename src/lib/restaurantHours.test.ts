import { expect, it } from "vitest";
import { restaurantHoursError } from "./restaurantHours";
it("accepts 11:00 through 01:00 the following day", () => expect(restaurantHoursError("11:00", "01:00")).toBe(false));
it("accepts stored PostgreSQL seconds", () => expect(restaurantHoursError("11:00:00", "01:00:00")).toBe(false));
it("rejects equal operating times", () => expect(restaurantHoursError("11:00", "11:00:00")).toBe(true));
it("rejects an invalid hour", () => expect(restaurantHoursError("25:00", "01:00")).toBe(true));
