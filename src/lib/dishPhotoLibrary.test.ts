import { describe, it, expect } from "vitest";
import { DISH_PHOTOS, suggestDishPhotos, isLibraryDishPhoto } from "./dishPhotoLibrary";

describe("dish photo library", () => {
  it("puts matching photos first for an English dish name", () => {
    expect(suggestDishPhotos("Chicken Zinger Burger")[0].id).toBe("burger");
  });
  it("matches Urdu dish names", () => {
    expect(suggestDishPhotos("چکن کڑاہی").slice(0, 2).map((p) => p.id)).toEqual(["karahi", "karahi-2"]);
  });
  it("keeps the full library when nothing matches", () => {
    expect(suggestDishPhotos("xyz").length).toBe(DISH_PHOTOS.length);
  });
  it("recognises library photos only", () => {
    expect(isLibraryDishPhoto(DISH_PHOTOS[0].url)).toBe(true);
    expect(isLibraryDishPhoto("https://example.com/own.jpg")).toBe(false);
  });
});
