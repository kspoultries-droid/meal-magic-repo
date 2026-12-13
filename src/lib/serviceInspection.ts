type InspectionBooking = {
  inspection_fee_amount?: number | string;
  inspection_collected_at?: string | null;
  inspection_refunded_at?: string | null;
  inspection_departed_at?: string | null;
  inspection_bill_credit?: number | string;
  total_amount?: number | string;
  status?: string;
};
/** Presentation of persisted server snapshots; never marks a payment as collected. */
export function serviceInspection(booking: InspectionBooking) {
  const fee = Number(booking.inspection_fee_amount || 0);
  const collected = !!booking.inspection_collected_at;
  const refunded = !!booking.inspection_refunded_at;
  const credit = collected && !refunded && booking.status !== "cancelled" ? Number(booking.inspection_bill_credit || 0) : 0;
  return { fee, collected, refunded, credit, outstanding: Math.max(0, Number(booking.total_amount || 0) - credit),
    departureAllowed: fee === 0 || (collected && !refunded),
    refundBeforeDeparture: collected && !refunded && !booking.inspection_departed_at,
    heldExcess: collected && !refunded ? Math.max(0, fee - credit) : 0 };
}