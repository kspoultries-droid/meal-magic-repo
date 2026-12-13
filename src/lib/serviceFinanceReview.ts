import { serviceInspection } from './serviceInspection';
type Booking = Parameters<typeof serviceInspection>[0];
type Payment = { amount: number | string; amount_refunded?: number | string; status: string; captured_at?: string | null };
type Commission = { commission: number | string };
const money = (value: unknown) => Math.max(0, Number(value) || 0);
/** Read-only recorded evidence; commission accrual is never collected revenue or payout permission. */
export function serviceFinanceReview(booking: Booking, payments: Payment[], commissions: Commission[]) {
  const inspection = serviceInspection(booking);
  const expectedPayment = inspection.outstanding;
  const recordedPayment = payments.reduce((sum, p) => sum + money(p.amount), 0);
  const captured = payments.reduce((sum, p) => sum + (p.captured_at && ['captured', 'partially_refunded', 'refunded'].includes(p.status) ? Math.max(0, money(p.amount) - money(p.amount_refunded)) : 0), 0);
  const heldInspection = inspection.collected ? Math.max(0, inspection.fee - inspection.refundAmount) : 0;
  return { expectedPayment, recordedPayment, captured, heldInspection,
    accruedCommission: commissions.reduce((sum, c) => sum + money(c.commission), 0),
    needsReview: !payments.length || Math.abs(recordedPayment - expectedPayment) > 0.009 || payments.some(p => ['captured', 'partially_refunded', 'refunded'].includes(p.status) && !p.captured_at),
  };
}
