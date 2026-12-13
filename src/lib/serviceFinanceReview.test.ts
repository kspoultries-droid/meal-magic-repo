import { describe, expect, it } from 'vitest';
import { serviceFinanceReview } from './serviceFinanceReview';
describe('service finance evidence', () => {
 it('completed work and accrued commission are not collected cash', () => {
  const r=serviceFinanceReview({total_amount:1000,status:'completed'},[{amount:1000,status:'pending'}],[{commission:50}]);
  expect(r.captured).toBe(0); expect(r.accruedCommission).toBe(50);
 });
 it('keeps inspection held and subtracts bill credit once', () => {
  const r=serviceFinanceReview({total_amount:1500,inspection_fee_amount:300,inspection_bill_credit:300,inspection_collected_at:'2026-12-13'},[{amount:1200,status:'pending'}],[]);
  expect(r.expectedPayment).toBe(1200);expect(r.heldInspection).toBe(300);expect(r.needsReview).toBe(false);
 });
 it('does not report returned inspection fees as held',()=>{
  expect(serviceFinanceReview({inspection_fee_amount:300,inspection_collected_at:'2026-12-13',inspection_refunded_at:'2026-12-13'},[],[]).heldInspection).toBe(0);
 });
 it('keeps only the unrefunded reviewed expense held after a partial inspection refund',()=>{
  expect(serviceFinanceReview({inspection_fee_amount:300,inspection_collected_at:'2026-12-13',inspection_refunded_at:'2026-12-13',inspection_refund_amount:200,inspection_expense_amount:100,inspection_reviewed_at:'2026-12-13'},[],[]).heldInspection).toBe(100);
 });
 it('counts net capture after partial refund only with a capture timestamp',()=>{
  expect(serviceFinanceReview({},[{amount:1000,amount_refunded:250,status:'partially_refunded',captured_at:'2026-12-13'}],[]).captured).toBe(750);
 });
 it('flags capture without timestamp and never counts it as money collected',()=>{
  const r=serviceFinanceReview({total_amount:1000},[{amount:1000,status:'captured'}],[]);expect(r.captured).toBe(0);expect(r.needsReview).toBe(true);
 });
 it('flags missing and mismatching payment records',()=>{
  expect(serviceFinanceReview({total_amount:1000},[],[]).needsReview).toBe(true);
  expect(serviceFinanceReview({total_amount:1000},[{amount:800,status:'pending'}],[]).needsReview).toBe(true);
 });
});
