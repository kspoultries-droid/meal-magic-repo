type WalletOrder = { total_amount?: number | string | null; final_amount?: number | string | null; wallet_paid?: number | string | null; status?: string | null };

/** Whole rupees of the wallet go towards the bill; the rest is paid in cash at the door. */
export function walletSplit(balance: number | string | null | undefined, total: number | string | null | undefined, use = true) {
  const bill = Math.max(0, Number(total) || 0);
  const wallet = use ? Math.min(Math.floor(Math.max(0, Number(balance) || 0)), bill) : 0;
  return { wallet, cash: Math.max(0, bill - wallet) };
}

export function orderWalletPaid(order?: WalletOrder | null) {
  return Math.max(0, Number(order?.wallet_paid) || 0);
}

export function orderCashDue(order?: WalletOrder | null) {
  return Math.max(0, (Number(order?.final_amount ?? order?.total_amount) || 0) - orderWalletPaid(order));
}

/** Food cancellation refunds wallet_paid in the server transaction; the historical bill stays unchanged. */
export function foodWalletRefunded(order?: WalletOrder | null) {
  return order?.status === "cancelled" && orderWalletPaid(order) > 0;
}
