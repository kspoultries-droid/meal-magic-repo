import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ReceiptPreview from "./ReceiptPreview";
import { printOrderReceipt } from "@/lib/receiptPrint";
import { setTrLang } from "@/lib/i18n/tr";
const mocks = vi.hoisted(() => ({ native: false, platform: "web", open: vi.fn(), error: vi.fn(), png: vi.fn() }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => mocks.native, getPlatform: () => mocks.platform } }));
vi.mock("@capacitor/app-launcher", () => ({ AppLauncher: { openUrl: mocks.open } }));
vi.mock("sonner", () => ({ toast: { error: mocks.error } }));
vi.mock("@/lib/receiptImage", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/receiptImage")>(), receiptPng: mocks.png }));
const order = { id: "abcdef12", total_amount: 350, order_items: [{ name: "Biryani", quantity: 1, price: 350 }] };
beforeEach(() => {
  setTrLang("en"); localStorage.clear(); mocks.native = false; mocks.platform = "web";
  mocks.open.mockReset(); mocks.error.mockReset(); mocks.png.mockReset(); mocks.png.mockReturnValue("data:image/png;base64,YWJj");
});
afterEach(() => { vi.restoreAllMocks(); });
const openReceipt = (kind: "bill" | "kitchen") => { render(<ReceiptPreview />); act(() => { printOrderReceipt(order, kind); }); };
describe("Restaurant thermal receipt controls", () => {
  it.each(["bill", "kitchen"] as const)("opens %s through native RawBT, without system printing", async kind => {
    mocks.native = true; mocks.platform = "android"; mocks.open.mockResolvedValue({ completed: true });
    openReceipt(kind);
    await waitFor(() => expect(screen.getByRole("button", { name: "USB / Bluetooth print" })).toBeEnabled());
    expect(screen.queryByRole("button", { name: "System print" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Receipt preview" })).toHaveAttribute("src", "data:image/png;base64,YWJj");
    fireEvent.click(screen.getByRole("button", { name: "USB / Bluetooth print" }));
    await waitFor(() => expect(mocks.open).toHaveBeenCalledWith({ url: "rawbt:data:image/png;base64,YWJj" }));
    expect(screen.getByRole("combobox", { name: "Receipt paper size" })).toHaveTextContent("80mm");
    expect(mocks.png).toHaveBeenCalledWith(expect.any(Array), 576);
  });
  it("reports unsuccessful native handoff rather than claiming a printed receipt", async () => {
    mocks.native = true; mocks.platform = "android"; mocks.open.mockResolvedValue({ completed: false });
    openReceipt("bill");
    const button = screen.getByRole("button", { name: "USB / Bluetooth print" });
    await waitFor(() => expect(button).toBeEnabled()); fireEvent.click(button);
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining("could not open")));
    expect(screen.getByRole("dialog")).toBeInTheDocument(); expect(button).toBeEnabled();
  });
  it("retains 80mm raster preference and labels desktop system printing separately", async () => {
    localStorage.setItem("receipt_width_dots", "576"); openReceipt("bill");
    expect(screen.getByRole("combobox", { name: "Receipt paper size" })).toHaveTextContent("80mm");
    expect(screen.getByRole("button", { name: "System print" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "USB / Bluetooth print" })).not.toBeInTheDocument();
    await waitFor(() => expect(mocks.png).toHaveBeenCalledWith(expect.any(Array), 576));
  });
  it("preserves an explicitly saved 58mm preference", async () => {
    localStorage.setItem("receipt_width_dots", "384"); openReceipt("kitchen");
    expect(screen.getByRole("combobox", { name: "Receipt paper size" })).toHaveTextContent("58mm");
    await waitFor(() => expect(mocks.png).toHaveBeenCalledWith(expect.any(Array), 384));
  });
});