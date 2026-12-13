import { bookingInGroup } from "@/lib/serviceOperations";
import { tr } from "@/lib/i18n/tr";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import ServiceChecklistEditor from "@/components/services/ServiceChecklistEditor";
import BusinessLocationDialog from "@/components/admin/BusinessLocationDialog";
import TicketsQueue from "@/components/support/TicketsQueue";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ClipboardList, Users, Star, DollarSign, Phone, MapPin, Clock, CheckCircle, AlertCircle, User } from "lucide-react";

import ServiceJobPanel from "@/components/services/ServiceJobPanel";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface CategoryInfo {
  id: string;
  name: string;
  work_checklist?: any;
}

interface Booking {
  id: string;
  status: string;
  scheduled_date: string;
  scheduled_time: string;
  address: string;
  total_amount: number;
  notes: string | null;
  customer_id: string;
  service_id: string;
  created_at: string;
  services?: { name: string; category_id: string } | null;
  customerProfile?: { full_name: string | null; phone: string | null } | null;
}

interface Provider {
  id: string;
  name: string;
  phone: string | null;
  is_available: boolean;
  is_active: boolean;
  rating: number;
  total_reviews: number;
  category_id: string | null;
  address: string | null;
  service_categories?: { name: string } | null;
}

interface Review {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  customer_id: string;
  services?: { name: string } | null;
  customerProfile?: { full_name: string | null } | null;
  provider_id: string | null;
}

interface ServiceItem {
  id: string;
  name: string;
  price: number;
  duration: string | null;
  is_active: boolean;
  category_id: string;
}

const statusMap: Record<string, { label: string; color: string }> = {
  pending: { get label() { return tr("Pending", "زیرِ التوا"); }, color: "bg-warning text-warning-foreground" },
  confirmed: { get label() { return tr("Confirmed", "تصدیق شدہ"); }, color: "bg-primary text-primary-foreground" },
  in_progress: { get label() { return tr("In progress", "جاری"); }, color: "bg-accent text-accent-foreground" },
  completed: { get label() { return tr("Completed", "مکمل"); }, color: "bg-success text-success-foreground" },
  cancelled: { get label() { return tr("Cancelled", "منسوخ"); }, color: "bg-destructive text-destructive-foreground" },
};

const ServiceManagerDashboard = () => {
  const { user, isServiceManager, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const bookingGroup = searchParams.get("bookingGroup") || "pending";
  const categoryFilter = searchParams.get("category") || "all";
  const setFilter = (key: string, value: string) => setSearchParams(prev => { const next = new URLSearchParams(prev); next.set(key, value); if (key !== "page") next.set("page", "0"); return next; });
  const [categories, setCategories] = useState<CategoryInfo[]>([]);

  const [providers, setProviders] = useState<Provider[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [selectedBooking, setSelectedBooking] = useState<string | null>(null);
  const [complaints, setComplaints] = useState<any[]>([]);
  const bookingPage = Math.max(0, Number(searchParams.get("page")) || 0);
  const bookingQuery = useQuery({
    queryKey: ["manager-bookings", user?.id, categories.map(c => c.id), bookingGroup, categoryFilter, bookingPage],
    enabled: !!user && categories.length > 0,
    refetchInterval: 20000,
    queryFn: async () => {
      const categoryIds = categoryFilter === "all" ? categories.map(c => c.id) : categories.filter(c => c.id === categoryFilter).map(c => c.id);
      if (!categoryIds.length) return { rows: [] as Booking[], count: 0 };
      const { data: svcs, error: svcError } = await supabase.from("services").select("id").in("category_id", categoryIds);
      if (svcError) throw svcError;
      if (!svcs?.length) return { rows: [] as Booking[], count: 0 };
      const states = bookingGroup === "history" ? ["completed", "cancelled"] : bookingGroup === "active" ? ["confirmed", "in_progress"] : ["pending"];
      const { data, error, count } = await supabase.from("service_bookings").select("*, services(name, category_id)", { count: "exact" }).in("service_id", svcs.map(s => s.id)).in("status", states).order("created_at", { ascending: false }).order("id").range(bookingPage * 25, bookingPage * 25 + 24);
      if (error) throw error;
      const ids = [...new Set((data || []).map(b => b.customer_id))];
      const { data: profiles, error: profileError } = ids.length ? await supabase.from("profiles").select("id,full_name,phone").in("id", ids) : { data: [], error: null };
      if (profileError) throw profileError;
      return { rows: (data || []).map(b => ({ ...b, customerProfile: profiles?.find(p => p.id === b.customer_id) || null })) as Booking[], count: count || 0 };
    }
  });
  const bookings = bookingQuery.data?.rows || [];


  useEffect(() => {
    if (!loading && (!user || (!isServiceManager && !isAdmin))) {
      navigate("/");
    }
  }, [user, isServiceManager, isAdmin, loading]);

  useEffect(() => {
    if (user && (isServiceManager || isAdmin)) {
      fetchMyCategories();
    }
  }, [user, isServiceManager, isAdmin]);

  const fetchMyCategories = async () => {
    if (!user) return;
    const { data, error } = isAdmin ? await supabase.from("service_categories").select("id,name,work_checklist").order("sort_order") : await supabase.from("service_manager_categories").select("category_id,service_categories(id,name,work_checklist)").eq("user_id",user.id);
    if (error) toast.error(error.message);
    const cats = isAdmin ? (data || []) : (data || []).map((d:any) => d.service_categories).filter(Boolean);
    setCategories(cats as CategoryInfo[]);
    if (cats.length) await fetchAllData(cats.map((c:any) => c.id));
    setLoadingData(false);
  };

  const fetchAllData = async (categoryIds: string[]) => {
    // Fetch bookings for my categories' services
    const { data: svcData } = await supabase
      .from("services")
      .select("id, name, price, duration, is_active, category_id")
      .in("category_id", categoryIds);

    if (svcData) {
      setServices(svcData);
      const serviceIds = svcData.map((s) => s.id);

      if (serviceIds.length > 0) {
        // Fetch reviews
        const { data: reviewData } = await supabase
          .from("service_reviews")
          .select("*, services(name)")
          .in("service_id", serviceIds)
          .order("created_at", { ascending: false }).limit(100);

        if (reviewData) {
          const customerIds = [...new Set(reviewData.map((r) => r.customer_id))];
          const { data: profiles } = await supabase
            .from("profiles")
            .select("id, full_name")
            .in("id", customerIds);

          const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);
          setReviews(
            reviewData.map((r) => ({
              ...r,
              customerProfile: profileMap.get(r.customer_id) || null,
            }))
          );
        }
      }
    }

    // Fetch providers
    const { data: providerData } = await supabase
      .from("service_providers")
      .select("*, service_categories(name)")
      .in("category_id", categoryIds);

    if (providerData) setProviders(providerData);
    const { data: issues, error } = await supabase.from("support_tickets").select("service_provider_id,status,category").eq("order_kind","service").limit(500);
    if (error) toast.error(error.message);
    setComplaints(issues || []);
  };

  useEffect(() => {
    if (!categories.length) return;
    const timer = setInterval(() => { if (document.visibilityState === "visible") void fetchAllData(categories.map(c => c.id)); }, 20000);
    return () => clearInterval(timer);
  }, [categories]);

  const updateServicePrice = async (id: string, price: number) => {
    const { error } = await supabase
      .from("services")
      .update({ price })
      .eq("id", id);

    if (error) {
      toast.error(tr("Price not updated", "قیمت اپ ڈیٹ نہیں ہوئی"));
    } else {
      toast.success(tr("Price updated", "قیمت اپ ڈیٹ ہو گئی"));
      setServices((prev) => prev.map((s) => (s.id === id ? { ...s, price } : s)));
    }
  };

  const toggleProviderAvailability = async (id: string, available: boolean) => {
    const { error } = await supabase
      .from("service_providers")
      .update({ is_available: available })
      .eq("id", id);

    if (error) {
      toast.error(tr("No changes made", "تبدیلی نہیں ہوئی"));
    } else {
      setProviders((prev) => prev.map((p) => (p.id === id ? { ...p, is_available: available } : p)));
    }
  };

  if (loading || loadingData) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
        </div>
      </div>
    );
  }

  const visibleBookings = bookings.filter(b => (categoryFilter === "all" || b.services?.category_id === categoryFilter) && bookingInGroup(b.status, bookingGroup));
  const pendingBookings = bookings.filter((b) => b.status === "pending").length;
  const activeProviders = providers.filter((p) => p.is_available).length;
  const avgRating = reviews.length > 0
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : "0";

  return (
    <div className="min-h-screen bg-background pb-20">
      <Navbar />
      <div className="container mx-auto px-3 py-4 max-w-3xl">
        <h1 className="text-xl font-bold mb-1">{tr("Service Manager Dashboard", "سروس مینیجر ڈیش بورڈ")}</h1>
        <div className="flex flex-wrap gap-1.5 mb-4">
          {categories.map((c) => (
            <Badge key={c.id} variant="secondary" className="text-xs"><bdi>{c.name}</bdi></Badge>
          ))}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          <Card className="p-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-warning" />
              <div>
                <p className="text-xs text-muted-foreground">{tr("Pending on this page", "اس صفحے پر زیرِ التوا")}</p>
                <p className="text-lg font-bold">{pendingBookings}</p>
              </div>
            </div>
          </Card>
          <Card className="p-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">{tr("Active workers", "فعال ورکرز")}</p>
                <p className="text-lg font-bold">{activeProviders}/{providers.length}</p>
              </div>
            </div>
          </Card>
          <Card className="p-3">
            <div className="flex items-center gap-2">
              <Star className="w-4 h-4 text-warning" />
              <div>
                <p className="text-xs text-muted-foreground">{tr("Average Rating", "اوسط ریٹنگ")}</p>
                <p className="text-lg font-bold">{avgRating}</p>
              </div>
            </div>
          </Card>
          <Card className="p-3">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-success" />
              <div>
                <p className="text-xs text-muted-foreground">{tr("Services", "سروسز")}</p>
                <p className="text-lg font-bold">{services.length}</p>
              </div>
            </div>
          </Card>
        </div>

        <Tabs defaultValue="bookings">
          <TabsList className="flex w-full justify-start overflow-x-auto h-auto">
            <TabsTrigger value="bookings" className="shrink-0 text-xs">{tr("Bookings", "بکنگز")}</TabsTrigger>
            <TabsTrigger value="workers" className="shrink-0 text-xs">{tr("Workers", "ورکرز")}</TabsTrigger>
            <TabsTrigger value="quality" className="shrink-0 text-xs">{tr("Quality", "کوالٹی")}</TabsTrigger>
            <TabsTrigger value="complaints" className="shrink-0 text-xs">{tr("Complaints", "شکایات")}</TabsTrigger>
            <TabsTrigger value="checklists" className="shrink-0 text-xs">{tr("Checklist", "چیک لسٹ")}</TabsTrigger>
            <TabsTrigger value="pricing" className="shrink-0 text-xs">{tr("Prices", "قیمتیں")}</TabsTrigger>
          </TabsList>

          {/* BOOKINGS TAB */}
          <TabsContent value="bookings" className="space-y-3 mt-3">
            <div className="flex gap-2 overflow-x-auto pb-1" aria-label={tr("Booking status", "بکنگ کی حالت")}>
              {[["pending", tr("Pending", "زیرِ التوا")], ["active", tr("In progress", "زیرِ کار")], ["history", tr("History", "ہسٹری")]].map(([key,label]) => <Button key={key} className="shrink-0" size="sm" variant={bookingGroup === key ? "default" : "outline"} aria-pressed={bookingGroup === key} onClick={() => setFilter("bookingGroup", key)}>{label}</Button>)}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1" aria-label={tr("Department filter", "شعبہ فلٹر")}>
              <Button size="sm" className="shrink-0" variant={categoryFilter === "all" ? "default" : "outline"} onClick={() => setFilter("category", "all")}>{tr("All departments", "تمام شعبے")}</Button>
              {categories.map(c => <Button key={c.id} size="sm" className="shrink-0" variant={categoryFilter === c.id ? "default" : "outline"} onClick={() => setFilter("category", c.id)}><bdi>{c.name}</bdi></Button>)}
            </div>
            <div className="flex items-center justify-between gap-2"><Button size="sm" variant="outline" disabled={bookingPage === 0} onClick={() => setFilter("page", String(bookingPage - 1))}>{tr("Previous", "پچھلا")}</Button><span className="text-xs">{tr("Total", "کل")}: {bookingQuery.data?.count || 0}</span><Button size="sm" variant="outline" disabled={(bookingPage + 1) * 25 >= (bookingQuery.data?.count || 0)} onClick={() => setFilter("page", String(bookingPage + 1))}>{tr("Next", "اگلا")}</Button></div>
            {bookingQuery.isLoading && <p>{tr("Loading bookings...", "بکنگز لوڈ ہو رہی ہیں...")}</p>}
            {bookingQuery.error && <p role="alert">{tr("Bookings could not be loaded", "بکنگز لوڈ نہیں ہو سکیں")}</p>}

            {!bookingQuery.isLoading && !bookingQuery.error && visibleBookings.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{tr("No bookings", "کوئی بکنگ نہیں")}</p>
            ) : (
              visibleBookings.map((b) => (
                <Card key={b.id}>
                  <CardContent className="p-3 space-y-2">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold text-sm"><bdi>{b.services?.name}</bdi></p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <User className="w-3 h-3" />
                          {b.customerProfile?.full_name || tr("Unknown", "نامعلوم")}
                        </p>
                      </div>
                      <Badge className={`text-[10px] ${statusMap[b.status]?.color || ""}`}>
                        {statusMap[b.status]?.label || b.status}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {b.scheduled_date} - {b.scheduled_time}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {b.address?.slice(0, 30)}...
                      </span>
                      <span className="font-semibold text-foreground">Rs {b.total_amount}</span>
                    </div>
                    {b.customerProfile?.phone && (
                      <a
                        href={`tel:${b.customerProfile.phone}`}
                        className="inline-flex items-center gap-1 text-xs text-primary font-medium"
                      >
                        <Phone className="w-3 h-3" /> {b.customerProfile.phone}
                      </a>
                    )}
                    {b.notes && <p className="text-xs bg-secondary p-2 rounded">{b.notes}</p>}
                    <Button size="sm" variant="outline" onClick={() => setSelectedBooking(b.id)}>{tr("Details, Quotation & Bill", "تفصیل، کوٹیشن اور بل")}</Button>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* WORKERS TAB */}
          <TabsContent value="workers" className="space-y-3 mt-3">
            {providers.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{tr("No Workers", "کوئی ورکر نہیں")}</p>
            ) : (
              providers.map((p) => (
                <Card key={p.id}>
                  <CardContent className="p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-sm">{p.name}</p>
                        <BusinessLocationDialog business={p} kind="service_provider" onChanged={() => { void bookingQuery.refetch(); void fetchAllData(categories.map(c => c.id)); }} />
                        <p className="text-xs text-muted-foreground">
                          <bdi>{p.service_categories?.name}</bdi> · ⭐ {Number(p.rating).toFixed(1)} ({p.total_reviews})
                          <span className="block text-destructive">{tr("Open Complaints:", "کھلی شکایات:")} {complaints.filter(c => c.service_provider_id === p.id && c.status === "open").length} {tr("· Conduct Complaints:", "· رویے کی شکایات:")} {complaints.filter(c => c.service_provider_id === p.id && c.category === "behaviour").length}</span>
                        </p>
                        {p.phone && (
                          <a href={`tel:${p.phone}`} className="text-xs text-primary flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3" /> {p.phone}
                          </a>
                        )}
                        {p.address && (
                          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3" /> {p.address}
                          </p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant={p.is_available ? "default" : "outline"}
                        className="text-xs h-7"
                        onClick={() => toggleProviderAvailability(p.id, !p.is_available)}
                      >
                        {p.is_available ? tr("Active ✓", "فعال ✓") : tr("Inactive", "غیر فعال")}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* QUALITY TAB */}
          <TabsContent value="quality" className="space-y-3 mt-3">
            {reviews.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">{tr("No reviews", "کوئی ریویو نہیں")}</p>
            ) : (
              reviews.map((r) => (
                <Card key={r.id}>
                  <CardContent className="p-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-medium"><bdi>{r.services?.name}</bdi></p>
                        <p className="text-xs text-muted-foreground">
                          {r.customerProfile?.full_name || tr("Unknown", "نامعلوم")} · {new Date(r.created_at).toLocaleDateString("en-GB")}
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }, (_, i) => (
                          <Star
                            key={i}
                            className={`w-3 h-3 ${i < r.rating ? "text-warning fill-warning" : "text-muted-foreground"}`}
                          />
                        ))}
                      </div>
                    </div>
                    {r.comment && <p className="text-xs mt-2 bg-secondary p-2 rounded">{r.comment}</p>}
                    {r.rating <= 2 && (
                      <div className="flex items-center gap-1 mt-2 text-xs text-destructive">
                        <AlertCircle className="w-3 h-3" /> {tr("Low Rating - Attention Needed", "کم ریٹنگ - توجہ درکار")}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="complaints"><TicketsQueue serviceOnly /></TabsContent>
          <TabsContent value="checklists"><ServiceChecklistEditor categories={categories} onSaved={() => void fetchMyCategories()}/></TabsContent>

          {/* PRICING TAB */}
          <TabsContent value="pricing" className="space-y-3 mt-3">
            {services.map((s) => (
              <Card key={s.id}>
                <CardContent className="p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <p className="text-sm font-medium"><bdi>{s.name}</bdi></p>
                      <p className="text-xs text-muted-foreground">{s.duration}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Rs</span>
                      <Input
                        type="number"
                        defaultValue={s.price}
                        className="w-24 h-8 text-sm"
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (val > 0 && val !== s.price) {
                            updateServicePrice(s.id, val);
                          }
                        }}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      </div>
      <Dialog open={!!selectedBooking} onOpenChange={v => { if (!v) setSelectedBooking(null); }}><DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{tr("Booking Details", "بکنگ کی تفصیل")}</DialogTitle></DialogHeader>{bookings.find(b => b.id === selectedBooking) && <ServiceJobPanel booking={bookings.find(b => b.id === selectedBooking)} mode="staff" onChanged={() => { void bookingQuery.refetch(); void fetchAllData(categories.map(c => c.id)); }}/>}</DialogContent></Dialog>
    </div>
  );
};

export default ServiceManagerDashboard;
