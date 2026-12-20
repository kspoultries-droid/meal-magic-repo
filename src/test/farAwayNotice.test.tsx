import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import FarAwayNotice from "@/components/checkout/FarAwayNotice";

vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ lang: "en" }) }));

const ryk = { lat: 28.4212, lng: 70.2989 };
const phoneAt = (lat: number, lng: number) => {
  Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: () => Promise.resolve({ state: "granted" }) } });
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (ok: any) => ok({ coords: { latitude: lat, longitude: lng } }) } });
};

afterEach(() => vi.restoreAllMocks());

describe("far-address confirmation", () => {
  it("holds the order until the customer confirms an address in another city", async () => {
    phoneAt(27.7052, 68.8574);
    const pending = vi.fn();
    render(<FarAwayNotice pin={ryk} onChangeAddress={() => {}} onPendingChange={pending} />);
    await screen.findByTestId("far-away-notice");
    await waitFor(() => expect(pending).toHaveBeenLastCalledWith(true));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Yes, deliver here" })); });
    expect(pending).toHaveBeenLastCalledWith(false);
    expect(screen.queryByTestId("far-away-notice")).toBeNull();
  });
  it("never holds an order when the phone is near the address", async () => {
    phoneAt(28.43, 70.31);
    const pending = vi.fn();
    render(<FarAwayNotice pin={ryk} onChangeAddress={() => {}} onPendingChange={pending} />);
    await waitFor(() => expect(pending).toHaveBeenCalled());
    expect(pending).not.toHaveBeenCalledWith(true);
  });
});
