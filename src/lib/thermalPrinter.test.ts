import { describe, it, expect } from "vitest";
import { escPosRaster, printerDots, printerFailure } from "./thermalPrinter";

const image = (width: number, height: number, dark: [number, number][]) => {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x, y] of dark) data.set([0, 0, 0, 255], (y * width + x) * 4);
  return { data, width, height };
};

describe("direct thermal printing", () => {
  it("keeps both paper sizes inside the printable head width", () => {
    expect(printerDots(58)).toBe(384);
    expect(printerDots(80)).toBe(504);
    expect(printerDots(80) % 8).toBe(0);
  });
  it("encodes dark pixels as ESC/POS raster bits between init and cut", () => {
    const bytes = Array.from(escPosRaster(image(16, 2, [[0, 0], [15, 1]])));
    expect(bytes.slice(0, 5)).toEqual([0x1b, 0x40, 0x1b, 0x61, 0]);
    expect(bytes.slice(5, 13)).toEqual([0x1d, 0x76, 0x30, 0, 2, 0, 2, 0]);
    expect(bytes.slice(13, 17)).toEqual([0x80, 0x00, 0x00, 0x01]);
    expect(bytes.slice(-7)).toEqual([0x1b, 0x64, 4, 0x1d, 0x56, 0x42, 0]);
  });
  it("splits a long receipt into bands that together cover every row", () => {
    const bytes = Array.from(escPosRaster(image(8, 100, []), 48));
    const heights: number[] = [];
    for (let i = 5; i < bytes.length - 7;) { const rows = bytes[i + 6] + bytes[i + 7] * 256; heights.push(rows); i += 8 + rows; }
    expect(heights).toEqual([48, 48, 4]);
  });
  it("treats a closed device chooser as a cancellation, not a print failure", () => {
    expect(printerFailure(Object.assign(new Error("User cancelled the requestDevice() chooser."), { name: "NotFoundError" }))).toBe("cancelled");
    expect(printerFailure(Object.assign(new Error("No device selected."), { name: "NotFoundError" }))).toBe("cancelled");
    expect(printerFailure(Object.assign(new Error("Bluetooth adapter not available."), { name: "NotFoundError" }))).toBe("bluetooth_off");
    expect(printerFailure(new Error("NOT_A_PRINTER"))).toBe("not_printer");
    expect(printerFailure(new Error("Unable to claim interface."))).toBe("busy");
    expect(printerFailure(new Error("GATT operation failed"))).toBe("failed");
  });
});
