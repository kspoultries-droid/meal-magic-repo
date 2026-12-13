/** Draft settings must never imply a collected fee. */
export function validInspectionFee(value: string): boolean {
  return /^(0|[1-9]\d*)(\.\d{1,2})?$/.test(value) && Number(value) <= 9999999999.99;
}
export function bookingInGroup(status: string, group: string): boolean {
  if (group === "history") return ["completed", "cancelled"].includes(status);
  if (group === "active") return ["confirmed", "in_progress"].includes(status);
  return status === "pending";
}
/** Preserve permissions when restoring access; the owner RPC authorizes it. */
export function restoreStaffPayload(userId: string, controls: any) {
  return { _user_id: userId, _nationwide: !!controls?.nationwide, _suspended: false, _reason: "Restored by owner from team card", _supervisor_id: controls?.supervisor_id || null, _region: controls?.region || null };
}
