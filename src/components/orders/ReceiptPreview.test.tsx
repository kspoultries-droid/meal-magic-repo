import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ReceiptPreview from "./ReceiptPreview";
import { printOrderReceipt } from "@/lib/receiptPrint";
import { setTrLang } from "@/lib/i18n/tr";
const mocks = vi.hoisted(() => ({ native: false, platform: "web", open: vi.fn(), error: vi.fn(), success: vi.fn(), png: vi.fn(), escpos: vi.fn(), send: vi.fn(), bt: false, usb: false }));
vi.mock("@/hooks/useCompanySettings", () => ({ useCompanySettings: () => ({ data: { helpline_phone: "" } }) }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => mocks.native, getPlatform: () => mocks.platform } }));
vi.mock("@capacitor/app-launcher", () => ({ AppLauncher: { openUrl: mocks.open } }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.success } }));
vi.mock("@/lib/thermalPrinter", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/thermalPrinter")>(), bluetoothSupported: () => mocks.bt, usbSupported: () => mocks.usb, sendToPrinter: mocks.send }));
vi.mock("@/lib/receiptImage", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/receiptImage")>(), receiptPng: mocks.png, receiptEscPos: mocks.escpos }));
vi.mock("@/lib/receiptQr", () => ({ receiptQrImage: vi.fn().mockResolvedValue(undefined), receiptQrSvg: () => "<svg></svg>" }));
const order = { id: "abcdef12", total_amount: 350, order_items: [{ name: "Biryani", quantity: 1, price: 350 }] };
beforeEach(() => {
  setTrLang("en"); localStorage.clear(); mocks.native = false; mocks.platform = "web";
  mocks.bt = false; mocks.usb = false; mocks.success.mockReset(); mocks.escpos.mockReset(); mocks.escpos.mockReturnValue(new Uint8Array([27, 64])); mocks.send.mockReset();
  mocks.open.mockReset(); mocks.error.mockReset(); mocks.png.mockReset(); mocks.png.mockReturnValue("data:image/png;base64,YWJj");
});
afterEach(() => { vi.restoreAllMocks(); });
const openReceipt = (kind: "bill" | "kitchen") => { render(<ReceiptPreview />); act(() => { printOrderReceipt(order, kind); }); };
describe("Restaurant thermal receipt controls", () => {
  it.each(["bill", "kitchen"] as const)("falls back to RawBT for %s only inside the app, where direct printing is unavailable", async kind => {
    mocks.native = true; mocks.platform = "android"; mocks.open.mockResolvedValue({ completed: true });
    openReceipt(kind);
    await waitFor(() => expect(screen.getByRole("button", { name: "Print with RawBT" })).toBeEnabled());
    expect(screen.queryByRole("button", { name: "System print" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Receipt preview" })).toHaveAttribute("src", "data:image/png;base64,YWJj");
    fireEvent.click(screen.getByRole("button", { name: "Print with RawBT" }));
    await waitFor(() => expect(mocks.open).toHaveBeenCalledWith({ url: "rawbt:data:image/png;base64,YWJj" }));
    expect(screen.getByRole("combobox", { name: "Receipt paper size" })).toHaveTextContent("80mm");
    expect(mocks.png).toHaveBeenCalledWith(expect.any(Array), 576, undefined);
  });
  it("reports unsuccessful native handoff rather than claiming a printed receipt", async () => {
    mocks.native = true; mocks.platform = "android"; mocks.open.mockResolvedValue({ completed: false });
    openReceipt("bill");
    const button = screen.getByRole("button", { name: "Print with RawBT" });
    await waitFor(() => expect(button).toBeEnabled()); fireEvent.click(button);
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining("could not open")));
    expect(screen.getByRole("dialog")).toBeInTheDocument(); expect(button).toBeEnabled();
  });
  it("retains 80mm raster preference and labels desktop system printing separately", async () => {
    localStorage.setItem("receipt_width_dots", "576"); openReceipt("bill");
    expect(screen.getByRole("combobox", { name: "Receipt paper size" })).toHaveTextContent("80mm");
    expect(screen.getByRole("button", { name: "System print" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Print with RawBT" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bluetooth print" })).not.toBeInTheDocument();
    await waitFor(() => expect(mocks.png).toHaveBeenCalledWith(expect.any(Array), 576, undefined));
  });
  it.each([["Bluetooth print", "bluetooth", 80, 504], ["USB print", "usb", 58, 384]] as const)("%s sends the receipt straight to the printer with no helper app", async (name, link, paper, dots) => {
    mocks.bt = true; mocks.usb = true; mocks.platform = "android"; mocks.send.mockResolvedValue(undefined);
    if (paper === 58) localStorage.setItem("receipt_width_dots", "384");
    openReceipt("kitchen");
    expect(screen.queryByRole("button", { name: "Print with RawBT" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).not.toHaveTextContent("RawBT");
    fireEvent.click(screen.getByRole("button", { name }));
    await waitFor(() => expect(mocks.send).toHaveBeenCalledWith(link, new Uint8Array([27, 64])));
    expect(mocks.escpos).toHaveBeenCalledWith(expect.any(Array), dots, undefined);
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.open).not.toHaveBeenCalled();
  });
  it("stays silent when the owner closes the printer chooser and reports a printer that does not respond", async () => {
    mocks.bt = true; openReceipt("bill");
    const button = screen.getByRole("button", { name: "Bluetooth print" });
    mocks.send.mockRejectedValueOnce(Object.assign(new Error("User cancelled"), { name: "NotFoundError" }));
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    expect(mocks.error).not.toHaveBeenCalled(); expect(mocks.success).not.toHaveBeenCalled();
    mocks.send.mockRejectedValueOnce(new Error("GATT operation failed"));
    fireEvent.click(button);
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining("did not respond")));
    expect(mocks.success).not.toHaveBeenCalled(); expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it("preserves an explicitly saved 58mm preference", async () => {
    localStorage.setItem("receipt_width_dots", "384"); openReceipt("kitchen");
    expect(screen.getByRole("combobox", { name: "Receipt paper size" })).toHaveTextContent("58mm");
    await waitFor(() => expect(mocks.png).toHaveBeenCalledWith(expect.any(Array), 384, undefined));
  });
});