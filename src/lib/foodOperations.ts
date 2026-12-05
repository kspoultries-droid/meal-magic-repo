/** Mirror the server custody rule: cancellable until the rider physically picks up the order. */
export function foodCancellationAvailable(order: { status: string; delivery_stage?: string | null; picked_up_at?: string | null; return_requested_at?: string | null }) {
  if (["delivered", "completed", "cancelled", "returned_to_store", "failed_delivery"].includes(order.status)) return false;
  if (order.picked_up_at || order.return_requested_at) return false;
  if (order.status === "delivering") return ["assigned", "arrived_pickup", "pending", "unassigned"].includes(order.delivery_stage || "assigned");
  return true;
}
