import { describe, expect, it } from "vitest";
import { addressCity } from "./addressCity";

const cities = ["Khair pur", "Rahim yar khan ", "sadiq abad", "کراچی "];

describe("addressCity", () => {
  it("names the district of an Urdu map address", () => {
    expect(addressCity("Abu Dhabi Palace Road E-611, امان گڑھ, تحصیل رحیم یار خان, ضلع رحیم یار خان, پنجاب, 64200, پاکستان", cities)).toBe("رحیم یار خان");
  });
  it("matches a known city in a typed address whatever the spacing or case", () => {
    expect(addressCity("Near saving point shopping mall link abbassia road Rahim Yar Khan", cities)).toBe("Rahim yar khan");
    expect(addressCity("Model Town, Sadiqabad, Rahim Yar Khan District", cities)).toBe("sadiq abad");
    expect(addressCity("صدر، کراچی", cities)).toBe("کراچی");
  });
  it("falls back to the district or tehsil when no known city is named", () => {
    expect(addressCity("Thari Mirwah, Sukkur District, Sindh", cities)).toBe("Sukkur");
    expect(addressCity("Street 4, Liaquatpur Tehsil, Punjab", [])).toBe("Liaquatpur");
  });
  it("stays silent when the address names no city", () => {
    expect(addressCity("House 12, Street 4", cities)).toBeNull();
    expect(addressCity("", cities)).toBeNull();
  });
});
