export type InspectionRefundInput = {
  fee: number | string;
  workerFault: boolean;
  expense: number | string;
  note: string;
  evidencePath?: string | null;
};

/** Mirrors the server review rule; it never marks money refunded itself. */
export function inspectionRefundDecision(input: InspectionRefundInput) {
  const fee = Number(input.fee);
  const expense = Number(input.expense);
  if (!Number.isFinite(fee) || fee <= 0) return { valid: false, reason: "fee" as const };
  if (input.note.trim().length < 5) return { valid: false, reason: "note" as const };
  if (String(input.expense).trim() === "" || !Number.isFinite(expense) || expense < 0 || expense > fee || Math.abs(Math.round(expense * 100) - expense * 100) > 1e-8) return { valid: false, reason: "expense" as const };
  if (input.workerFault && expense !== 0) return { valid: false, reason: "worker-full-refund" as const };
  if (!input.workerFault && expense > 0 && !input.evidencePath) return { valid: false, reason: "evidence" as const };
  return { valid: true as const, refundAmount: Math.round((fee - expense) * 100) / 100, approvedExpense: expense };
}
