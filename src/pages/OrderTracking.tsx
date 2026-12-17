import { useState, useEffect, useCallback } from "react";
import { orderCashDue, orderWalletPaid, walletRefunded } from "@/lib/walletPay";
import { customerDeliveryCharge, deliveryIsFree } from "@/lib/firstOrderPromo";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ArrowLeft, CheckCircle2, Circle, Clock, ChefHat, Bike, Truck, MapPin, Package, Star } from "lucide-react";
import OrderReviewDialog from "@/components/orders/OrderReviewDialog";
import CourierTimeline from "@/components/orders/CourierTimeline";
import { isCourierShopOrder } from "@/lib/courier";
import ReportProblemDialog from "@/components/support/ReportProblemDialog";
import OrderChat from "@/components/orders/OrderChat";
import GroceryOrderAdjustments from "@/components/grocery/GroceryOrderAdjustments";
import { useLanguage } from "@/contexts/LanguageContext";
import DeliveryMap from "@/components/orders/DeliveryMap";
import LiveDeliveryRoute from "@/components/orders/LiveDeliveryRoute";
import { freshRiderLocation } from "@/lib/riderLocation";
import { orderTabOf } from "@/pages/MyOrders";
import { useCart } from "@/contexts/CartContext";
import { RotateCcw } from "lucide-react";
import ServiceJobPanel from "@/components/services/ServiceJobPanel";
import { shopProcessingMessage } from "@/lib/shopProcessing";
import { shopStatusStep } from "@/lib/shopOrders";
import { deliveryPresentation, shopProgressNotes } from "@/lib/deliveryPresentation";



const orderSteps = [
  { key: "pending", labelKey: "track.step.received", icon: Package, noteKey: "track.step.receivedNote" },
  { key: "confirmed", labelKey: "status.confirmed", icon: CheckCircle2, noteKey: "track.step.confirmedNote" },
  { key: "preparing", labelKey: "track.step.preparing", icon: ChefHat, noteKey: "track.step.preparingNote" },
  { key: "delivering", labelKey: "track.step.delivering", icon: Bike, noteKey: "track.step.deliveringNote" },
  { key: "delivered", labelKey: "status.delivered", icon: MapPin, noteKey: "track.step.deliveredNote" },
] as const;

const OrderTracking = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, lang, dir } = useLanguage();
  const L = (en: string, ur: string) => lang === "ur" ? ur : en;
  const [showMap, setShowMap] = useState(false);
  const [order, setOrder] = useState<any>(null);
  const [kind, setKind] = useState<"food" | "grocery_cart" | "grocery_list">("food");
  const [serviceBooking, setServiceBooking] = useState<any>(null);
  const [rider, setRider] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [hasReview, setHasReview] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const [now, setNow] = useState(Date.now());
  const { addItems, setIsOpen: setCartOpen } = useCart();
  const reorder = async () => {
    if (!order?.order_items?.length) return;
    const { data: r } = await supabase.from("restaurants").select("name").eq("id", order.restaurant_id).maybeSingle();
    addItems(order.order_items.map((i: any) => {
      const options = Array.isArray(i.options) ? i.options : [];
      return {
        menu_item_id: i.menu_item_id, name: i.name, restaurant: r?.name || "",
        price: Number(i.unit_price ?? i.price), quantity: i.quantity, image: i.image || "",
        source: "restaurant" as const, sourceId: order.restaurant_id,
        variant_id: i.variant_id || null, variant_label: i.variant_label || null,
        options, option_ids: options.map((x: any) => x.choice_id).filter(Boolean),
      };
    }));
    setCartOpen(true);
  };

  const fetchRider = useCallback(async (orderId: string, orderKind: "food" | "grocery_cart" | "grocery_list") => {
    return supabase.rpc("get_delivery_rider_location", { _order_id: orderId, _kind: orderKind });
  }, []);

  const fetchOrder = useCallback(async () => {
    if (!id || !user) return;
    const { data } = await supabase
      .from("orders")
      .select("*, order_items(*)")
      .eq("id", id)
      .maybeSingle();
    if (data) {
      setKind("food");
      setOrder(data);
      if (!data.rider_id) setRider(null);
    } else {
      const { data: g } = await (supabase as any)
        .from("grocery_cart_orders")
        .select("*, grocery_stores(name), vehicle_types(code,name,name_ur)")
        .eq("id", id)
        .maybeSingle();
      setKind("grocery_cart");
      if (g) {
        setOrder(g);
        if (!g.rider_id) setRider(null);
      } else {
        const { data: list } = await supabase.from("grocery_list_orders").select("*, grocery_stores(name)").eq("id", id).maybeSingle();
        setKind("grocery_list");
        setOrder(list || null);
        if (!list) {
          const { data: service } = await supabase.from("service_bookings").select("*,services(name,image_url)").eq("id", id).maybeSingle();
          setServiceBooking(service);
        }
        if (!list?.rider_id) setRider(null);
      }
    }
    setLoading(false);
  }, [id, user?.id]);


  useEffect(() => {
    setOrder(null); setServiceBooking(null); setRider(null); setLoading(true); setLocationError(false);
    void fetchOrder();
  }, [fetchOrder]);

  // Check existing review
  useEffect(() => {
    if (!id || !user) return;
    supabase.from(kind === "food" ? "order_reviews" : "grocery_reviews").select("id").eq("order_id", id).maybeSingle()
      .then(({ data }) => setHasReview(!!data));
  }, [id, user, kind, reviewOpen]);

  // Realtime updates
  useEffect(() => {
    if (!id || !user) return;
    const channel = supabase
      .channel(`order-track-${id}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders", filter: `id=eq.${id}` }, () => fetchOrder())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "grocery_cart_orders", filter: `id=eq.${id}` }, () => fetchOrder())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "grocery_list_orders", filter: `id=eq.${id}` }, () => fetchOrder())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "service_bookings", filter: `id=eq.${id}` }, () => fetchOrder())
      .subscribe();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void fetchOrder(); }, 20000);
    return () => { clearInterval(timer); supabase.removeChannel(channel); };
  }, [id, user?.id, fetchOrder]);

  // Live rider location while delivery is in progress
  useEffect(() => {
    setRider(null);
    if (!id || !order?.rider_id || !user) return;
    if (["delivered", "completed", "cancelled", "returned_to_store"].includes(order.status)) return;
    let disposed = false;
    let busy = false;
    const refresh = async () => {
      if (document.visibilityState !== "visible" || busy) return;
      setNow(Date.now()); busy = true;
      try {
        const { data, error } = await fetchRider(id, kind);
        if (disposed) return;
        setLocationError(!!error);
        if (!error) setRider(Array.isArray(data) ? data[0] || null : data);
      } catch { if (!disposed) setLocationError(true); }
      finally { busy = false; }
    };
    refresh();
    const timer = setInterval(refresh, 10000);
    document.addEventListener("visibilitychange", refresh);
    return () => { disposed = true; clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [id, kind, user?.id, order?.rider_id, order?.status, fetchRider]);


  if (loading) return <div className="min-h-screen p-4 space-y-4"><div className="h-14 bg-muted animate-pulse rounded-lg"/><div className="h-52 bg-muted animate-pulse rounded-lg"/><div className="h-64 bg-muted animate-pulse rounded-lg"/></div>;
  if (serviceBooking) return <div className="min-h-screen bg-background pb-10" dir={dir}><header className="sticky top-0 z-40 bg-card border-b flex items-center gap-2 p-3"><Button variant="ghost" size="icon" aria-label={L("Back", "واپس")} onClick={() => navigate("/my-orders")}><ArrowLeft className="h-5 w-5 rtl:rotate-180"/></Button><h1 className="font-bold">{L("Service booking", "سروس بکنگ")}</h1></header><main className="max-w-2xl mx-auto p-4"><ServiceJobPanel booking={serviceBooking} mode="customer" onChanged={() => void fetchOrder()}/></main></div>;
  if (!order) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">{t("track.notFound")}</div>;

  const normalizedStatus = ["completed", "delivered"].includes(order.status) ? "delivered" : order.delivery_stage === "assigned" || order.delivery_stage === "arrived_pickup" ? (["delivering", "ready_for_pickup", "ready", "packed", "picking"].includes(order.status) ? "preparing" : order.status) : ["out_for_delivery", "delivering"].includes(order.status) ? "delivering" : ["ready", "ready_for_pickup", "packed", "picking"].includes(order.status) ? "preparing" : order.status;
  const currentStepIndex = kind !== "food" ? shopStatusStep(order.status, order.delivery_stage) : orderTabOf(order.status, order.delivery_stage) === "onway" ? 3 : Math.max(0, orderSteps.findIndex((s) => s.key === normalizedStatus));
  const shopLabels = [L("Order received", "آرڈر موصول ہوا"), L("Shop accepted order", "دکان نے آرڈر قبول کیا"), L("Packing / ready for pickup", "پیکنگ / روانگی کے لیے تیار"), L("Delivery in progress", "ڈیلیوری جاری"), L("Delivered", "پہنچا دیا گیا")];
  const stepNote = (index: number) => kind === "food" ? t(orderSteps[index].noteKey) : L(shopProgressNotes[index][0], shopProgressNotes[index][1]);
  const delivery = deliveryPresentation(kind, order, lang);
  const DeliveryIcon = delivery.heavy || delivery.courier ? Truck : Bike;
  const isCancelled = ["cancelled", "returned_to_store"].includes(order.status);
  const locationFresh = !locationError && freshRiderLocation(rider?.location_updated_at, now);
  const riderPoint = locationFresh && Number.isFinite(rider?.lat) && Number.isFinite(rider?.lng) ? { lat: rider.lat, lng: rider.lng } : null;
  // Intercity courier parcels have no live rider GPS; show the courier interface instead of rider map/steps.
  const isCourier = isCourierShopOrder(kind, order);
  const destination = Number.isFinite(order.delivery_lat) && Number.isFinite(order.delivery_lng) ? { lat: order.delivery_lat, lng: order.delivery_lng } : null;

  return (
    <div className="account-page min-h-screen pb-8" dir={dir}>
      {/* Header */}
      <div className="sticky top-0 z-50 bg-card border-b px-4 h-14 flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/my-orders")}>
          <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
        </Button>
        <h1 className="text-lg font-extrabold text-foreground">{L("Order details", "آرڈر کی تفصیل")}</h1>
      </div>

      <section className="bg-card px-5 py-5 border-b">
        <p className="text-xs text-muted-foreground mb-2">#{order.id.slice(0, 8)} · {new Date(order.created_at).toLocaleString("en-GB")}</p>
        {kind !== "food" && <p className="mb-2 font-bold">{order.grocery_stores?.name}</p>}
        {kind === "grocery_cart" && <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-foreground"><DeliveryIcon className="h-4 w-4"/>{delivery.label}</p>}
        {kind === "grocery_cart" && order.status === "pending" && shopProcessingMessage({ mode: order.delivery_mode_calc, processing: order.fee_breakdown?.processing }, lang) && <p data-testid="shop-processing-note" className="mb-3 rounded-lg bg-secondary p-3 text-xs">{shopProcessingMessage({ mode: order.delivery_mode_calc, processing: order.fee_breakdown?.processing }, lang)}</p>}
        <h2 className={`text-xl font-bold ${isCancelled ? "text-destructive" : "text-primary"}`}>{isCancelled ? t("track.cancelled") : kind === "food" ? t(orderSteps[currentStepIndex].labelKey) : shopLabels[currentStepIndex]}</h2>
        <div className="flex items-center gap-2 mt-4">
          {orderSteps.map((step, index) => <div key={step.key} className={`h-1 flex-1 rounded-full ${!isCancelled && index <= currentStepIndex ? "bg-primary" : "bg-border"}`} />)}
        </div>
        <Button variant="link" className="px-0 mt-2 text-xs" onClick={() => document.getElementById(isCourier ? "courier-progress" : "order-progress")?.scrollIntoView({behavior:"smooth"})}>{L("View delivery progress", "ڈیلیوری کے مراحل دیکھیں")}</Button>
        {delivery.canTrackLive && <Button variant="outline" size="sm" className="ms-3" onClick={() => setShowMap(!showMap)}><MapPin className="h-4 w-4 me-1"/>{showMap ? L("Hide map", "نقشہ چھپائیں") : L("Live map", "براہِ راست نقشہ")}</Button>}
        {!isCourier && !isCancelled && !["delivered", "completed"].includes(order.status) && !order.rider_id && <p className="mt-2 text-xs text-muted-foreground">{L("Live tracking will be available after a driver is assigned.", "سواری تفویض ہونے کے بعد براہِ راست ٹریکنگ دستیاب ہوگی۔")}</p>}
      </section>

      {/* Map area */}
      {delivery.canTrackLive && showMap && (order.rider_id && !["delivered", "completed", "cancelled", "returned_to_store"].includes(order.status) ? <div id="live-delivery-map" className="px-4 py-3"><LiveDeliveryRoute orderId={order.id} kind={kind} stage={order.delivery_stage || "assigned"} /></div> : <div className="h-64 bg-secondary relative">
        {(destination || riderPoint) ? (
          <DeliveryMap key={id} destination={destination} rider={riderPoint} />
        ) : order.delivery_address ? (
          <iframe
            title="delivery-map-addr"
            className="w-full h-full border-0"
            src={`https://www.google.com/maps?q=${encodeURIComponent(order.delivery_address)}&hl=ur&z=15&output=embed`}
            loading="lazy"
          />
        ) : (
          <div className="h-full flex items-center justify-center">
            <div className="text-center">
              <MapPin className="w-12 h-12 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">{t("track.noLocation")}</p>
            </div>
          </div>
        )}
        {riderPoint && (
          <div className="absolute top-2 right-2 bg-card/95 backdrop-blur px-3 py-1.5 rounded-full shadow-md flex items-center gap-1.5 text-xs font-bold">
            <DeliveryIcon className="w-3.5 h-3.5 text-primary" />
            {t("track.riderOnWay")}
          </div>
        )}
      </div>)}

      {/* Rider card */}
      {delivery.canTrackLive && rider && (
        <div className="mx-4 mt-4 rounded-lg border bg-card p-4 flex flex-wrap items-center gap-3 shadow-soft">
          <span className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
            <DeliveryIcon className="w-5 h-5 text-primary" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{delivery.heavy ? L("Your driver", "آپ کا ڈرائیور") : t("track.yourRider")}</p>
            <p className="font-extrabold text-foreground truncate">{rider.rider_name || t("role.rider")}</p>
          </div>
          {rider.rider_phone && (
            <a href={`tel:${rider.rider_phone}`} className="text-xs font-bold bg-primary text-primary-foreground rounded-full px-3 py-2">
              {t("track.call")}
            </a>
          )}
          <OrderChat orderId={order.id} orderKind={kind === "food" ? "food" : "grocery"} role="customer" label={t("track.chat")} />
          <div className="mt-2"><ReportProblemDialog orderId={order.id} orderKind={kind === "food" ? "food" : "grocery"} /></div>
          <p className={`w-full text-xs ${locationFresh ? "text-success" : "text-warning"}`} aria-live="polite">
            {locationError ? L("Connection interrupted", "لوکیشن سے رابطہ نہیں ہو رہا") : locationFresh ? L("Live rider GPS", "رائیڈر کا تازہ مقام") : L("Waiting for fresh GPS", "تازہ لوکیشن کا انتظار")}
            {rider.location_updated_at && <span className="block text-muted-foreground">{L("Updated", "آخری اپ ڈیٹ")}: {new Date(rider.location_updated_at).toLocaleTimeString("en-GB")}</span>}
          </p>
          {riderPoint && (
            <Button variant="outline" size="sm" onClick={() => { setShowMap(true); window.setTimeout(() => document.getElementById('live-delivery-map')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150); }}>
              {t("track.location")}
            </Button>
          )}
        </div>
      )}


      {/* Courier shipment — name, tracking number, live timeline + history */}
      {isCourier && (
        <CourierTimeline
          orderId={order.id}
          courierName={order.courier_name}
          trackingNumber={order.tracking_number}
          trackingUrl={order.courier_tracking_url}
          shipmentStatus={order.shipment_status}
          paymentType={order.courier_payment_type}
        />
      )}

      {order.delivery_stage === "return_pending" && <p className="mx-4 mt-4 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">{L("Delivery under review", "ڈیلیوری میں مسئلہ؛ سپورٹ نگرانی کر رہی ہے")}</p>}

      {/* Order Status Steps */}

      {!isCourier && <div id="order-progress" className="account-band px-5 py-5">
        <h2 className="text-lg font-extrabold text-foreground mb-6">
          {L("Order progress", "آرڈر کے مراحل")}
        </h2>

        {!isCancelled && (
          <div className="space-y-0">
            {orderSteps.map((step, index) => {
              const Icon = kind !== "food" && index === 2 ? Package : index === 3 ? DeliveryIcon : step.icon;
              const isCompleted = index <= currentStepIndex;
              const isCurrent = index === currentStepIndex;
              return (
                <div key={step.key} className="flex items-start gap-4">
                  {/* Line + Circle */}
                  <div className="flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      isCompleted ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
                    } ${isCurrent ? "ring-4 ring-primary/20" : ""}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    {index < orderSteps.length - 1 && (
                      <div className={`w-0.5 h-7 ${isCompleted && index < currentStepIndex ? "bg-primary" : "bg-border"}`} />
                    )}
                  </div>
                  {/* Label */}
                  <div className="pt-2">
                    <p className={`text-sm font-bold ${isCompleted ? "text-foreground" : "text-muted-foreground"}`}>{kind === "food" ? t(step.labelKey) : shopLabels[index]}</p>
                    {isCurrent && <p className="text-xs text-primary mt-0.5">{stepNote(index)}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>}

      {/* Order Details */}
      <div className="account-band px-5 py-5">
        <div className="space-y-3">
          <h2 className="font-bold">{L("Items & payment", "اشیا اور ادائیگی")}</h2>
          <div className="flex justify-between items-center">
            <p className="text-xs text-muted-foreground font-mono">#{order.id.slice(0, 8)}</p>
            <p className="text-sm font-extrabold text-primary">Rs {order.total_amount}</p>
          </div>
          {order.delivery_address && (
            <p className="text-sm text-muted-foreground">📍 {order.delivery_address}</p>
          )}
          {(order.order_items || (Array.isArray(order.items) ? order.items : [])).map((item: any, index: number) => (
            <div key={item.id || index} className="flex justify-between gap-3 text-sm border-b py-2">
              <span>{item.name} × {item.quantity}</span>
              <span className="font-bold shrink-0">Rs {Number(item.unit_price ?? item.price) * item.quantity}</span>
            </div>
          ))}
          <div className="flex justify-between text-sm"><span>{L("Delivery fee", "ڈیلیوری فیس")}</span><span data-testid="delivery-charge" className={deliveryIsFree(order) ? "font-bold text-primary" : undefined}>{deliveryIsFree(order) ? L("Free", "مفت") : `Rs ${customerDeliveryCharge(order)}`}</span></div>
          {Number(order.platform_delivery_subsidy) > 0 && <p className="text-xs text-primary">{L("First order gift — delivery paid by EasyLife", "پہلے آرڈر کا تحفہ — ڈیلیوری EasyLife کی طرف سے")}</p>}
          {Number(order.discount_amount) > 0 && <div className="flex justify-between text-sm text-primary"><span>{L("Discount", "رعایت")}</span><span>- Rs {Number(order.discount_amount)}</span></div>}
          <div className="flex justify-between text-base font-bold border-t pt-3"><span>{L("Total", "کل")}</span><span>Rs {Number(order.final_amount ?? order.total_amount ?? 0).toLocaleString("en-US")}</span></div>
          {orderWalletPaid(order) > 0 && <>
            <div className="flex justify-between text-sm text-primary"><span>{walletRefunded(order) ? L("Returned to wallet", "والیٹ میں واپس") : L("Paid from wallet", "والیٹ سے ادا")}</span><span data-testid="order-wallet-paid">{walletRefunded(order) ? "+" : "−"} Rs {orderWalletPaid(order).toLocaleString("en-US")}</span></div>
            {!isCancelled && <div className="flex justify-between text-sm font-bold"><span>{L("Cash on delivery", "ڈیلیوری پر نقد")}</span><span data-testid="order-cash-due">Rs {orderCashDue(order).toLocaleString("en-US")}</span></div>}
          </>}
          <p className="text-xs text-muted-foreground">{L("Payment", "ادائیگی")}: {isCancelled ? L("Order cancelled — no cash to collect", "آرڈر منسوخ — نقد وصولی نہیں") : orderWalletPaid(order) > 0 ? (orderCashDue(order) === 0 ? L("Paid from wallet", "والیٹ سے ادا شدہ") : L("Wallet + cash on delivery", "والیٹ + ڈیلیوری پر نقد")) : order.payment_method === "cod" || !order.payment_method ? L("Cash on delivery", "ڈیلیوری پر نقد") : order.payment_method}</p>
        </div>

        {kind === "grocery_cart" && (
          <GroceryOrderAdjustments
            orderId={order.id}
            originalAmount={order.original_amount ?? order.total_amount}
            finalAmount={order.final_amount}
            onChanged={fetchOrder}
          />
        )}

        {/* Review CTA — only after delivered/completed */}
        {["delivered", "completed"].includes(order.status) && user && order.customer_id === user.id && (order.restaurant_id || kind === "grocery_cart") && (
          <Button
            onClick={() => setReviewOpen(true)}
            className="w-full mt-4 h-12 font-extrabold rounded-xl bg-gradient-primary shadow-glow gap-2"
          >
            <Star className="w-4 h-4" />
            {hasReview ? t("track.updateReview") : kind === "food" ? t("track.rateRestaurant") : L("Rate shop", "دکان کو رائے دیں")}
          </Button>
        )}
        {kind === "food" && ["delivered", "completed", "cancelled"].includes(order.status) && user && order.customer_id === user.id && order.order_items?.length > 0 && (
          <Button variant="outline" onClick={reorder} className="w-full mt-3 h-12 font-bold rounded-xl gap-2">
            <RotateCcw className="w-4 h-4" /> {L("Re-order", "دوبارہ آرڈر")}
          </Button>
        )}
      </div>

      {order && user && (order.restaurant_id || kind === "grocery_cart") && (
        <OrderReviewDialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          orderId={order.id}
          restaurantId={order.restaurant_id || order.store_id}
          kind={kind === "food" ? "food" : "grocery"}
          customerId={user.id}
          riderId={order.rider_id}
          onSubmitted={() => setHasReview(true)}
        />
      )}
    </div>
  );
};

export default OrderTracking;
