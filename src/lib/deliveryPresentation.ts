import { isCourierShopOrder } from "@/lib/courier";

type DeliveryRecord = {
  status?: string; rider_id?: string | null; delivery_mode_calc?: string | null;
  delivery_method?: string | null; courier_name?: string | null; tracking_number?: string | null;
  vehicle_types?: { code?: string; name?: string; name_ur?: string | null } | null;
};

/** Presentation only: never infer a new delivery mode from distance or weight. */
export function deliveryPresentation(kind: string, order: DeliveryRecord, lang: string) {
  const ur = lang === "ur";
  const courier = isCourierShopOrder(kind, order);
  const heavy = !courier && (order.delivery_mode_calc === "loader" || order.delivery_mode_calc === "intercity" ||
    !!order.vehicle_types?.code && order.vehicle_types.code !== "bike");
  const vehicle = ur ? order.vehicle_types?.name_ur || order.vehicle_types?.name : order.vehicle_types?.name;
  const label = courier ? (ur ? "شہر سے باہر کوریئر ڈیلیوری" : "Intercity courier delivery") :
    vehicle ? `${vehicle} ${ur ? "ڈیلیوری" : "delivery"}` : heavy ? (ur ? "لوڈر / گاڑی ڈیلیوری" : "Loader / vehicle delivery") :
    (ur ? "مقامی رائیڈر ڈیلیوری" : "Local rider delivery");
  const canTrackLive = !courier && !!order.rider_id &&
    !["delivered", "completed", "cancelled", "returned_to_store"].includes(order.status || "");
  return { label, heavy, courier, canTrackLive };
}

export const shopProgressNotes = [
  ["Waiting for the shop to confirm item availability.", "دکان کی طرف سے اشیا کی دستیابی کی تصدیق کا انتظار ہے۔"],
  ["The shop will now prepare your items.", "دکان اب آپ کا سامان تیار کرے گی۔"],
  ["Items are being packed or are ready for collection.", "سامان پیک ہو رہا ہے یا سواری کے حوالے کرنے کے لیے تیار ہے۔"],
  ["Your items are on the way to your delivery address.", "آپ کا سامان ڈیلیوری کے پتے کی طرف روانہ ہے۔"],
  ["Delivery is complete.", "ڈیلیوری مکمل ہو گئی ہے۔"],
] as const;