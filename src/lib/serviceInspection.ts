type InspectionBooking = {
  inspection_fee_amount?: number | string;
  inspection_collected_at?: string | null;
  inspection_refunded_at?: string | null;
  inspection_departed_at?: string | null;
  inspection_bill_credit?: number | string;
  inspection_refund_amount?: number | string;
  inspection_expense_amount?: number | string;
  inspection_reviewed_at?: string | null;
  total_amount?: number | string;
  status?: string;
};
/** Presentation of persisted server snapshots; never marks a payment as collected. */
export function serviceInspection(booking: InspectionBooking) {
  const fee = Number(booking.inspection_fee_amount || 0);
  const collected = !!booking.inspection_collected_at;
  const refundAmount = Math.min(fee, Math.max(0, Number(booking.inspection_refund_amount ?? (booking.inspection_refunded_at ? fee : 0)) || 0));
  const approvedExpense = Math.max(0, Number(booking.inspection_expense_amount || 0));
  const refunded = !!booking.inspection_refunded_at && refundAmount > 0;
  const reviewed = !!booking.inspection_reviewed_at;
  const fullyRefunded = refunded && refundAmount >= fee;
  const credit = collected && !refunded && booking.status !== "cancelled" ? Number(booking.inspection_bill_credit || 0) : 0;
  return { fee, collected, refunded, refundAmount, approvedExpense, reviewed, fullyRefunded, credit, outstanding: Math.max(0, Number(booking.total_amount || 0) - credit),
    departureAllowed: fee === 0 || (collected && !refunded),
    refundBeforeDeparture: collected && !refunded && !booking.inspection_departed_at,
    refundPending: collected && booking.status === "cancelled" && !!booking.inspection_departed_at && !reviewed && refundAmount === 0,
    heldAmount: collected ? Math.max(0, fee - refundAmount) : 0,
    heldExcess: collected ? Math.max(0, fee - credit - refundAmount) : 0 };
}