import { describe, it, expect } from "vitest";
import { earningsByKind, rateLabel } from "./vendorEarnings";

// The owner's real 7-day ledger: Rs 18,720 of sales produced Rs 518 commission, not 10% of the total.
const ledger = [
  { order_kind: "food", gross: 1700, rate: 10, commission: 170, net_payable: 1530 },
  { order_kind: "food", gross: 1000, rate: 10, commission: 100, net_payable: 900 },
  { order_kind: "food", gross: 520, rate: 10, commission: 52, net_payable: 468 },
  { order_kind: "wholesale", gross: 4500, rate: 1, commission: 45, net_payable: 4455 },
  { order_kind: "wholesale", gross: 4500, rate: 1, commission: 45, net_payable: 4455 },
  { order_kind: "grocery", gross: 2750, rate: 1, commission: 28, net_payable: 2722 },
  { order_kind: "grocery", gross: 2750, rate: 1, commission: 28, net_payable: 2722 },
  { order_kind: "service", gross: 1000, rate: 5, commission: 50, net_payable: 950 },
];

describe("vendor earnings by business", () => {
  it("shows the restaurant's own sales and its 10% commission, apart from the owner's shops", () => {
    const food = earningsByKind(ledger).find((k) => k.kind === "food")!;
    expect(food).toMatchObject({ orders: 3, gross: 3220, commission: 322, net: 2898, rateLabel: "10%" });
  });
  it("keeps every business line's total so the account sum still matches the ledger", () => {
    const kinds = earningsByKind(ledger);
    expect(kinds.reduce((s, k) => s + k.commission, 0)).toBe(518);
    expect(kinds.reduce((s, k) => s + k.gross, 0)).toBe(18720);
    expect(kinds.find((k) => k.kind === "service")?.rateLabel).toBe("5%");
  });
  it("labels mixed rates as a range rather than the highest rate", () => {
    expect(rateLabel([10, 1, 5, 1])).toBe("1–10%");
    expect(rateLabel([2, 2])).toBe("2%");
    expect(rateLabel([])).toBe("0%");
  });
});
