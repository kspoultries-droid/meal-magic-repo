import { deliveryClosed } from "@/lib/riderOperations";
import { tr } from "@/lib/i18n/tr";
import RestaurantMenuManager from "@/components/menu/RestaurantMenuManager";
import { useCallback, useEffect, useRef, useState } from "react";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import NotificationBell from "@/components/common/NotificationBell";
import LiveDeliveryRoute from "@/components/orders/LiveDeliveryRoute";
import ReportProblemDialog from "@/components/support/ReportProblemDialog";
import { useLanguage } from "@/contexts/LanguageContext";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { LogOut, Store, UtensilsCrossed, ShoppingBag, Plus, Trash2, RefreshCw, ArrowLeft, Pencil, Bike, Clapperboard, Wallet, Star } from "lucide-react";
import MyReelsManager from "@/components/reels/MyReelsManager";
import EarningsPanel from "@/components/vendor/EarningsPanel";
import SalesReport from "@/components/vendor/SalesReport";
import RestaurantScore from "@/components/vendor/RestaurantScore";
import VendorReviewsPanel from "@/components/reviews/VendorReviewsPanel";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useNewOrderAlert } from "@/hooks/useNewOrderAlert";
import NewOrderBanner from "@/components/NewOrderBanner";
import { printOrderReceipt } from "@/lib/receiptPrint";
import ReceiptPreview from "@/components/orders/ReceiptPreview";
import DayNavigator, { dayKey, startOfDay } from "@/components/common/DayNavigator";
import RestaurantSelfSetup from "@/components/vendor/RestaurantSelfSetup";
import RestaurantDeliveryTime from "@/components/vendor/RestaurantDeliveryTime";
import RestaurantHours from "@/components/vendor/RestaurantHours";
import BusinessLocationRequest from "@/components/vendor/BusinessLocationRequest";
import { restaurantSaveErrorMessage } from "@/lib/restaurantSaveError";
import { runRestaurantTransitions, type RestaurantAction } from "@/lib/restaurantOrderActions";

const RestaurantOwnerDashboard = () => {
  const { user, loading, signOut, isRestaurantOwner } = useAuth();
  const [restName, setRestName] = useState("");
  const [restId, setRestId] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [hasRole, setHasRole] = useState<boolean | null>(null);

  useEffect(() => {
    if (!loading && !user) navigate("/auth");
  }, [user, loading, navigate]);

  useEffect(() => {
    if (user) {
      // Access is decided by actually owning a restaurant, not by the shared vendor role
      // (grocery/wholesale partners hold the same role but must not see this dashboard).
      supabase.from("restaurants").select("id,name").eq("owner_id", user.id).order("created_at").limit(1)
        .then(({ data }) => { setHasRole(!!data?.length); setRestName(data?.[0]?.name || ""); setRestId(data?.[0]?.id || ""); });
    }
  }, [user, reloadKey]);

  // Live count of orders still waiting for the owner's acceptance
  const [pendingCount, setPendingCount] = useState(0);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const count = async () => {
      const { data: rests } = await supabase.from("restaurants").select("id").eq("owner_id", user.id);
      const ids = (rests || []).map((r) => r.id);
      if (!ids.length) { if (!cancelled) setPendingCount(0); return; }
      const { count: n } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .in("restaurant_id", ids)
        .eq("status", "pending");
      if (!cancelled) setPendingCount(n || 0);
    };
    count();
    const timer = setInterval(count, 30000);
    const channel = supabase
      .channel("owner-pending-count")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, count)
      .subscribe();
    return () => { cancelled = true; clearInterval(timer); supabase.removeChannel(channel); };
  }, [user]);



  if (loading || hasRole === null) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">{t("common.loading")}</div>;

  if (!hasRole && isRestaurantOwner && user) return <RestaurantSelfSetup userId={user.id} onCreated={() => setReloadKey((k) => k + 1)} />;

  if (!hasRole) return (
    <div className="min-h-screen flex items-center justify-center">
      <Card className="max-w-md">
        <CardContent className="p-8 text-center">
          <Store className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
          <h2 className="text-xl font-bold mb-2">{t("rest.notOwner")}</h2>
          <p className="text-muted-foreground mb-4">{t("rest.askAdminRole")}</p>
          <Button variant="outline" onClick={() => navigate("/")}>{t("rider.goBack")}</Button>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <ReceiptPreview />
      <header className="sticky top-0 z-40 border-b bg-card/80 backdrop-blur-xl px-3 py-2.5 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => navigate("/")}><ArrowLeft className="h-4 w-4" /></Button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-primary sm:text-lg">{restName || t("dash.restaurant")}</h1>
              <p className="truncate text-[10px] text-muted-foreground sm:text-xs">{user?.email}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
          {restId && <Button variant="outline" size="sm" className="h-8 px-2 text-xs" onClick={() => navigate(`/qr-poster?name=${encodeURIComponent(restName)}&path=${encodeURIComponent(`/restaurant/${restId}`)}`)}>QR</Button>}
          <NotificationBell />
          <LanguageSwitcher />
          <Button variant="outline" size="sm" className="h-8 shrink-0 px-2 text-xs" onClick={() => { signOut(); navigate("/"); }}>
            <LogOut className="h-3.5 w-3.5 sm:mr-1" /> <span className="hidden sm:inline">{t("common.logout")}</span>
          </Button>
          </div>
        </div>
      </header>
      <div className="p-3 sm:p-6">
        <Tabs defaultValue="orders">
          <div className="-mx-3 mb-4 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <TabsList className="inline-flex w-max gap-1">
              <TabsTrigger value="restaurant" className="gap-1 whitespace-nowrap text-xs"><Store className="h-4 w-4" /> {t("rest.myRestaurant")}</TabsTrigger>
              <TabsTrigger value="menu" className="gap-1 whitespace-nowrap text-xs"><UtensilsCrossed className="h-4 w-4" /> {t("common.menu")}</TabsTrigger>
              <TabsTrigger value="orders" className="relative gap-1 whitespace-nowrap text-xs">
                <ShoppingBag className="h-4 w-4" /> {t("common.orders")}
                {pendingCount > 0 && (
                  <span className="ml-1 inline-flex h-4 min-w-4 animate-pulse items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-extrabold text-destructive-foreground">
                    {pendingCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="reels" className="gap-1 whitespace-nowrap text-xs"><Clapperboard className="h-4 w-4" /> {t("rest.reels")}</TabsTrigger>
              <TabsTrigger value="earnings" className="gap-1 whitespace-nowrap text-xs"><Wallet className="h-4 w-4" /> {t("rest.income")}</TabsTrigger>
              <TabsTrigger value="sales" className="gap-1 whitespace-nowrap text-xs"><ShoppingBag className="h-4 w-4" /> {t("rest.salesReport")}</TabsTrigger>
              <TabsTrigger value="reviews" className="gap-1 whitespace-nowrap text-xs"><Store className="h-4 w-4" /> {t("rest.reviews")}</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="restaurant"><MyRestaurantTab /></TabsContent>
          <TabsContent value="menu"><RestaurantMenuManager /></TabsContent>
          <TabsContent value="orders"><OwnerOrdersTab /></TabsContent>
          <TabsContent value="reels"><MyReelsManager /></TabsContent>
          <TabsContent value="earnings"><EarningsPanel /></TabsContent>
          <TabsContent value="sales" className="space-y-3"><RestaurantScore /><SalesReport /></TabsContent>
          <TabsContent value="reviews" className="space-y-4">
            <VendorReviewsPanel kind="food" />
          </TabsContent>


        </Tabs>
      </div>
    </div>
  );
};

const MyRestaurantTab = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { isAdmin } = useAuth();
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [cities, setCities] = useState<any[]>([]);
  const [newForm, setNewForm] = useState({ name: "", city: "", address: "", phone: "" });
  const [creating, setCreating] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    if (!user) { setLoading(false); return; }
    const { data: rests } = await supabase.from("restaurants").select("*").eq("owner_id", user.id);
    setRestaurants(rests || []);
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, [user]);

  useEffect(() => {
    if (!isAdmin) return;
    supabase.from("cities").select("id,name").order("name").then(({ data }) => setCities(data || []));
  }, [isAdmin]);

  const createRestaurant = async () => {
    const name = newForm.name.trim();
    const address = newForm.address.trim();
    const phone = newForm.phone.trim();
    if (name.length < 2 || !newForm.city || address.length < 8 || !/^\+?[0-9]{10,15}$/.test(phone)) {
      toast.error(tr("Enter name, city, full address, and valid phone number", "نام، شہر، مکمل پتہ اور درست فون نمبر درج کریں"));
      return;
    }
    setCreating(true);
    const { error } = await supabase.rpc("admin_create_own_business", {
      _kind: "restaurant", _name: name, _city_id: newForm.city, _address: address, _phone: phone,
    });
    setCreating(false);
    if (error) { toast.error(error.message); return; }
    toast.success(tr("New restaurant created — it will remain closed until details are completed", "نیا ریستورنٹ بن گیا — تفصیل مکمل کرنے تک یہ بند رہے گا"));
    setShowNew(false);
    setNewForm({ name: "", city: "", address: "", phone: "" });
    fetchAll();
  };

  // Every owner setting save must report a real failure; never show success when the server refused it.
  const saveRest = async (id: string, patch: Record<string, unknown>) => {
    const { data: saved, error } = await supabase.from("restaurants").update(patch as any).eq("id", id).select("id").single();
    if (error || !saved) {
      toast.error(restaurantSaveErrorMessage(error?.message || tr("Setting not saved", "ترتیب محفوظ نہیں ہوئی")));
      fetchAll();
      return false;
    }
    return true;
  };


  return (
    <Card>
      <CardHeader className="py-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base">{t("rest.myRestaurant")}</CardTitle>
          {isAdmin && (
            <Dialog open={showNew} onOpenChange={setShowNew}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline" className="gap-1"><Plus className="h-4 w-4" /> {tr("New Restaurant", "نیا ریستورنٹ")}</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>{tr("Add New Restaurant", "نیا ریستورنٹ بنائیں")}</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <Input placeholder={tr("Restaurant Name", "ریسٹورنٹ کا نام")} maxLength={150} value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} />
                  <select className="w-full rounded-md border bg-background p-2 text-sm" value={newForm.city} onChange={(e) => setNewForm({ ...newForm, city: e.target.value })}>
                    <option value="">{tr("Select City", "شہر منتخب کریں")}</option>
                    {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <Input placeholder={tr("Full Address", "مکمل پتہ")} maxLength={500} value={newForm.address} onChange={(e) => setNewForm({ ...newForm, address: e.target.value })} />
                  <Input placeholder={tr("Contact phone (e.g. 03001234567)", "رابطہ فون (مثلاً 03001234567)")} maxLength={16} value={newForm.phone} onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })} />
                  <Button className="w-full" disabled={creating} onClick={createRestaurant}>{creating ? tr("Creating…", "بن رہا ہے…") : tr("Create Restaurant", "ریسٹورنٹ بنائیں")}</Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">{t("rest.approvalNote")}</p>
      </CardHeader>
      <CardContent>
        {loading ? <p className="text-muted-foreground">{t("common.loading")}</p> : restaurants.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">{t("rest.noRestaurant")}</p>
        ) : (
          <div className="grid gap-4">
            {restaurants.map((r) => (
              <div key={r.id} className="flex flex-col sm:flex-row gap-4 bg-secondary/30 rounded-xl p-3 sm:p-4 border overflow-hidden">
                <div className="w-full shrink-0 space-y-1.5 sm:w-28">
                  {r.image_url ? (
                    <img src={r.image_url} alt={r.name} className="h-32 w-full rounded-lg object-cover sm:h-28" />
                  ) : (
                    <div className="flex h-32 w-full items-center justify-center rounded-lg border border-dashed bg-background text-[11px] text-muted-foreground sm:h-28">
                      {t("rest.noPhoto")}
                    </div>
                  )}

                </div>
                <div className="flex-1 min-w-0 w-full">
                  <h3 className="font-bold text-foreground break-words">{r.name}</h3>
                  <p className="text-sm text-muted-foreground">{r.description}</p>
                  <div className="flex gap-2 mt-2 flex-wrap">
                    <Badge className={r.is_active ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground"}>
                      {r.is_active ? t("rest.active") : t("rest.inactive")}
                    </Badge>
                    <Badge variant="outline">⭐ {r.rating}</Badge>
                    <Badge variant="outline">{r.delivery_time}</Badge>
                  </div>

                  {/* Timing & Open/Close Toggle */}
                  <div className="mt-2 flex items-center gap-2 flex-wrap bg-secondary/50 rounded-lg px-3 py-2">
                    <span className="text-xs font-bold text-muted-foreground">🕐</span>
                    <span className="text-xs font-semibold">{r.opening_time || "08:00"} — {r.closing_time || "22:00"}</span>
                    <Button size="sm" variant="outline"
                      onClick={async () => {
                        if (!(await saveRest(r.id, { is_active: !r.is_active }))) return;
                        toast.success(r.is_active ? tr("Closed", "بند ہو گیا") : tr("Opened", "کھل گیا")); fetchAll();
                      }}
                      className="h-8 text-xs"
                    >
                      {r.is_active ? t("rest.open") : t("rest.closed")}
                    </Button>
                  </div>

                  <RestaurantHours id={r.id} opening={r.opening_time} closing={r.closing_time} onSaved={() => void fetchAll()} />
                  <RestaurantDeliveryTime id={r.id} value={r.delivery_time} onSaved={() => void fetchAll()} />

                  {/* Printing & tax */}
                  <div className="mt-2 flex items-center gap-2 flex-wrap bg-secondary/50 rounded-lg px-3 py-2 text-xs">
                    <label className="flex items-center gap-1.5 font-bold">
                      <input type="checkbox" defaultChecked={!!r.auto_print} onChange={async (e) => {
                        if (!(await saveRest(r.id, { auto_print: e.target.checked } as any))) return;
                        toast.success(e.target.checked ? tr("Open kitchen slip upon order acceptance", "آرڈر قبول کرتے ہی کچن سلپ کھلے گی") : tr("Auto-print Off", "خودکار پرنٹ بند"));
                      }} />
                      {tr("🖨️ Auto Print", "🖨️ خودکار پرنٹ")}
                    </label>

                  </div>


                  {/* Busy / temporary pause */}
                  <div className="mt-2 flex items-center gap-2 flex-wrap rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2">
                    <span className="text-xs font-bold text-muted-foreground">{t("rest.busyMode")}</span>
                    {[15, 30, 60].map((mins) => (
                      <button
                        key={mins}
                        onClick={async () => {
                          const until = new Date(Date.now() + mins * 60000).toISOString();
                          const { error } = await supabase.from("restaurants").update({ busy_until: until } as any).eq("id", r.id);
                          if (error) { toast.error(error.message); return; }
                          toast.success(`${mins} ${tr("mins busy", "منٹ کے لیے مصروف")}`); fetchAll();
                        }}
                        className="rounded-full border bg-background px-2.5 py-1 text-[11px] font-semibold hover:bg-muted"
                      >
                        {mins} {t("rest.minutes")}
                      </button>
                    ))}
                    {(r as any).busy_until && new Date((r as any).busy_until) > new Date() ? (
                      <>
                        <Badge className="bg-amber-500 text-white text-[10px]">
                          {new Date((r as any).busy_until).toLocaleTimeString("ur-PK", { hour: "2-digit", minute: "2-digit" })} {t("rest.busyUntil")}
                        </Badge>
                        <button
                          onClick={async () => {
                            if (!(await saveRest(r.id, { busy_until: null } as any))) return;
                            toast.success(tr("Busy mode off", "مصروف موڈ ختم")); fetchAll();
                          }}
                          className="text-[11px] font-semibold text-primary underline"
                        >
                          {t("rest.endBusy")}
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">{t("rest.busyHint")}</span>
                    )}
                  </div>

                  <div className="mt-2 space-y-1 border-t border-border pt-2 text-xs text-muted-foreground">
                    <p>{t("rest.deliveryLabel")}: {r.delivery_mode === "self" ? t("rest.modeSelf") : r.delivery_mode === "both" ? t("rest.modeBoth") : t("rest.modePlatform")}</p>
                    <p>{t("rest.paysFeeTitle")}: {r.pays_delivery_fee ? t("rest.on") : t("rest.off")}</p>
                  </div>

                  {/* Pickup Address (for riders) */}
                  <div className="mt-2 bg-secondary/40 border border-border/60 rounded-lg px-3 py-2 space-y-2">
                    <p className="text-xs font-bold text-muted-foreground">{t("rest.pickupTitle")}</p>
                    <p className="text-xs">{(r as any).pickup_address || tr("Location confirmation required", "مقام کی تصدیق درکار ہے")}</p>
                    <div className="flex items-center gap-2 flex-wrap">
                      <BusinessLocationRequest id={r.id} name={r.name} kind="restaurant" />
                      {(r as any).pickup_lat && (r as any).pickup_lng && (
                        <span className="text-[10px] text-primary font-semibold">
                          GPS: {Number((r as any).pickup_lat).toFixed(4)}, {Number((r as any).pickup_lng).toFixed(4)}
                        </span>
                      )}
                    </div>
                  </div>




                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

const OwnerOrdersTab = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [busyOrders, setBusyOrders] = useState<string[]>([]);
  const busyOrderIds = useRef(new Set<string>());
  const [dateFilter, setDateFilter] = useState(false);
  const [day, setDay] = useState<Date>(startOfDay(new Date()));
  const { newOrderCount, dismissAlert, syncPendingOrders, enableSound, soundReady } = useNewOrderAlert({ persistent: true });
  const [readError, setReadError] = useState(false);
  const request = useRef(0);

  const fetchOrders = useCallback(async (showLoading = false) => {
    if (!user) return;
    const seq = ++request.current;
    if (showLoading) setLoading(true);
    try {
      const { data: rests, error: restError } = await supabase.from("restaurants").select("id").eq("owner_id", user.id);
      if (restError) throw restError;
      const ids = rests?.map(rest => rest.id) || [];
      if (!ids.length) {
        if (seq === request.current) { setOrders([]); syncPendingOrders([]); setReadError(false); }
        return;
      }
      const selection = "*, order_items(*), restaurants(name, delivery_mode, ntn, tax_percent, auto_print)";
      const [active, history] = await Promise.all([
        supabase.from("orders").select(selection).in("restaurant_id", ids).not("status", "in", "(delivered,completed,cancelled,returned_to_store)").order("created_at", { ascending: false }).limit(1000),
        supabase.from("orders").select(selection).in("restaurant_id", ids).in("status", ["delivered", "completed", "cancelled", "returned_to_store"]).order("created_at", { ascending: false }).limit(300),
      ]);
      if (active.error || history.error) throw active.error || history.error;
      if (seq !== request.current) return;
      const rows = [...(active.data || []), ...(history.data || [])];
      setOrders(rows);
      syncPendingOrders(rows.filter(order => order.status === "pending").map(order => order.id));
      setReadError(false);
    } catch { if (seq === request.current) setReadError(true); }
    finally { if (seq === request.current) setLoading(false); }
  }, [user?.id, syncPendingOrders]);

  useEffect(() => {
    if (!user) return;
    void fetchOrders(true);
    const channel = supabase.channel(`owner-orders-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => { void fetchOrders(); }).subscribe();
    const resume = () => { if (document.visibilityState === "visible") void fetchOrders(); };
    const timer = setInterval(resume, 20000);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    return () => { request.current++; clearInterval(timer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("focus", resume); void supabase.removeChannel(channel); };
  }, [user?.id, fetchOrders]);

  const updateStatus = async (order: any, action: RestaurantAction) => {
    if (busyOrderIds.current.has(order.id)) return;
    busyOrderIds.current.add(order.id);
    setBusyOrders([...busyOrderIds.current]);
    try {
      await runRestaurantTransitions(order.status, action, !!order.rider_id, async (previous, next) => {
        const { data, error } = await supabase.from("orders").update({ status: next })
          .eq("id", order.id).eq("status", previous).select("id,status");
        if (error) throw error;
        if (!data?.length) throw new Error(tr("Order changed or could not be saved; refresh and retry", "آرڈر بدل گیا یا محفوظ نہیں ہوا؛ تازہ حالت دیکھ کر دوبارہ کوشش کریں"));
        if (next === "confirmed" && order.restaurants?.auto_print) printOrderReceipt(order, "kitchen");
      });
      toast.success(tr("Status updated", "سٹیٹس اپڈیٹ ہو گئی"));
    } catch (error) {
      toast.error((error as { message?: string })?.message || tr("Could not save order", "آرڈر محفوظ نہیں ہوا"));
    } finally {
      busyOrderIds.current.delete(order.id);
      setBusyOrders([...busyOrderIds.current]);
      await fetchOrders();
    }
  };

  const statusColor = (s: string) => {
    const map: Record<string, string> = { pending: "bg-warning text-warning-foreground", confirmed: "bg-primary text-primary-foreground", preparing: "bg-accent text-accent-foreground", delivering: "bg-primary text-primary-foreground", delivered: "bg-success text-success-foreground", cancelled: "bg-destructive text-destructive-foreground" };
    return map[s] || "bg-muted text-muted-foreground";
  };

  const visible = dateFilter
    ? orders.filter((o) => dayKey(new Date(o.created_at)) === dayKey(day))
    : orders;
  const activeOrders = visible.filter((o) => !deliveryClosed(o.status));
  const doneOrders = visible.filter((o) => deliveryClosed(o.status));
  const foodAmount = (o: any) => Math.max(0, Math.round(Number(o.total_amount || 0) - Number(o.delivery_fee || 0)));
  const dayTotal = doneOrders.reduce((s, o) => s + foodAmount(o), 0);

  const renderActive = (o: any) => {
    const deliveryMode = o.restaurants?.delivery_mode || "platform";
    const needsPlatformRider = deliveryMode === "platform";
    const busy = busyOrders.includes(o.id);
    const restaurantCanFinish = o.status === "delivering" && (deliveryMode === "self" || (deliveryMode === "both" && !o.rider_id));
    return (
      <div key={o.id} className="rounded-lg border p-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] text-muted-foreground">#{o.id.slice(0, 8)}</span>
            <span className="text-sm font-extrabold">Rs {foodAmount(o)}</span>
          </div>
          <div className="flex items-center gap-1">
            <Badge className={`${statusColor(o.status)} h-5 px-1.5 text-[10px]`}>{o.status}</Badge>
            {deliveryMode === "self" && <Badge variant="outline" className="h-5 px-1.5 text-[10px]">{t("rest.selfDelivery")}</Badge>}
            {deliveryMode !== "self" && o.rider_id && <Badge variant="outline" className="h-5 gap-1 px-1.5 text-[10px]"><Bike className="w-3 h-3" /> {t("rest.rider")}</Badge>}
            <span className="text-[10px] text-muted-foreground">{new Date(o.created_at).toLocaleDateString("ur-PK")}</span>
          </div>
        </div>

        <button className="text-[11px] text-primary hover:underline" onClick={() => setExpandedOrder(expandedOrder === o.id ? null : o.id)}>
          {expandedOrder === o.id ? t("rest.hideItems") : `${t("rest.showItems")} (${o.order_items?.length || 0}) ▼`}
        </button>
        {expandedOrder === o.id && o.order_items?.length > 0 && (
          <div className="space-y-0.5 rounded-md bg-secondary/30 p-2">
            {o.order_items.map((item: any) => (
              <div key={item.id} className="text-xs">
                <div className="flex justify-between gap-2">
                  <span className="truncate">{item.name}{item.variant_label ? ` — ${item.variant_label}` : ""} × {item.quantity}</span>
                  <span className="shrink-0 font-bold">Rs {item.price * item.quantity}</span>
                </div>
                {Array.isArray(item.options) && item.options.length > 0 && (
                  <p className="text-[10px] text-muted-foreground pr-2">
                    {item.options.map((o: any) => o.choice).join(" • ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {o.delivery_address && <p className="text-[11px] text-muted-foreground line-clamp-1">📍 {o.delivery_address}</p>}
        {o.notes && <p className="text-[11px] text-muted-foreground line-clamp-1">📝 {o.notes}</p>}
        {o.rider_id && ['assigned', 'arrived_pickup'].includes(o.delivery_stage || 'assigned') && <details className="text-xs"><summary className="cursor-pointer py-2 font-bold text-primary">{tr("Rider Location & Route", "رائیڈر کا مقام اور راستہ / Rider route")}</summary><LiveDeliveryRoute orderId={o.id} kind="food" stage={o.delivery_stage || 'assigned'} audience="owner" /><ReportProblemDialog orderId={o.id} orderKind="food" /></details>}

        {!["delivering", "delivered", "completed", "cancelled"].includes(o.status) && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-md bg-secondary/30 px-2 py-1.5">
            <span className="text-[10px] font-bold text-muted-foreground">{t("rest.prepTime")}</span>
            {[10, 20, 30].map((mins) => (
              <button
                key={mins}
                onClick={async () => {
                  const { error } = await supabase.from("orders").update({ prep_minutes: mins } as any).eq("id", o.id);
                  if (error) { toast.error(error.message); return; }
                  toast.success(`${mins} ${tr("Minutes set", "منٹ سیٹ ہو گئے")}`);
                  fetchOrders();
                }}
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  o.prep_minutes === mins ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
                }`}
              >
                {mins} {t("rest.minutes")}
              </button>
            ))}
          </div>
        )}

        <div className="pt-1">
          <div className="flex flex-wrap gap-2">
            {["pending", "confirmed"].includes(o.status) && <Button className="min-h-11 w-full text-xs" disabled={busy} onClick={() => void updateStatus(o, "accept")}>
              {o.status === "pending" ? tr("Accept & start cooking", "قبول کریں اور تیاری شروع کریں") : tr("Resume preparation", "تیاری جاری کریں")}
            </Button>}
            {o.status === "preparing" && <Button className="min-h-11 w-full text-xs" disabled={busy} onClick={() => void updateStatus(o, "ready")}>{tr("Food packed & ready", "کھانا پیک اور تیار ہے")}</Button>}
            {restaurantCanFinish && <Button className="min-h-11 w-full text-xs" disabled={busy} onClick={() => void updateStatus(o, "complete")}>{t("rest.stepDelivered")}</Button>}
          </div>
          {needsPlatformRider && ["preparing", "delivering"].includes(o.status) && !o.rider_id && (
            <p className="text-[11px] text-muted-foreground mt-2">{t("rest.waitingRider")}</p>
          )}
          {o.status === "delivering" && o.rider_id && (
            <p className="text-[11px] text-primary mt-2">{["picked_up", "arrived_customer", "delivered"].includes(o.delivery_stage) ? tr("Rider has picked up the order", "رائیڈر آرڈر وصول کر چکا ہے") : tr("Food ready — awaiting rider pickup", "کھانا تیار ہے — رائیڈر کی وصولی کا انتظار")}</p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => printOrderReceipt(o, "kitchen")}>{tr("🖨️ Kitchen Slip", "🖨️ کچن سلپ")}</Button>
            <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => printOrderReceipt(o, "bill", { restaurantName: o.restaurants?.name, ntn: o.restaurants?.ntn, taxPercent: Number(o.restaurants?.tax_percent || 0) })}>{tr("🧾 Bill", "🧾 بل")}</Button>
            {["confirmed", "preparing"].includes(o.status) && (
              <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={async () => {
                const { error } = await (supabase.rpc as any)("restaurant_announce_delay", { _order_id: o.id, _minutes: 10 });
                if (error) toast.error(error.message); else { toast.success(tr("Customer notified of 10-min delay", "گاہک کو 10 منٹ تاخیر کی اطلاع دے دی گئی")); fetchOrders(); }
              }}>{tr("⏱️ +10 min delay", "⏱️ +10 منٹ تاخیر")}{o.delay_minutes ? ` (${o.delay_minutes})` : ""}</Button>
            )}
            {o.status !== "delivering" && (
              <Button size="sm" variant="ghost" disabled={busy} className="h-7 text-[10px] text-destructive" onClick={() => void updateStatus(o, "cancel")}>
                {t("rest.cancelOrder")}
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderDone = (o: any) => {
    const isOpen = expandedOrder === o.id;
    const itemsSummary = (o.order_items || []).map((i: any) => `${i.name}${i.variant_label ? ` — ${i.variant_label}` : ""} ×${i.quantity}`).join("، ");
    return (
      <div key={o.id} className="border rounded-lg bg-secondary/20">
        <button
          onClick={() => setExpandedOrder(isOpen ? null : o.id)}
          className="w-full flex items-center justify-between gap-3 px-3 py-2 text-right"
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <Badge className={statusColor(o.status)}>{o.status}</Badge>
            <span className="text-sm font-semibold truncate">{itemsSummary || `#${o.id.slice(0, 8)}`}</span>
          </div>
          <span className="text-sm font-extrabold text-primary shrink-0">Rs {foodAmount(o)}</span>
          <span className="text-xs text-muted-foreground shrink-0">{isOpen ? "▲" : "▼"}</span>
        </button>
        {isOpen && (
          <div className="px-3 pb-3 space-y-2 border-t pt-2">
            <p className="text-[11px] text-muted-foreground font-mono">#{o.id.slice(0, 8)} • {new Date(o.created_at).toLocaleString("ur-PK")}</p>
            {o.order_items?.map((item: any) => (
              <div key={item.id} className="text-sm">
                <div className="flex justify-between">
                  <span>{item.name}{item.variant_label ? ` — ${item.variant_label}` : ""} × {item.quantity}</span>
                  <span className="font-bold">Rs {item.price * item.quantity}</span>
                </div>
                {Array.isArray(item.options) && item.options.length > 0 && (
                  <p className="text-[11px] text-muted-foreground">{item.options.map((x: any) => x.choice).join(" • ")}</p>
                )}
              </div>
            ))}
            {o.delivery_address && <p className="text-xs text-muted-foreground">📍 {o.delivery_address}</p>}
          </div>
        )}
      </div>
    );
  };

  return (
    <Card>
      <NewOrderBanner count={newOrderCount} onDismiss={dismissAlert} label={t("rest.newFoodOrder")} />
      {readError && <p role="alert" className="p-3 text-sm text-destructive">{tr("Orders could not refresh; previous orders are retained. Retry refresh.", "آرڈر تازہ نہیں ہوئے؛ پچھلے آرڈر محفوظ ہیں۔ دوبارہ تازہ کریں۔")}</p>}
      <CardHeader className="space-y-2 pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">{t("common.orders")}</CardTitle>
          <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => void enableSound()}>{soundReady ? tr("Sound on", "آواز فعال") : tr("Enable order sound", "آرڈر کی آواز فعال کریں")}</Button><Button variant="outline" size="sm" aria-label={tr("Refresh orders", "آرڈر تازہ کریں")} onClick={() => void fetchOrders(true)}><RefreshCw className="h-4 w-4" /></Button></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setDateFilter((v) => !v)}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
              dateFilter ? "bg-primary text-primary-foreground border-primary" : "border-border"
            }`}
          >
            {dateFilter ? t("rest.byDate") : t("rest.allOrders")}
          </button>
          {dateFilter && <DayNavigator date={day} onChange={setDay} />}
          {dateFilter && (
            <span className="text-xs text-muted-foreground">
              {activeOrders.length + doneOrders.length} {t("common.orders")} • Rs {dayTotal}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? <p className="text-muted-foreground">{t("common.loading")}</p> : visible.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">{t("rest.noOrders")}</p>
        ) : (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-extrabold mb-2 flex items-center gap-2">
                {t("rest.newActiveOrders")}
                <Badge className="bg-primary text-primary-foreground">{activeOrders.length}</Badge>
              </h3>
              {activeOrders.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">{t("rest.noNewOrder")}</p>
              ) : (
                <div className="space-y-3">{activeOrders.map(renderActive)}</div>
              )}
            </div>

            {doneOrders.length > 0 && (
              <div>
                <h3 className="text-sm font-extrabold mb-2 flex items-center gap-2 text-muted-foreground">
                  {t("rest.doneCancelled")}
                  <Badge variant="outline">{doneOrders.length}</Badge>
                </h3>
                <div className="space-y-1.5">{doneOrders.map(renderDone)}</div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RestaurantOwnerDashboard;
