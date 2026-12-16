type WalletOrder = { total_amount?: number | string | null; final_amount?: number | string | null; wallet_paid?: number | string | null; status?: string | null };

/** Whole rupees of the wallet go towards the bill; the rest is paid in cash at the door. */
export function walletSplit(balance: number | string | null | undefined, total: number | string | null | undefined, use = true) {
  const bill = Math.max(0, Number(total) || 0);
  const wallet = use ? Math.min(Math.floor(Math.max(0, Number(balance) || 0)), Math.floor(bill)) : 0;
  return { wallet, cash: Math.max(0, bill - wallet) };
}

export function orderWalletPaid(order?: WalletOrder | null) {
  return Math.max(0, Number(order?.wallet_paid) || 0);
}

export function orderCashDue(order?: WalletOrder | null) {
  return Math.max(0, (Number(order?.final_amount ?? order?.total_amount) || 0) - orderWalletPaid(order));
}

/** A cancelled order, or a shop order returned to the store, gets wallet_paid back in the server transaction; the historical bill stays unchanged. */
export function walletRefunded(order?: WalletOrder | null) {
  return (order?.status === "cancelled" || order?.status === "returned_to_store") && orderWalletPaid(order) > 0;
}

/** Shop orders take the wallet only when an EasyLife rider delivers every parcel; a courier collects its own cash. */
export function shopWalletAllowed(modes: (string | null | undefined)[]) {
  return modes.length > 0 && modes.every((mode) => mode !== "courier" && mode !== "intercity");
}
