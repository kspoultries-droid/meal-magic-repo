import { describe, expect, it } from "vitest";
import { orderCashDue, shopWalletAllowed, walletRefunded, walletSplit } from "@/lib/walletPay";

describe("paying an order from the wallet", () => {
  it("takes a Rs 100 wallet off a Rs 1,900 bill and leaves Rs 1,800 cash", () => {
    expect(walletSplit(100, 1900)).toEqual({ wallet: 100, cash: 1800 });
    expect(orderCashDue({ total_amount: 1900, wallet_paid: 100 })).toBe(1800);
  });
  it("pays the whole bill when the wallet covers it", () => {
    expect(walletSplit(5000, 1900)).toEqual({ wallet: 1900, cash: 0 });
  });
  it("uses whole rupees only", () => {
    expect(walletSplit(100.75, 1900)).toEqual({ wallet: 100, cash: 1800 });
  });
  it("leaves the paisa of a Rs 100.50 bill in cash", () => {
    expect(walletSplit(500, 100.5)).toEqual({ wallet: 100, cash: 0.5 });
  });
  it("leaves the full bill in cash when the customer switches the wallet off", () => {
    expect(walletSplit(100, 1900, false)).toEqual({ wallet: 0, cash: 1900 });
  });
  it("identifies the returned wallet part on a cancelled food order without changing its historical bill", () => {
    const order = { status: "cancelled", total_amount: 2080, wallet_paid: 220 };
    expect(walletRefunded(order)).toBe(true);
    expect(orderCashDue(order)).toBe(1860);
  });
  it("never calls an active or delivered payment a wallet refund", () => {
    for (const status of ["pending", "preparing", "delivering", "delivered"]) {
      expect(walletRefunded({ status, wallet_paid: 220 })).toBe(false);
    }
    expect(walletRefunded({ status: "cancelled", wallet_paid: 0 })).toBe(false);
  });
  it("returns the wallet part of a shop order that went back to the store", () => {
    expect(walletRefunded({ status: "returned_to_store", final_amount: 2830, wallet_paid: 100 })).toBe(true);
  });
  it("takes Rs 100 off a Rs 2,830 grocery bill and keeps the cash at zero when picking lowers the bill below the wallet part", () => {
    expect(orderCashDue({ total_amount: 2830, wallet_paid: 100 })).toBe(2730);
    expect(orderCashDue({ total_amount: 1000, final_amount: 600, wallet_paid: 1000 })).toBe(0);
  });
  it("offers the wallet on rider-delivered shop orders but never on courier parcels", () => {
    expect(shopWalletAllowed(["local"])).toBe(true);
    expect(shopWalletAllowed(["local", "loader"])).toBe(true);
    expect(shopWalletAllowed(["courier"])).toBe(false);
    expect(shopWalletAllowed(["local", "intercity"])).toBe(false);
    expect(shopWalletAllowed([])).toBe(false);
  });
});
