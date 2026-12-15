import OperationsDateFilter from "@/components/admin/OperationsDateFilter";
import { applyOperationFilters, operationDates, operationRange, safeOperationSearch, FOOD_CLOSED_STATUSES } from "@/lib/operationsList";
import { tr } from "@/lib/i18n/tr";
import { foodCancellationAvailable } from "@/lib/foodOperations";
import TicketsQueue from "@/components/support/TicketsQueue";
import RestaurantManageDialog from "@/components/admin/RestaurantManageDialog";
import BusinessLocationDialog from "@/components/admin/BusinessLocationDialog";
import { staffWorkspace, staffLanding } from "@/lib/staffAccess";
import CompanySettingsTab from "@/components/admin/CompanySettingsTab";
import MyBusinessesTab from "@/components/admin/MyBusinessesTab";
import CatalogManagerTab from "@/components/admin/CatalogManagerTab";
import WalletTopupsTab from "@/components/admin/WalletTopupsTab";
import { useCallback, useEffect, useRef, useState } from "react";
import AdminSearch from "@/components/admin/AdminSearch";
import RiderDetailsDialog from "@/components/admin/RiderDetailsDialog";
import RiderCityRequests from "@/components/admin/RiderCityRequests";
import { AdminListTools, AdminPagination } from "@/components/admin/AdminListTools";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import { useLanguage } from "@/contexts/LanguageContext";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoreHorizontal, LogOut, ShoppingBag, Store, Bike, MapPin, Plus, Trash2, RefreshCw, Users, Shield, ShoppingCart, Wrench, Megaphone, FileImage, Pencil, Check, X, Package, Ticket, Clapperboard, BellRing, LayoutDashboard, Clock3, Ban, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import GroceryTab from "@/components/admin/GroceryTab";
import ServicesTab from "@/components/admin/ServicesTab";
import AdsTab from "@/components/admin/AdsTab";
import PhotoOrdersTab from "@/components/admin/PhotoOrdersTab";
import WholesaleCategoriesTab from "@/components/admin/WholesaleCategoriesTab";
import ApplicationsTab from "@/components/admin/ApplicationsTab";
import GroceryDispatchTab from "@/components/admin/GroceryDispatchTab";
import PartnerDeliveryJobs from "@/components/admin/PartnerDeliveryJobs";
import OperationConfirmDialog from "@/components/admin/OperationConfirmDialog";
import RiderOperationsPanel from "@/components/admin/RiderOperationsPanel";
import { riderPresenceFresh } from "@/lib/riderOperations";
import CitySettingsTab from "@/components/admin/CitySettingsTab";
import CityCoverageTab from "@/components/admin/CityCoverageTab";
import DeliveryRatesTab from "@/components/admin/DeliveryRatesTab";
import AuditLogTab from "@/components/admin/AuditLogTab";
import VouchersTab from "@/components/admin/VouchersTab";
import ReelsTab from "@/components/admin/ReelsTab";
import PayoutsTab from "@/components/admin/PayoutsTab";
import RiderRemittancesTab from "@/components/admin/RiderRemittancesTab";
import RevenueTab from "@/components/admin/RevenueTab";
import CommissionRulesTab from "@/components/admin/CommissionRulesTab";
import BankAccountsTab from "@/components/admin/BankAccountsTab";
import RiderPayTab from "@/components/admin/RiderPayTab";
import OverviewTab from "@/components/admin/OverviewTab";
import AlertCenter from "@/components/admin/AlertCenter";
import StuckDispatchAlarm from "@/components/admin/StuckDispatchAlarm";
import TeamTab from "@/components/admin/TeamTab";
import ApprovalsTab from "@/components/admin/ApprovalsTab";
import TeamActivityTab from "@/components/admin/TeamActivityTab";
import StaffCasesTab from "@/components/admin/StaffCasesTab";
import NotificationBell from "@/components/common/NotificationBell";
import { useNewOrderAlert } from "@/hooks/useNewOrderAlert";
import NewOrderBanner from "@/components/NewOrderBanner";

const AdminDashboard = () => {
  const { user, isAdmin, isStaff, permissions, loading, signOut } = useAuth();
  const can = (p: string) => isAdmin || permissions.includes(p);
  const work = staffWorkspace(permissions, isAdmin);
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [recordQuery, setRecordQuery] = useState("");
  const [pendingRemittances, setPendingRemittances] = useState(0);
  const location = useLocation();
  const [tab, setTab] = useState(location.pathname === "/operations" ? "operations" : "overview");
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [teamTab, setTeamTab] = useState("team");
  const [opsTab, setOpsTab] = useState("orders");
  const [partnersTab, setPartnersTab] = useState("applications");
  const [financeTab, setFinanceTab] = useState("revenue");
  const [contentTab, setContentTab] = useState("ads");
  const [settingsTab, setSettingsTab] = useState("city-settings");

  const goto = useCallback((section: string, sub?: string, query = "") => {
    setRecordQuery(query);
    setTab(section);
    if (sub) {
      if (section === "operations") { setOpsTab(sub === "audit" ? "orders" : sub); if (sub === "audit") setRecordsOpen(true); }
      else if (section === "partners") setPartnersTab(sub);
      else if (section === "finance") setFinanceTab(sub);
      else if (section === "content") setContentTab(sub);
      else if (section === "settings") setSettingsTab(sub);
      else if (section === "team") setTeamTab(sub);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (!can("finance")) return;
    const loadPending = async () => {
      const { count } = await supabase.from("rider_remittances").select("id", { count: "exact", head: true }).eq("status", "pending");
      setPendingRemittances(count || 0);
    };
    loadPending();
    const channel = supabase.channel("admin-remittance-alerts")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "rider_remittances" }, () => {
        setPendingRemittances((count) => count + 1);
        toast.info(t("admin.newRemittance"), { id: "new-rider-remittance" });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "rider_remittances" }, loadPending)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [isAdmin, permissions.join()]);

  useEffect(() => {
    if (loading || isAdmin || !isStaff) return;
    const first = staffLanding(permissions, isAdmin);
    setTab(first.section);
    if (first.section === "operations") setOpsTab(first.sub);
    if (first.section === "partners") setPartnersTab(first.sub);
    if (first.section === "finance") setFinanceTab(first.sub);
    if (first.section === "team") setTeamTab(first.sub);
  }, [loading, isAdmin, isStaff, permissions.join()]);

  useEffect(() => {
    if (!loading && (!user || (!isAdmin && !isStaff))) navigate("/auth");
  }, [user, isAdmin, isStaff, loading, navigate]);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">{t("common.loading")}</div>;
  if (!isAdmin && !isStaff) return null;

  return (
    <div className="min-h-screen bg-background">
      {can("dispatch") && <StuckDispatchAlarm onOpen={() => goto("operations", "orders")} />}
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur px-3 py-2 sm:px-5 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-base font-bold text-primary">{t("dash.admin")}</h1>
        <div className="flex flex-wrap items-center gap-1.5">
          {isAdmin && <AdminSearch onNavigate={goto} />}
          <NotificationBell />
          <LanguageSwitcher />
          {can("orders") && <Button variant="default" size="sm" onClick={() => goto("operations", "orders")}>{tr("Operations", "آپریشنز")}</Button>}{can("support") && <Button variant="outline" size="sm" onClick={() => navigate("/support-dashboard")}>{tr("Complaints", "شکایات")}</Button>}
          <Button variant="outline" size="sm" onClick={() => navigate("/")}>🏠 {t("common.home")}</Button>
          <span className="hidden text-xs text-muted-foreground lg:inline">{user?.email}</span>
          <Button variant="outline" size="sm" onClick={() => { signOut(); navigate("/"); }}>
            <LogOut className="h-4 w-4 mr-1" /> {t("common.logout")}
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl p-3 sm:p-4">
        <Tabs value={tab} onValueChange={value => { setRecordQuery(""); setTab(value); }}>
          <TabsList className="mb-3 flex h-auto w-full justify-start gap-1 overflow-x-auto no-scrollbar rounded-lg border bg-card p-1">
            <TabsTrigger value="work" className="h-8 shrink-0 gap-1.5 px-3 text-xs"><Clock3 className="size-3.5" />{tr("Today's Tasks", "آج کا کام")}</TabsTrigger>
            {isAdmin && <TabsTrigger value="overview" className="h-8 shrink-0 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><LayoutDashboard className="h-3.5 w-3.5" /> {t("admin.commandCenter")}</TabsTrigger>}
            {work.operations.length > 0 && <TabsTrigger value="operations" className="h-8 shrink-0 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><ShoppingBag className="h-3.5 w-3.5" /> {t("admin.operations")}</TabsTrigger>}
            {(can("partners") || can("riders") || can("support")) && <TabsTrigger value="partners" className="h-8 shrink-0 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Store className="h-3.5 w-3.5" /> {t("admin.partners")}</TabsTrigger>}
            {isAdmin && <TabsTrigger value="people" className="h-8 shrink-0 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Users className="h-3.5 w-3.5" /> {t("admin.people")}</TabsTrigger>}
            {can("finance") && <TabsTrigger value="finance" className="relative h-8 shrink-0 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Ticket className="h-3.5 w-3.5" /> {t("admin.finance")}{pendingRemittances > 0 && <Badge className="h-4 min-w-4 justify-center px-1 text-[10px]">{pendingRemittances}</Badge>}</TabsTrigger>}
            {can("content") && <TabsTrigger value="content" className="h-8 shrink-0 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Megaphone className="h-3.5 w-3.5" /> {t("admin.content")}</TabsTrigger>}
            {can("settings") && <TabsTrigger value="settings" className="h-8 shrink-0 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><MapPin className="h-3.5 w-3.5" /> {t("common.settings")}</TabsTrigger>}
            {work.team.length > 0 && <TabsTrigger value="team" className="h-8 shrink-0 gap-1.5 rounded-md px-3 text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Shield className="h-3.5 w-3.5" /> {tr("Team", "ٹیم")}</TabsTrigger>}
          </TabsList>

          {isAdmin && <TabsContent value="overview" className="admin-compact space-y-3"><AlertCenter onNavigate={goto} /><OverviewTab onNavigate={goto} /></TabsContent>}
          <TabsContent value="work" className="admin-compact"><StaffCasesTab onNavigate={goto} /></TabsContent>

          {work.operations.length > 0 && <TabsContent value="operations" className="admin-compact">
            <Tabs value={opsTab} onValueChange={value => { setRecordQuery(""); setOpsTab(value); }}>
              <TabsList className="admin-subtabs mb-3 flex h-auto w-full justify-start gap-1 overflow-x-auto no-scrollbar bg-muted/60 p-1">{work.operations.includes("orders") && <TabsTrigger value="orders">{t("common.orders")}</TabsTrigger>}{work.operations.includes("grocery-dispatch") && <TabsTrigger value="grocery-dispatch">{t("admin.dispatch")}</TabsTrigger>}{work.operations.includes("rider-supervision") && <TabsTrigger value="rider-supervision">{tr("Rider Monitoring", "رائیڈر نگرانی")}</TabsTrigger>}{work.operations.includes("photo-orders") && <TabsTrigger value="photo-orders">{t("admin.photoOrders")}</TabsTrigger>}{can("support") && <TabsTrigger value="support">{tr("Complaints", "شکایات")}</TabsTrigger>}</TabsList>
              {work.operations.includes("orders") && <TabsContent value="orders"><OrdersTab initialQuery={recordQuery} /></TabsContent>}{work.operations.includes("grocery-dispatch") && <TabsContent value="grocery-dispatch"><GroceryDispatchTab initialQuery={recordQuery} /><details className="mt-4 rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">{tr("External delivery requests", "بیرونی ڈیلیوری درخواستیں")}</summary><PartnerDeliveryJobs /></details></TabsContent>}{work.operations.includes("rider-supervision") && <TabsContent value="rider-supervision"><RiderOperationsPanel /></TabsContent>}{work.operations.includes("photo-orders") && <TabsContent value="photo-orders"><PhotoOrdersTab initialQuery={recordQuery} /></TabsContent>}
              {can("support") && <TabsContent value="support"><TicketsQueue /></TabsContent>}
            </Tabs>
            {work.operations.includes("audit") && <details className="mt-4 rounded-lg border p-3" open={recordsOpen} onToggle={event => setRecordsOpen(event.currentTarget.open)}><summary className="cursor-pointer text-sm font-medium">{tr("Operations records", "آپریشنز ریکارڈ")}</summary>{recordsOpen && <div className="mt-3"><AuditLogTab /></div>}</details>}
          </TabsContent>}

          {(work.partners.length > 0 || can("support")) && <TabsContent value="partners" className="admin-compact">
            <Tabs value={partnersTab} onValueChange={value => { setRecordQuery(""); setPartnersTab(value); }}>
              <TabsList className="admin-subtabs mb-3 flex h-auto w-full justify-start gap-1 overflow-x-auto no-scrollbar bg-muted/60 p-1">{work.partners.includes("applications") && <TabsTrigger value="applications">{t("admin.applications")}</TabsTrigger>}{work.partners.includes("restaurants") && <TabsTrigger value="restaurants">{t("admin.restaurants")}</TabsTrigger>}{work.partners.includes("riders") && <TabsTrigger value="riders">{t("admin.riders")}</TabsTrigger>}{work.partners.includes("grocery") && <TabsTrigger value="grocery">{t("admin.grocery")}</TabsTrigger>}{work.partners.includes("services") && <TabsTrigger value="services">{t("admin.services")}</TabsTrigger>}{work.partners.includes("wholesale-cats") && <TabsTrigger value="wholesale-cats">{t("admin.bazarCats")}</TabsTrigger>}{can("support") && <TabsTrigger value="locations">{tr("Location requests", "مقام کی درخواستیں")}</TabsTrigger>}</TabsList>
              {work.partners.includes("applications") && <TabsContent value="applications"><ApplicationsTab /></TabsContent>}{work.partners.includes("restaurants") && <TabsContent value="restaurants"><RestaurantsTab initialQuery={recordQuery} /></TabsContent>}{work.partners.includes("riders") && <TabsContent value="riders"><RidersTab onPay={id => goto("finance", "rider-pay", id)} /></TabsContent>}{work.partners.includes("grocery") && <TabsContent value="grocery"><GroceryTab initialQuery={recordQuery} /></TabsContent>}{work.partners.includes("services") && <TabsContent value="services"><ServicesTab /></TabsContent>}{work.partners.includes("wholesale-cats") && <TabsContent value="wholesale-cats"><WholesaleCategoriesTab /></TabsContent>}
              {can("support") && <TabsContent value="locations"><TicketsQueue locations /></TabsContent>}
            </Tabs>
          </TabsContent>}

          {isAdmin && <TabsContent value="people" className="admin-compact"><UsersTab initialQuery={recordQuery} /></TabsContent>}

          {can("finance") && <TabsContent value="finance" className="admin-compact">
            <Tabs value={financeTab} onValueChange={value => { setRecordQuery(""); setFinanceTab(value); }}><TabsList className="admin-subtabs mb-3 flex h-auto w-full justify-start gap-1 overflow-x-auto no-scrollbar bg-muted/60 p-1">{work.finance.includes("revenue") && <TabsTrigger value="revenue">{t("admin.revenue")}</TabsTrigger>}{work.finance.includes("banks") && <TabsTrigger value="banks">{t("admin.banks")}</TabsTrigger>}{work.finance.includes("wallet-topups") && <TabsTrigger value="wallet-topups">{tr("Wallet Requests", "والیٹ درخواستیں")}</TabsTrigger>}{work.finance.includes("payouts") && <TabsTrigger value="payouts">{t("admin.payouts")}</TabsTrigger>}{work.finance.includes("rider-remit") && <TabsTrigger value="rider-remit" className="gap-1"><BellRing className="h-3.5 w-3.5" /> {tr("Rider Settlement", "رائیڈر سیٹلمنٹ")}{pendingRemittances > 0 && <Badge className="h-5 min-w-5 justify-center px-1 text-[10px]">{pendingRemittances}</Badge>}</TabsTrigger>}{work.finance.includes("rider-pay") && <TabsTrigger value="rider-pay">{tr("Rider Pay", "رائیڈر تنخواہ")}</TabsTrigger>}{work.finance.includes("rates") && <TabsTrigger value="rates">{tr("Commission Rates", "کمیشن شرحیں")}</TabsTrigger>}</TabsList>{work.finance.includes("revenue") && <TabsContent value="revenue"><RevenueTab /></TabsContent>}{work.finance.includes("banks") && <TabsContent value="banks"><BankAccountsTab /></TabsContent>}{work.finance.includes("wallet-topups") && <TabsContent value="wallet-topups"><WalletTopupsTab /></TabsContent>}{work.finance.includes("payouts") && <TabsContent value="payouts"><PayoutsTab /></TabsContent>}{work.finance.includes("rider-remit") && <TabsContent value="rider-remit"><RiderRemittancesTab /></TabsContent>}{work.finance.includes("rider-pay") && <TabsContent value="rider-pay"><RiderPayTab initialQuery={recordQuery} /></TabsContent>}{work.finance.includes("rates") && <TabsContent value="rates"><CommissionRulesTab /></TabsContent>}</Tabs>
          </TabsContent>}

          {can("content") && <TabsContent value="content" className="admin-compact">
            <Tabs value={contentTab} onValueChange={setContentTab}><TabsList className="admin-subtabs mb-3 flex h-auto w-full justify-start gap-1 overflow-x-auto no-scrollbar bg-muted/60 p-1"><TabsTrigger value="ads">{tr("Ads", "ایڈز")}</TabsTrigger><TabsTrigger value="vouchers">{tr("Vouchers", "واؤچرز")}</TabsTrigger><TabsTrigger value="reels">{tr("Reels", "ریلز")}</TabsTrigger></TabsList><TabsContent value="ads"><AdsTab /></TabsContent><TabsContent value="vouchers"><VouchersTab /></TabsContent><TabsContent value="reels"><ReelsTab /></TabsContent></Tabs>
          </TabsContent>}

          {work.team.length > 0 && <TabsContent value="team" className="admin-compact">
            <Tabs value={teamTab} onValueChange={setTeamTab}><TabsList className="admin-subtabs mb-3 flex h-auto w-full justify-start gap-1 overflow-x-auto no-scrollbar bg-muted/60 p-1">{work.team.includes("team") && <TabsTrigger value="team">{tr("Staff", "عملہ")}</TabsTrigger>}{work.team.includes("approvals") && <TabsTrigger value="approvals">{tr("Approvals", "منظوریاں")}</TabsTrigger>}{work.team.includes("activity") && <TabsTrigger value="activity">{tr("Performance & Records", "کارکردگی و ریکارڈ")}</TabsTrigger>}</TabsList>{work.team.includes("team") && <TabsContent value="team"><TeamTab /></TabsContent>}{work.team.includes("approvals") && <TabsContent value="approvals"><ApprovalsTab /></TabsContent>}{work.team.includes("activity") && <TabsContent value="activity"><TeamActivityTab /></TabsContent>}</Tabs>
          </TabsContent>}

          {can("settings") && <TabsContent value="settings" className="admin-compact">
            <Tabs value={settingsTab} onValueChange={setSettingsTab}><TabsList className="admin-subtabs mb-3 flex h-auto w-full justify-start gap-1 overflow-x-auto no-scrollbar bg-muted/60 p-1">{isAdmin && <TabsTrigger value="my-businesses">{tr("My Businesses", "میرے کاروبار")}</TabsTrigger>}{isAdmin && <TabsTrigger value="company">{tr("Company Info", "کمپنی معلومات")}</TabsTrigger>}{isAdmin && <TabsTrigger value="catalog">{tr("Standard Menu", "معیاری فہرست")}</TabsTrigger>}<TabsTrigger value="city-coverage">{tr("City Coverage", "شہر وار کوریج")}</TabsTrigger><TabsTrigger value="city-settings">{t("admin.citySettings")}</TabsTrigger><TabsTrigger value="delivery-rates">{t("admin.deliveryRates")}</TabsTrigger><TabsTrigger value="cities">{t("admin.cities")}</TabsTrigger></TabsList>{isAdmin && <TabsContent value="my-businesses"><MyBusinessesTab /></TabsContent>}{isAdmin && <TabsContent value="company"><CompanySettingsTab /></TabsContent>}{isAdmin && <TabsContent value="catalog"><CatalogManagerTab /></TabsContent>}<TabsContent value="city-coverage"><CityCoverageTab /></TabsContent><TabsContent value="city-settings"><CitySettingsTab /></TabsContent><TabsContent value="delivery-rates"><DeliveryRatesTab /></TabsContent><TabsContent value="cities"><CitiesTab /></TabsContent></Tabs>
          </TabsContent>}
        </Tabs>
      </div>
    </div>
  );
};

// Primary app owner ID - hardcoded for UI protection
const APP_OWNER_ID = "52634431-32e8-4bd7-b171-d92c2add25ff";

// ─── Users / Roles ──────────────────────────────
const UsersTab = ({ initialQuery = "" }: { initialQuery?: string }) => {
  const [query, setQuery] = useState(initialQuery);
  const [page, setPage] = useState(1);
  useEffect(() => { setQuery(initialQuery); setPage(1); }, [initialQuery]);
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleEmail, setRoleEmail] = useState("");
  const [roleType, setRoleType] = useState("restaurant_owner");
  const [allCategories, setAllCategories] = useState<any[]>([]);
  const [managerCategories, setManagerCategories] = useState<any[]>([]);
  const [catDialogUser, setCatDialogUser] = useState<string | null>(null);
  const [catDialogOpen, setCatDialogOpen] = useState(false);

  const isAppOwner = user?.id === APP_OWNER_ID;

  const fetchData = async () => {
    setLoading(true);
    const [{ data: profs }, { data: rls }, { data: cats }, { data: mgrCats }] = await Promise.all([
      supabase.from("profiles").select("id, full_name, phone, created_at"),
      supabase.from("user_roles").select("*"),
      supabase.from("service_categories").select("id, name").order("sort_order"),
      supabase.from("service_manager_categories").select("*"),
    ]);
    setProfiles(profs || []);
    setRoles(rls || []);
    setAllCategories(cats || []);
    setManagerCategories(mgrCats || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const getUserRoles = (userId: string) => roles.filter((r) => r.user_id === userId).map((r) => r.role);

  const addRole = async () => {
    if (!roleEmail.trim()) { toast.error(tr("User ID is required", "یوزر ID درکار ہے")); return; }
    const matchedProfile = profiles.find((p) => p.id.startsWith(roleEmail.trim()));
    if (!matchedProfile) { toast.error(tr("User not found — enter full ID or prefix", "یوزر نہیں ملا — مکمل ID یا شروع کے حروف لکھیں")); return; }

    const existingRoles = getUserRoles(matchedProfile.id);
    if (existingRoles.includes(roleType)) { toast.error(tr("This role already exists", "یہ رول پہلے سے موجود ہے")); return; }

    // Secondary admins can't assign admin role
    if (roleType === "admin" && !isAppOwner) {
      toast.error(tr("Only app owner can grant admin role", "صرف ایپ اونر ہی ایڈمن رول دے سکتا ہے"));
      return;
    }

    const { error } = await supabase.from("user_roles").insert({ user_id: matchedProfile.id, role: roleType as any });
    if (error) { toast.error(error.message); return; }

    if (roleType === "rider") {
      await supabase.from("riders").upsert({ id: matchedProfile.id });
    }

    toast.success(`${roleType} ${tr("Role added!", "رول شامل ہو گیا!")}`);
    setRoleEmail("");
    fetchData();
  };

  const quickAddRole = async (userId: string, role: string) => {
    const existingRoles = getUserRoles(userId);
    if (existingRoles.includes(role)) { toast.error(tr("This role already exists", "یہ رول پہلے سے موجود ہے")); return; }
    const { error } = await supabase.from("user_roles").insert({ user_id: userId, role: role as any });
    if (error) { toast.error(error.message); return; }
    if (role === "rider") await supabase.from("riders").upsert({ id: userId });
    toast.success(`${role} ${tr("Role added!", "رول شامل ہو گیا!")}`);
    fetchData();
  };

  const removeRole = async (userId: string, role: string) => {
    // Double protection: prevent removing admin from app owner in UI
    if (userId === APP_OWNER_ID && role === "admin") {
      toast.error(tr("🔒 App Owner's admin role can never be removed!", "🔒 ایپ اونر کا ایڈمن رول کبھی نہیں ہٹایا جا سکتا!"));
      return;
    }
    // Secondary admins can't remove admin role from anyone
    if (role === "admin" && !isAppOwner) {
      toast.error(tr("Only app owner can remove admin role", "صرف ایپ اونر ہی ایڈمن رول ہٹا سکتا ہے"));
      return;
    }
    const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role as any);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(tr("Role removed", "رول ہٹا دیا گیا"));
    fetchData();
  };

  const getUserManagerCategories = (userId: string) => 
    managerCategories.filter((mc) => mc.user_id === userId).map((mc) => mc.category_id);

  const openCategoryDialog = (userId: string) => {
    setCatDialogUser(userId);
    setCatDialogOpen(true);
  };

  const toggleManagerCategory = async (userId: string, categoryId: string) => {
    const existing = managerCategories.find((mc) => mc.user_id === userId && mc.category_id === categoryId);
    if (existing) {
      const { error } = await supabase.from("service_manager_categories").delete().eq("id", existing.id);
      if (error) { toast.error(error.message); return; }
      toast.success(tr("Category removed", "کیٹیگری ہٹا دی گئی"));
    } else {
      const { error } = await supabase.from("service_manager_categories").insert({ user_id: userId, category_id: categoryId });
      if (error) { toast.error(error.message); return; }
      toast.success(tr("Category assigned", "کیٹیگری اسائن ہو گئی"));
    }
    fetchData();
  };

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id);
    toast.success(tr("ID copied", "ID کاپی ہو گئی"));
  };

  const filteredProfiles = profiles.filter(p => `${p.id} ${p.full_name || ""} ${p.phone || ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Shield className="w-5 h-5" /> {tr("Users & Roles", "یوزرز اور رولز")}</CardTitle>
        {isAppOwner && (
          <p className="text-xs text-muted-foreground mt-1">{tr("👑 You are the app owner — your admin role is permanently protected", "👑 آپ ایپ اونر ہیں — آپ کا ایڈمن رول مستقل محفوظ ہے")}</p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2 flex-wrap">
          <Input placeholder={tr("User ID (first 8 chars)", "یوزر ID (پہلے 8 حروف)")} value={roleEmail} onChange={(e) => setRoleEmail(e.target.value)} className="max-w-[200px]" />
          <select className="border rounded-md p-2 bg-background text-foreground text-sm" value={roleType} onChange={(e) => setRoleType(e.target.value)}>
            <option value="restaurant_owner">Restaurant Owner</option>
            <option value="rider">Rider</option>
            <option value="mechanic">Mechanic</option>
            <option value="support">Support</option>
            <option value="service_manager">Service Manager</option>
            {isAppOwner && <option value="admin">Admin</option>}
          </select>
          <Button onClick={addRole}><Plus className="h-4 w-4 mr-1" /> {tr("Assign Role", "رول دیں")}</Button>
          <Button variant="outline" size="sm" onClick={fetchData}><RefreshCw className="h-4 w-4" /></Button>
        </div>

        <AdminListTools query={query} onQuery={v => { setQuery(v); setPage(1); }} count={filteredProfiles.length} />
        {loading ? <p className="text-muted-foreground">{tr("Loading...", "لوڈ ہو رہا ہے...")}</p> : (
          <Table className="admin-mobile-table">
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>{tr("Name", "نام")}</TableHead>
                <TableHead>{tr("Phone", "فون")}</TableHead>
                <TableHead>{tr("Roles", "رولز")}</TableHead>
                <TableHead>{tr("Actions", "ایکشنز")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProfiles.slice((page - 1) * 20, page * 20).map((p) => {
                const userRoles = getUserRoles(p.id);
                const isOwner = p.id === APP_OWNER_ID;
                return (
                  <TableRow key={p.id} className={isOwner ? "bg-primary/5" : ""}>
                    <TableCell data-label="ID" className="font-mono text-xs cursor-pointer hover:text-primary" onClick={() => copyId(p.id)} title={tr("Click to copy", "کاپی کرنے کے لیے کلک کریں")}>{p.id.slice(0, 8)}…</TableCell>
                    <TableCell data-label={tr("Name", "نام")}>
                      <div className="flex items-center gap-1">
                        {p.full_name || "—"}
                        {isOwner && <span title="App Owner">👑</span>}
                      </div>
                    </TableCell>
                    <TableCell data-label={tr("Phone", "فون")}>{p.phone || "—"}</TableCell>
                    <TableCell data-label={tr("Roles", "رولز")}>
                      <div className="flex gap-1 flex-wrap">
                        {userRoles.map((r) => (
                          <Badge key={r} variant="outline" className={`text-xs ${isOwner && r === "admin" ? "border-primary bg-primary/10 font-bold" : ""}`}>
                            {isOwner && r === "admin" ? "🔒 " : ""}{r}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell data-label={tr("Actions", "ایکشنز")}>
                      <div className="flex gap-1 flex-wrap">
                        {userRoles.filter((r) => r !== "customer").map((r) => {
                          // Don't show delete button for app owner's admin role
                          if (isOwner && r === "admin") return (
                            <Badge key={r} className="h-6 text-xs px-2 bg-primary/20 text-primary border border-primary/30">
                              {tr("🔒 Secure", "🔒 محفوظ")}
                            </Badge>
                          );
                          // Secondary admins can't remove admin roles
                          if (r === "admin" && !isAppOwner) return (
                            <Badge key={r} className="h-6 text-xs px-2 bg-muted text-muted-foreground">
                              admin 🔒
                            </Badge>
                          );
                          return (
                            <Button key={r} size="sm" variant="destructive" className="h-6 text-xs px-2" onClick={() => removeRole(p.id, r)}>
                              {r} ❌
                            </Button>
                          );
                        })}
                        {/* Quick role buttons */}
                        {!userRoles.includes("restaurant_owner") && (
                          <Button size="sm" variant="outline" className="h-6 text-xs px-2" onClick={() => quickAddRole(p.id, "restaurant_owner")}>
                            {tr("🍽️ Restaurant Owner", "🍽️ ریسٹورنٹ اونر")}
                          </Button>
                        )}
                        {/* Category assignment for service managers */}
                        {userRoles.includes("service_manager") && (
                          <Button size="sm" variant="outline" className="h-6 text-xs px-2 border-primary text-primary" onClick={() => openCategoryDialog(p.id)}>
                            {tr("📂 Categories (", "📂 کیٹیگریز (")}{getUserManagerCategories(p.id).length})
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <AdminPagination page={page} count={filteredProfiles.length} onPage={setPage} />
        {/* Category Assignment Dialog */}
        <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{tr("Assign Service Manager Categories", "سروس مینیجر کیٹیگریز اسائن کریں")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-2 mt-2">
              {catDialogUser && (
                <p className="text-xs text-muted-foreground mb-3">
                  {tr("User:", "یوزر:")} {profiles.find(p => p.id === catDialogUser)?.full_name || catDialogUser.slice(0, 8)}
                </p>
              )}
              {allCategories.map((cat) => {
                const isAssigned = catDialogUser ? getUserManagerCategories(catDialogUser).includes(cat.id) : false;
                return (
                  <Button
                    key={cat.id}
                    variant={isAssigned ? "default" : "outline"}
                    className="w-full justify-between h-9 text-sm"
                    onClick={() => catDialogUser && toggleManagerCategory(catDialogUser, cat.id)}
                  >
                    {cat.name}
                    {isAssigned && <Check className="w-4 h-4" />}
                  </Button>
                );
              })}
              {allCategories.length === 0 && (
                <p className="text-center text-muted-foreground py-4">{tr("No service category found — create a category in Services tab first", "کوئی سروس کیٹیگری نہیں ملی — پہلے سروسز ٹیب میں کیٹیگری بنائیں")}</p>
              )}
            </div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

// ─── Haversine distance (km) ────────────────────
const haversineKm = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// ─── Orders ─────────────────────────────────────
const OrdersTab = ({ initialQuery = "" }: { initialQuery?: string }) => {
  const { isAdmin, permissions } = useAuth();
  const canDispatch = isAdmin || permissions.includes("dispatch");
  const canCancel = isAdmin || permissions.includes("support");
  const [query, setQuery] = useState(initialQuery);
  const [page, setPage] = useState(1);
  useEffect(() => { setQuery(initialQuery); setPage(1); }, [initialQuery]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [count, setCount] = useState(0);
  const [listError, setListError] = useState("");
  const request = useRef(0);
  const [orders, setOrders] = useState<any[]>([]);
  const [riders, setRiders] = useState<any[]>([]);
  const [riderProfiles, setRiderProfiles] = useState<any[]>([]);
  const [customerProfiles, setCustomerProfiles] = useState<any[]>([]);
  const [offers, setOffers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [cancelOrder, setCancelOrder] = useState<any>(null);
  const [deliveryOrder, setDeliveryOrder] = useState<any>(null);
  const [cancelNote, setCancelNote] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const { newOrderCount, triggerAlert, dismissAlert } = useNewOrderAlert();

  const fetchOrders = useCallback(async (showLoading = true) => {
    const seq = ++request.current;
    if (operationDates(from, to).invalid) { setLoading(false); return; }
    if (showLoading) setLoading(true);
    try {
      const term = safeOperationSearch(query);
      const extras: string[] = [];
      if (term) {
        const [rests, customers] = await Promise.all([
          supabase.from("restaurants").select("id").ilike("name", `%${term}%`).limit(200),
          supabase.from("profiles").select("id").or(`full_name.ilike.%${term}%,phone.ilike.%${term}%`).limit(200),
        ]);
        if (rests.error) throw rests.error;
        if (customers.error) throw customers.error;
        if (rests.data?.length) extras.push(`restaurant_id.in.(${rests.data.map(r => r.id).join(",")})`);
        if (customers.data?.length) extras.push(`customer_id.in.(${customers.data.map(r => r.id).join(",")})`);
      }
      let orderQuery = supabase.from("orders").select("*, order_items(*), restaurants(name, description, delivery_mode)", { count: "exact" });
      if (statusFilter === "open") orderQuery = orderQuery.not("status", "in", `(${FOOD_CLOSED_STATUSES.join(",")})`);
      if (statusFilter === "closed") orderQuery = orderQuery.in("status", FOOD_CLOSED_STATUSES);
      const [start, end] = operationRange(page);
      const [orderResult, riderResult, offerResult, roleResult] = await Promise.all([
        applyOperationFilters(orderQuery, from, to, query, ["receiver_name", "receiver_phone"], extras).order("created_at", { ascending: false }).order("id", { ascending: false }).range(start, end),
        supabase.from("riders").select("id, is_available, is_suspended, current_lat, current_lng, last_seen_at, location_updated_at"),
        (supabase as any).from("delivery_offers").select("id,order_id,order_kind,rider_id,status,expires_at,created_at").eq("order_kind", "food").order("created_at", { ascending: false }).limit(200),
        supabase.from("user_roles").select("user_id").eq("role", "rider"),
      ]);
      for (const result of [orderResult, riderResult, offerResult, roleResult]) if (result.error) throw result.error;
      const list = orderResult.data || [];
      const roleIds = new Set((roleResult.data || []).map(r => r.user_id));
      const allRiders = (riderResult.data || []).filter(r => roleIds.has(r.id));
      const customerIds = Array.from(new Set<string>(list.map((o: any) => o.customer_id).filter(Boolean)));
      const [riderNames, customerNames] = await Promise.all([
        allRiders.length ? supabase.from("profiles").select("id, full_name, phone").in("id", allRiders.map(r => r.id)) : Promise.resolve({ data: [], error: null }),
        customerIds.length ? supabase.from("profiles").select("id, full_name, phone").in("id", customerIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (riderNames.error) throw riderNames.error;
      if (customerNames.error) throw customerNames.error;
      if (seq !== request.current) return;
      setOrders(list); setCount(orderResult.count || 0); setOffers(offerResult.data || []);
      setRiders(allRiders); setRiderProfiles(riderNames.data || []); setCustomerProfiles(customerNames.data || []); setListError("");
      const last = Math.max(1, Math.ceil((orderResult.count || 0) / 20));
      if (page > last) setPage(last);
    } catch (error) { if (seq === request.current) setListError((error as Error).message); }
    finally { if (seq === request.current) setLoading(false); }
  }, [query, page, statusFilter, from, to]);

  useEffect(() => { const timer = window.setTimeout(() => void fetchOrders(), 300); return () => { clearTimeout(timer); request.current++; }; }, [fetchOrders]);

  // Realtime
  useEffect(() => {
    const channel = supabase
      .channel("admin-orders")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, (payload: any) => {
        const nw = payload.new || {};
        const old = payload.old || {};
        void fetchOrders(false);
        // Restaurant accepted an order and no rider is assigned yet → alert admin
        if (nw.status === "confirmed" && old.status !== "confirmed" && !nw.rider_id) {
          triggerAlert(tr("Restaurant accepted order — Assign rider!", "ریسٹورنٹ نے آرڈر قبول کر لیا — رائیڈر تفویض کریں!"));
          toast.info(tr("✅ Order accepted — Assign rider", "✅ آرڈر قبول ہوا — رائیڈر تفویض کریں"));
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "delivery_offers" }, async () => {
        const { data } = await (supabase as any)
          .from("delivery_offers")
          .select("id,order_id,order_kind,rider_id,status,expires_at,created_at")
          .eq("order_kind", "food")
          .order("created_at", { ascending: false })
          .limit(200);
        setOffers(data || []);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "riders" }, ({ new: rider }) => {
        setRiders(current => current.map(row => row.id === rider.id ? { ...row, ...rider } : row));
      })
      .subscribe();
    const fallback = window.setInterval(() => fetchOrders(false), 20000);
    return () => {
      window.clearInterval(fallback);
      supabase.removeChannel(channel);
    };
  }, [fetchOrders]);

  const updateStatus = async (order: any, status: string) => {
    if (["delivered", "completed", "cancelled"].includes(order.status)) {
      toast.error(tr("This order is closed — it cannot be reverted", "یہ آرڈر بند ہو چکا ہے — اسے واپس نہیں بدلا جا سکتا"));
      return;
    }
    if (status !== "cancelled") {
      toast.error(tr("Admin will only assign rider or emergency cancel; status will be managed by restaurant/rider", "ایڈمن صرف rider assign یا emergency cancel کرے گا؛ status ریسٹورنٹ/رائیڈر چلائیں گے"));
      return;
    }
    if (cancelling || !foodCancellationAvailable(order) || cancelNote.trim().length < 3) return;
    setCancelling(true);
    try {
      const { error } = await (supabase as any).rpc("staff_cancel_order", { _kind: "food", _order_id: order.id, _note: cancelNote.trim() });
      if (error) throw error;
      toast.success(tr("Order cancelled", "آرڈر منسوخ ہو گیا"));
      setCancelOrder(null);
      await fetchOrders();
    } catch (error) { toast.error((error as Error).message); }
    finally { setCancelling(false); }
  };

  const forceDeliver = async (order: any) => {
    setDeliveryOrder(order);
  };

  const assignRider = async (orderId: string, riderId: string) => {
    const { error } = await (supabase.rpc as any)("admin_offer_order_to_rider", { _kind: "food", _order_id: orderId, _rider_id: riderId, _delivery_fee: null });
    if (error) { toast.error(error.message); return; }
    toast.success(tr("Offer sent to rider — awaiting acceptance 🏍️", "رائیڈر کو آفر بھیج دی گئی — قبولیت کا انتظار ہے 🏍️"));
    fetchOrders();
  };

  const forceAssignRider = async (orderId: string, riderId: string) => {
    const { error } = await (supabase.rpc as any)("admin_force_assign_rider", { _kind: "food", _order_id: orderId, _rider_id: riderId });
    if (error) { toast.error(error.message); return; }
    toast.success(tr("Rider directly assigned ✅", "رائیڈر براہِ راست تفویض کر دیا گیا ✅"));
    fetchOrders();
  };

  const retryDispatch = async (orderId: string) => {
    const { error } = await (supabase.rpc as any)("retry_order_dispatch", { _kind: "food", _order_id: orderId });
    if (error) { toast.error(error.message); return; }
    toast.success(tr("New offer sent to nearest rider", "قریب ترین رائیڈر کو نئی آفر بھیج دی گئی"));
    fetchOrders();
  };

  const getRiderName = (riderId: string) => {
    const prof = riderProfiles.find(p => p.id === riderId);
    return prof?.full_name || riderId.slice(0, 8);
  };

  const getRiderPhone = (riderId: string) => {
    const prof = riderProfiles.find(p => p.id === riderId);
    return prof?.phone || "";
  };

  const customerOf = (o: any) => {
    const prof = customerProfiles.find(p => p.id === o.customer_id);
    return {
      name: o.receiver_name || prof?.full_name || tr("Customer", "کسٹمر"),
      phone: o.receiver_phone || prof?.phone || "",
    };
  };

  // Live offer info for an order (offer attempt count + pending rider)
  const offerInfo = (orderId: string) => {
    const list = offers.filter(f => f.order_id === orderId);
    const active = list.find(f => f.status === "offered" && new Date(f.expires_at).getTime() > Date.now());
    return { tries: list.length, active };
  };

  // Get nearest riders sorted by distance to order's delivery location
  const getNearestRiders = (order: any) => {
    const availableRiders = riders.filter(r => riderPresenceFresh(r) && r.current_lat != null && r.current_lng != null);
    if (!order.delivery_lat || !order.delivery_lng) return availableRiders.slice(0, 5);
    return availableRiders
      .map(r => ({
        ...r,
        distance: haversineKm(r.current_lat, r.current_lng, order.delivery_lat, order.delivery_lng),
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5);
  };

  const statusColor = (s: string) => {
    const map: Record<string, string> = { pending: "bg-warning text-warning-foreground", confirmed: "bg-primary text-primary-foreground", preparing: "bg-accent text-accent-foreground", delivering: "bg-primary text-primary-foreground", delivered: "bg-success text-success-foreground", cancelled: "bg-destructive text-destructive-foreground" };
    return map[s] || "bg-muted text-muted-foreground";
  };

  return (
    <Card>
      {deliveryOrder && <OperationConfirmDialog title={tr("Confirm delivery", "ڈیلیوری کی تصدیق")} onClose={() => setDeliveryOrder(null)} onConfirm={async note => {
        const { error } = await (supabase as any).rpc("staff_force_deliver", { _kind: "food", _order_id: deliveryOrder.id, _note: note });
        if (error) throw new Error(error.message);
        toast.success(tr("Marked as delivered", "ڈیلیور شدہ درج ہو گیا")); await fetchOrders(false);
      }} />}
      <NewOrderBanner count={newOrderCount} onDismiss={dismissAlert} label={tr("Order accepted — assign a rider!", "آرڈر قبول ہوا — رائیڈر تفویض کریں!")} />
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{tr("Orders", "آرڈرز")}</CardTitle>
        <Button variant="outline" size="sm" aria-label={tr("Refresh orders", "آرڈرز تازہ کریں")} onClick={() => fetchOrders(false)}><RefreshCw className="h-4 w-4" /></Button>
      </CardHeader>
      <CardContent>
        <AdminListTools query={query} onQuery={v => { setQuery(v); setPage(1); }} count={count} />
        <OperationsDateFilter from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); setPage(1); }} />
        {listError && <p role="alert" className="mb-3 text-sm text-destructive">{listError}</p>}
        <div className="mb-2 flex gap-1">{[["all", tr("All", "سب")], ["open", tr("Open", "جاری")], ["closed", tr("Closed", "بند")]].map(([value, label]) => <Button key={value} size="sm" variant={statusFilter === value ? "default" : "outline"} onClick={() => { setStatusFilter(value); setPage(1); }}>{label}</Button>)}</div>
        {loading ? <p className="text-muted-foreground">{tr("Loading...", "لوڈ ہو رہا ہے...")}</p> : (
          <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {orders.length === 0 && <p className="text-center text-muted-foreground py-8">{tr("No orders", "کوئی آرڈر نہیں")}</p>}
            {orders.map((o) => {
              const deliveryMode = o.restaurants?.delivery_mode || "platform";
              const nearestRiders = getNearestRiders(o);
              const isClosed = ["delivered", "completed", "cancelled", "returned_to_store"].includes(o.status);
              const needsRider = deliveryMode !== "self" && ["confirmed", "preparing", "delivering"].includes(o.status) && !o.rider_id;
              const cust = customerOf(o);
              const dispatch = offerInfo(o.id);
              return (
                <div key={o.id} className="min-w-0 rounded-lg border px-3 py-3 space-y-2">
                  <p className="truncate text-sm font-semibold">{o.restaurants?.name || tr("Restaurant", "ریسٹورنٹ")}</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] text-muted-foreground">#{o.id.slice(0, 8)}</span>
                    <span className="font-bold text-xs">Rs {o.total_amount}</span>
                    <Badge className={`${statusColor(o.status)} h-5 px-1.5 text-[10px]`}>{o.status === "confirmed" ? tr("Accepted", "قبول شدہ") : o.status}</Badge>
                    {canDispatch && needsRider && (dispatch.active
                      ? <Badge className="h-5 bg-warning px-1.5 text-[10px] text-warning-foreground">{tr("Offer sent (", "آفر بھیجی (")}{dispatch.tries}/3) — {getRiderName(dispatch.active.rider_id)}</Badge>
                      : <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">{dispatch.tries >= 3 || o.dispatch_state === "stuck" ? tr("Rider needed (Assign manually)", "رائیڈر درکار (خود تفویض کریں)") : tr("Finding rider", "رائیڈر تلاش جاری")}</Badge>)}
                    <span className="text-[10px] font-bold">{cust.name}{cust.phone ? ` · ${cust.phone}` : ""}</span>
                    {o.rider_id && <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">{getRiderName(o.rider_id)}</Badge>}
                    {deliveryMode === "self" && <Badge variant="outline" className="h-5 px-1.5 text-[10px]">{tr("Self delivery", "خود ڈلیوری")}</Badge>}
                     <span className="text-[10px] text-muted-foreground">{new Date(o.created_at).toLocaleDateString("en-GB")}</span>
                    {canCancel && !isClosed && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive" onClick={() => { setCancelNote(""); setCancelOrder(o); }}>{tr("Cancel order", "آرڈر منسوخ کریں")}</Button>}
                    {canDispatch && needsRider && (
                      <Button size="sm" className="h-6 px-2 text-[11px]" onClick={() => setExpandedOrder(o.id)}>{tr("Manual assign", "دستی تفویض")}</Button>
                    )}
                    <Button variant="ghost" size="sm" className="ms-auto h-7 text-[11px] text-primary" onClick={() => setExpandedOrder(expandedOrder === o.id ? null : o.id)}>
                      {expandedOrder === o.id ? tr("Closed ▲", "بند ▲") : `${tr("Details (", "تفصیل (")}${o.order_items?.length || 0}) ▼`}
                    </Button>
                  </div>

                  {expandedOrder === o.id && (
                    <div className="space-y-1.5">
                      {o.order_items?.length > 0 && (
                        <div className="rounded-md bg-secondary/30 p-2 space-y-0.5">
                          {o.order_items.map((item: any) => (
                            <div key={item.id} className="flex justify-between text-[11px]">
                              <span>{item.name} × {item.quantity}</span>
                              <span className="font-bold">Rs {item.price * item.quantity}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="grid gap-0.5 text-[11px] text-muted-foreground">
                        <p>🏪 {o.restaurants?.name || tr("Restaurant", "ریسٹورنٹ")} · {o.payment_method}</p>
                        <p>
                          👤 {cust.name}
                          {cust.phone && <> · <a className="text-primary underline" href={`tel:${cust.phone}`}>📞 {cust.phone}</a></>}
                        </p>
                        {o.delivery_address && <p>📍 {o.delivery_address}</p>}
                        {o.rider_id && <p>🏍️ {getRiderName(o.rider_id)}{getRiderPhone(o.rider_id) && ` · 📞 ${getRiderPhone(o.rider_id)}`}</p>}
                      </div>

                      {canDispatch && needsRider && (
                        <div className="rounded-md bg-secondary/20 p-2 space-y-1">
                          <p className="text-[11px] font-bold">{tr("🏍️ Manual Dispatch (no 20/40/40 wait needed):", "🏍️ دستی تفویض (20/40/40 کا انتظار ضروری نہیں):")}</p>
                          {(nearestRiders.length > 0 ? nearestRiders : riders.filter((r: any) => !r.is_suspended)).map((r: any) => (
                            <div key={r.id} className="flex items-center justify-between gap-1.5 rounded-md border bg-background px-2 py-1">
                              <p className="min-w-0 truncate text-[11px]">
                                <span className="font-bold">{getRiderName(r.id)}</span>
                                {r.distance != null ? ` · ${r.distance.toFixed(1)} km` : ""}
                                {!r.is_available && <span className="text-muted-foreground"> {tr("· Offline", "· آف لائن")}</span>}
                              </p>
                              <div className="flex shrink-0 gap-1">
                                {r.is_available && (
                                  <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => assignRider(o.id, r.id)}>{tr("Offer", "آفر")}</Button>
                                )}
                                <Button size="sm" className="h-6 px-2 text-[11px]" onClick={() => forceAssignRider(o.id, r.id)}>{tr("Live", "براہِ راست")}</Button>
                              </div>
                            </div>
                          ))}
                          {riders.length === 0 && <p className="text-[11px] text-muted-foreground">{tr("No riders available", "کوئی رائیڈر موجود نہیں")}</p>}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5">
                        {canDispatch && !isClosed && !o.rider_id && o.dispatch_state === "stuck" && (
                          <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => retryDispatch(o.id)}>{tr("Redispatch", "دوبارہ ڈسپیچ")}</Button>
                        )}
                        {!isClosed && Date.now() - new Date(o.created_at).getTime() > 2 * 60 * 60 * 1000 && <Badge variant="destructive" className="h-6 text-[10px]">{tr("⚠️ Over 2 hours", "⚠️ 2 گھنٹے سے زائد")}</Badge>}
                        {canDispatch && !isClosed && o.picked_up_at && o.delivery_stage !== "return_pending" && (
                          <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => forceDeliver(o)}>{tr("Mark delivered", "ڈیلیور ہو گیا")}</Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

              );
            })}
          </div>
        )}
        <AdminPagination page={page} count={count} onPage={setPage} />
        <Dialog open={!!cancelOrder} onOpenChange={open => { if (!open && !cancelling) setCancelOrder(null); }}>
          <DialogContent className="max-w-md w-[calc(100%-2rem)]" dir="rtl" aria-describedby={undefined}>
            <DialogHeader><DialogTitle>{tr("Cancel order", "آرڈر منسوخ کریں")} #{cancelOrder?.id.slice(0, 8)}</DialogTitle></DialogHeader>
            {cancelOrder && foodCancellationAvailable(cancelOrder) ? <>
              <label htmlFor="food-cancel-note" className="text-sm">{tr("Cancellation reason", "منسوخی کی وجہ")}</label>
              <Input id="food-cancel-note" maxLength={1000} value={cancelNote} onChange={event => setCancelNote(event.target.value)} disabled={cancelling} />
              <Button variant="destructive" disabled={cancelling || cancelNote.trim().length < 3} onClick={() => void updateStatus(cancelOrder, "cancelled")}>{cancelling ? tr("Cancelling…", "منسوخ ہو رہا ہے…") : tr("Confirm cancellation", "منسوخی کی تصدیق")}</Button>
            </> : <p role="alert" className="text-sm text-muted-foreground">{tr("This order is in delivery or return resolution. Direct cancellation is blocked to protect the food, rider and payment records. Rider removal/replacement is not available yet.", "یہ آرڈر ڈیلیوری یا واپسی کے مرحلے میں ہے۔ کھانے، رائیڈر اور حساب کی حفاظت کے لیے براہِ راست منسوخی بند ہے۔ رائیڈر ہٹانے یا تبدیل کرنے کی سہولت ابھی دستیاب نہیں۔")}</p>}
            <Button variant="outline" disabled={cancelling} onClick={() => setCancelOrder(null)}>{tr("Back", "واپس")}</Button>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

// ─── Restaurants ────────────────────────────────
const RestaurantsTab = ({ initialQuery = "" }: { initialQuery?: string }) => {
  const { isAdmin } = useAuth();
  const [query, setQuery] = useState(initialQuery);
  const [page, setPage] = useState(1);
  useEffect(() => { setQuery(initialQuery); setPage(1); }, [initialQuery]);
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [allProfiles, setAllProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingOwner, setEditingOwner] = useState<string | null>(null);
  const [ownerInput, setOwnerInput] = useState("");

  const restRequest = useRef(0);
  const fetchRests = async (showLoading = false) => {
    const seq = ++restRequest.current;
    if (showLoading) setLoading(true);
    const [rests, profs] = await Promise.all([
      supabase.from("restaurants").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("id, full_name"),
    ]);
    if (seq !== restRequest.current) return;
    if (rests.error || profs.error) toast.error(tr("Could not refresh; existing records retained", "تازہ معلومات نہیں آئیں؛ موجودہ ریکارڈ محفوظ ہیں"));
    else { setRestaurants(rests.data || []); setAllProfiles(profs.data || []); }
    setLoading(false);
  };

  useEffect(() => { void fetchRests(true); return () => { restRequest.current++; }; }, []);

  const getOwnerName = (ownerId: string) => allProfiles.find((p) => p.id === ownerId)?.full_name || ownerId.slice(0, 8);

  const toggleActive = async (id: string, current: boolean) => {
    const { error } = await supabase.from("restaurants").update({ is_active: !current, busy_until: null }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(tr("Updated", "اپڈیٹ ہو گیا"));
    fetchRests();
  };

  const temporarilyClose = async (id: string, duration: "hour" | "today" | "custom") => {
    const until = new Date();
    if (duration === "hour") until.setHours(until.getHours() + 1);
    else if (duration === "today") until.setHours(23, 59, 59, 999);
    else {
      const value = window.prompt(tr("Enter closure end time (e.g. 2026-09-11T18:30)", "بندش ختم ہونے کا وقت درج کریں (مثال: 2026-09-11T18:30)"));
      if (!value) return;
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime()) || parsed <= new Date()) { toast.error(tr("Enter a valid future time", "درست آئندہ وقت درج کریں")); return; }
      until.setTime(parsed.getTime());
    }
    const { error } = await supabase.from("restaurants").update({ busy_until: until.toISOString() }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(tr("Restaurant temporarily closed", "ریسٹورنٹ عارضی طور پر بند کر دیا گیا"));
    fetchRests();
  };

  const restoreRestaurant = async (id: string) => {
    const { error } = await supabase.from("restaurants").update({ is_active: true, busy_until: null }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(tr("Restaurant reopened", "ریسٹورنٹ دوبارہ کھول دیا گیا"));
    fetchRests();
  };

  const changeOwner = async (restId: string) => {
    if (!ownerInput.trim()) return;
    const matchedProfile = allProfiles.find((p) => p.id === ownerInput);
    if (!matchedProfile) { toast.error(tr("User not found", "یوزر نہیں ملا")); return; }
    // Auto-assign restaurant_owner role
    await supabase.from("user_roles").upsert({ user_id: matchedProfile.id, role: "restaurant_owner" as any }, { onConflict: "user_id,role" });
    const { error } = await supabase.from("restaurants").update({ owner_id: matchedProfile.id }).eq("id", restId);
    if (error) { toast.error(error.message); return; }
    toast.success(`${tr("Change Owner →", "اونر تبدیل →")} ${matchedProfile.full_name || matchedProfile.id.slice(0, 8)}`);
    setEditingOwner(null);
    setOwnerInput("");
    fetchRests();
  };

  const deleteRestaurant = async (id: string) => {
    if (!window.confirm(tr("Are you sure you want to delete this restaurant?", "کیا آپ واقعی یہ ریسٹورنٹ حذف کرنا چاہتے ہیں؟"))) return;
    const { error } = await supabase.from("restaurants").delete().eq("id", id);
    if (error) {
      if (error.code === "23503") {
        toast.error(tr("Cannot delete this restaurant because it has linked orders", "یہ ریسٹورنٹ حذف نہیں ہو سکتا کیونکہ اس سے آرڈرز منسلک ہیں"));
      } else {
        toast.error(error.message);
      }
      return;
    }
    toast.success(tr("Deleted", "حذف ہو گیا"));
    fetchRests();
  };

  const filteredRestaurants = restaurants.filter(r => `${r.id} ${r.name} ${getOwnerName(r.owner_id)}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{tr("Restaurants", "ریسٹورنٹس")}</CardTitle>
        <Button variant="outline" size="sm" onClick={() => void fetchRests()}><RefreshCw className="h-4 w-4" /></Button>
      </CardHeader>
      <CardContent>
        <AdminListTools query={query} onQuery={v => { setQuery(v); setPage(1); }} count={filteredRestaurants.length} />
        {loading ? <p className="text-muted-foreground">{tr("Loading...", "لوڈ ہو رہا ہے...")}</p> : (
          <Table className="admin-mobile-table">
            <TableHeader>
              <TableRow>
                <TableHead>{tr("Name", "نام")}</TableHead>
                <TableHead>{tr("Owner", "اونر")}</TableHead>
                <TableHead>{tr("Rating", "ریٹنگ")}</TableHead>
                <TableHead>{tr("Active", "ایکٹو")}</TableHead>
                <TableHead>{tr("Actions", "ایکشنز")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRestaurants.slice((page - 1) * 20, page * 20).map((r) => (
                <TableRow key={r.id}>
                  <TableCell data-label={tr("Name", "نام")} className="font-medium">{r.name}</TableCell>
                  <TableCell data-label={tr("Owner", "اونر")}>
                    {editingOwner === r.id ? (
                      <div className="flex items-center gap-1">
                        <select className="border rounded p-1 bg-background text-foreground text-xs max-w-[140px]" value={ownerInput} onChange={(e) => setOwnerInput(e.target.value)}>
                          <option value="">{tr("Select user", "یوزر منتخب کریں")}</option>
                          {allProfiles.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.id.slice(0, 8)}</option>)}
                        </select>
                        <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => changeOwner(r.id)}><Check className="h-3 w-3" /></Button>
                        <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => setEditingOwner(null)}><X className="h-3 w-3" /></Button>
                      </div>
                    ) : (
                      <span className="cursor-pointer hover:text-primary text-xs" onClick={() => { if (isAdmin) { setEditingOwner(r.id); setOwnerInput(r.owner_id); } }}>
                        {getOwnerName(r.owner_id)} <Pencil className="inline h-3 w-3 ml-1 text-muted-foreground" />
                      </span>
                    )}
                  </TableCell>
                  <TableCell data-label={tr("Rating", "ریٹنگ")}>⭐ {r.rating}</TableCell>
                  <TableCell data-label={tr("Active", "ایکٹو")}>
                    <Badge className={!r.is_active || (r.busy_until && new Date(r.busy_until) > new Date()) ? "bg-destructive text-destructive-foreground" : "bg-success text-success-foreground"}>
                      {!r.is_active ? tr("Inactive", "غیر فعال") : r.busy_until && new Date(r.busy_until) > new Date() ? `${tr("Temporarily Closed:", "عارضی بند:")} ${new Date(r.busy_until).toLocaleTimeString("ur-PK", { hour: "numeric", minute: "2-digit" })}` : tr("Open", "کھلا")}
                    </Badge>
                  </TableCell>
                  <TableCell data-label={tr("Actions", "ایکشنز")} className="flex flex-wrap items-center gap-1.5">
                    <RestaurantManageDialog restaurantId={r.id} name={r.name} onChanged={fetchRests} />
                    <BusinessLocationDialog business={r} kind="restaurant" onChanged={fetchRests} />
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => toggleActive(r.id, r.is_active)}>
                      {r.is_active ? <><Ban className="me-1 h-3 w-3" />{tr("Inactive", "غیر فعال")}</> : <><RotateCcw className="me-1 h-3 w-3" />{tr("Active", "فعال")}</>}
                    </Button>
                    {r.busy_until && new Date(r.busy_until) > new Date() && <Button size="sm" className="h-7 text-xs" onClick={() => restoreRestaurant(r.id)}>{tr("Open Now", "ابھی کھولیں")}</Button>}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" aria-label={tr("More actions", "مزید")}><MoreHorizontal className="h-3.5 w-3.5" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        {r.is_active && !(r.busy_until && new Date(r.busy_until) > new Date()) && (<>
                          <DropdownMenuItem onSelect={() => temporarilyClose(r.id, "hour")}><Clock3 className="me-2 h-3.5 w-3.5" />{tr("Close for 1 hour", "1 گھنٹہ بند")}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => temporarilyClose(r.id, "today")}><Clock3 className="me-2 h-3.5 w-3.5" />{tr("Close for today", "آج کے لیے بند")}</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => temporarilyClose(r.id, "custom")}><Clock3 className="me-2 h-3.5 w-3.5" />{tr("Close until time…", "وقت چن کر بند")}</DropdownMenuItem>
                        </>)}
                        {isAdmin && <><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive" onSelect={() => deleteRestaurant(r.id)}><Trash2 className="me-2 h-3.5 w-3.5" />{tr("Delete", "حذف کریں")}</DropdownMenuItem></>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
              {restaurants.length === 0 && <TableRow><TableCell data-label={tr("Name", "نام")} colSpan={5} className="text-center text-muted-foreground">{tr("No Restaurants", "کوئی ریسٹورنٹ نہیں")}</TableCell></TableRow>}
            </TableBody>
          </Table>
        )}
        <AdminPagination page={page} count={filteredRestaurants.length} onPage={setPage} />
      </CardContent>
    </Card>
  );
};

// ─── Riders ─────────────────────────────────────
const RidersTab = ({ onPay }: { onPay: (id: string) => void }) => {
  const { isAdmin, permissions } = useAuth();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [riders, setRiders] = useState<any[]>([]);
  const [riderProfiles, setRiderProfiles] = useState<any[]>([]);
  const [riderRoleIds, setRiderRoleIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [riderCities, setRiderCities] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => { supabase.from("cities").select("id,name").order("name").then(({ data }) => setRiderCities(data || [])); }, []);
  const setRiderCity = async (riderId: string, cityId: string) => {
    setWorkingId(riderId);
    const { error } = await supabase.from("riders").update({ city_id: cityId } as any).eq("id", riderId);
    setWorkingId(null);
    if (error) { toast.error(error.message); return; }
    setRiders(current => current.map(row => row.id === riderId ? { ...row, city_id: cityId } : row));
    toast.success(tr("Rider's city saved", "رائیڈر کا شہر محفوظ ہو گیا"));
  };

  const fetchRiders = async () => {
    setLoading(true);
    const [{ data }, { data: roles }] = await Promise.all([
      supabase.from("riders").select("*"),
      supabase.from("user_roles").select("user_id").eq("role", "rider"),
    ]);
    setRiders(data || []);
    setRiderRoleIds(new Set((roles || []).map((role) => role.user_id)));
    // Get profiles for rider names
    if (data?.length) {
      const ids = data.map((r) => r.id);
      const { data: profs } = await supabase.from("profiles").select("id, full_name, phone").in("id", ids);
      setRiderProfiles(profs || []);
    }
    setLoading(false);
  };

  useEffect(() => { fetchRiders(); }, []);

  useEffect(() => {
    const channel = supabase.channel(`admin-rider-locations-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "riders" }, ({ new: rider }) => {
        setRiders(current => current.map(row => row.id === rider.id ? { ...row, ...rider } : row));
      }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, []);

  const getProfile = (id: string) => riderProfiles.find((p) => p.id === id);

  const setRiderState = async (riderId: string, action: "online" | "offline" | "suspend" | "restore" | "remove_role") => {
    let reason: string | null = null;
    if (action === "suspend" || action === "remove_role") {
      reason = window.prompt(action === "suspend" ? tr("Suspension reason (optional)", "معطلی کی وجہ (اختیاری)") : tr("Reason for removing rider role (optional)", "رائیڈر رول ہٹانے کی وجہ (اختیاری)"));
      if (reason === null) return;
    }
    if (action === "remove_role" && !window.confirm(tr("Remove rider role? Past orders and records will be kept.", "رائیڈر رول ہٹا دیا جائے؟ سابقہ آرڈرز اور حساب محفوظ رہیں گے۔"))) return;
    setWorkingId(riderId);
    const { error } = await (supabase.rpc as any)("admin_set_rider_state", { _rider_id: riderId, _action: action, _reason: reason });
    setWorkingId(null);
    if (error) { toast.error(error.message); return; }
    toast.success(action === "remove_role" ? tr("Rider role safely removed", "رائیڈر رول محفوظ طریقے سے ہٹا دیا گیا") : tr("Rider status updated", "رائیڈر کی حالت اپڈیٹ ہو گئی"));
    fetchRiders();
  };

  const filteredRiders = riders.filter(r => `${r.id} ${getProfile(r.id)?.full_name || ""} ${getProfile(r.id)?.phone || ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const detailRider = riders.find(r => r.id === detailId) || null;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{tr("Riders", "رائیڈرز")}</CardTitle>
        <Button variant="outline" size="sm" onClick={fetchRiders}><RefreshCw className="h-4 w-4" /></Button>
      </CardHeader>
      <div className="px-6"><RiderCityRequests riderName={id => getProfile(id)?.full_name || ""} /></div>
      <CardContent>
        <AdminListTools query={query} onQuery={v => { setQuery(v); setPage(1); }} count={filteredRiders.length} />
        {loading ? <p className="text-muted-foreground">{tr("Loading...", "لوڈ ہو رہا ہے...")}</p> : (
          <Table className="admin-mobile-table">
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>{tr("Name", "نام")}</TableHead>
                <TableHead>{tr("Phone", "فون")}</TableHead>
                <TableHead>{tr("Available", "دستیاب")}</TableHead>
                <TableHead>{tr("Preparing", "تیاری")}</TableHead>
                <TableHead>{tr("Wallet", "والٹ")}</TableHead>
                <TableHead>{tr("Total Earnings", "کل آمدنی")}</TableHead>
                <TableHead>{tr("Actions", "ایکشنز")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRiders.slice((page - 1) * 20, page * 20).map((r) => {
                const prof = getProfile(r.id);
                const hasRole = riderRoleIds.has(r.id);
                const hasGps = r.current_lat != null && r.current_lng != null;
                return (
                  <TableRow key={r.id}>
                    <TableCell data-label="ID" className="font-mono text-xs">{r.id.slice(0, 8)}</TableCell>
                    <TableCell data-label={tr("Name", "نام")}><Button variant="link" size="sm" className="h-auto p-0" onClick={() => setDetailId(r.id)}>{prof?.full_name || "—"}</Button></TableCell>
                    <TableCell data-label={tr("Phone", "فون")}>{prof?.phone || "—"}</TableCell>
                    <TableCell data-label={tr("Available", "دستیاب")}>
                      <Badge className={r.is_suspended ? "bg-destructive text-destructive-foreground" : r.is_available && hasRole ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}>
                        {!hasRole ? tr("Role removed", "رول ہٹا ہوا") : r.is_suspended ? tr("Suspended", "معطل") : r.is_available ? tr("Online", "آن لائن") : tr("Offline", "آف لائن")}
                      </Badge>
                    </TableCell>
                    <TableCell data-label={tr("Preparing", "تیاری")} className="text-xs"><div className="flex min-w-[140px] flex-col gap-1"><span>{hasGps ? "GPS ✓" : tr("GPS Required", "GPS درکار")}</span><select aria-label={tr("Rider's City", "رائیڈر کا شہر")} disabled={workingId === r.id} value={r.city_id || ""} onChange={e => e.target.value && void setRiderCity(r.id, e.target.value)} className={`h-7 rounded-md border bg-background px-1 text-[11px] ${r.city_id ? "" : "border-destructive text-destructive"}`}><option value="">{tr("Select City", "شہر منتخب کریں")}</option>{riderCities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div></TableCell>
                    <TableCell data-label={tr("Wallet", "والٹ")}>Rs {r.wallet_balance}</TableCell>
                    <TableCell data-label={tr("Total Earnings", "کل آمدنی")}>Rs {r.total_earnings}</TableCell>
                    <TableCell data-label={tr("Actions", "ایکشنز")}>
                      <div className="flex min-w-[210px] flex-wrap gap-1">
                        <Button size="sm" variant="outline" onClick={() => setDetailId(r.id)}>{tr("Details", "تفصیل")}</Button>
                        {hasRole && !r.is_suspended && <Button size="sm" variant="outline" disabled={workingId === r.id} className="h-7 text-[11px]" onClick={() => setRiderState(r.id, r.is_available ? "offline" : "online")}>{r.is_available ? tr("Offline", "آف لائن") : tr("Online", "آن لائن")}</Button>}
                        {hasRole && !r.is_suspended && <Button size="sm" variant="outline" disabled={workingId === r.id} className="h-7 text-[11px] text-destructive" onClick={() => setRiderState(r.id, "suspend")}>{tr("Suspend", "معطل کریں")}</Button>}
                        {hasRole && r.is_suspended && <Button size="sm" variant="outline" disabled={workingId === r.id} className="h-7 text-[11px]" onClick={() => setRiderState(r.id, "restore")}>{tr("Restore", "بحال کریں")}</Button>}
                        {isAdmin && hasRole && <Button size="sm" variant="destructive" disabled={workingId === r.id} className="h-7 text-[11px]" onClick={() => setRiderState(r.id, "remove_role")}>{tr("Remove Role", "رول ہٹائیں")}</Button>}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {riders.length === 0 && <TableRow><TableCell data-label="ID" colSpan={8} className="text-center text-muted-foreground">{tr("No riders", "کوئی رائیڈر نہیں")}</TableCell></TableRow>}
            </TableBody>
          </Table>
        )}
        <AdminPagination page={page} count={filteredRiders.length} onPage={setPage} />
        <RiderDetailsDialog rider={detailRider} name={getProfile(detailId || "")?.full_name || ""} phone={getProfile(detailId || "")?.phone || ""} city={riderCities.find(c => c.id === detailRider?.city_id)?.name || ""} onClose={() => setDetailId(null)} onPay={isAdmin || permissions.includes("finance") ? onPay : undefined} />
      </CardContent>
    </Card>
  );
};

// ─── Cities ─────────────────────────────────────
const CitiesTab = () => {
  const [cities, setCities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [newFee, setNewFee] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFee, setEditFee] = useState("");

  const fetchCities = async () => {
    setLoading(true);
    const { data } = await supabase.from("cities").select("*").order("name");
    setCities(data || []);
    setLoading(false);
  };

  useEffect(() => { fetchCities(); }, []);

  const addCity = async () => {
    if (!newName.trim()) return;
    const { error } = await supabase.from("cities").insert({ name: newName, delivery_fee: Number(newFee) || 0 });
    if (error) { toast.error(error.message); return; }
    toast.success(tr("City added", "شہر شامل ہو گیا"));
    setNewName("");
    setNewFee("");
    fetchCities();
  };

  const updateFee = async (id: string) => {
    const fee = Number(editFee);
    if (isNaN(fee) || fee < 0) { toast.error(tr("Enter a valid fee", "درست فیس درج کریں")); return; }
    const { error } = await supabase.from("cities").update({ delivery_fee: fee }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(tr("Delivery fee updated ✅", "ڈلیوری فیس اپڈیٹ ہو گئی ✅"));
    setEditingId(null);
    fetchCities();
  };

  const startEdit = (city: any) => {
    setEditingId(city.id);
    setEditFee(String(city.delivery_fee || 0));
  };

  const deleteCity = async (id: string) => {
    if (!window.confirm(tr("Are you sure you want to delete this city?", "کیا آپ واقعی یہ شہر حذف کرنا چاہتے ہیں؟"))) return;
    const { error } = await supabase.from("cities").delete().eq("id", id);
    if (error) {
      if (error.code === "23503") {
        toast.error(tr("Cannot delete this city because it has linked orders or restaurants", "یہ شہر حذف نہیں ہو سکتا کیونکہ اس سے آرڈرز یا ریسٹورنٹس منسلک ہیں"));
      } else {
        toast.error(error.message);
      }
      return;
    }
    toast.success(tr("City deleted", "شہر حذف ہو گیا"));
    fetchCities();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr("City", "شہر")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input placeholder={tr("City name", "شہر کا نام")} value={newName} onChange={(e) => setNewName(e.target.value)} />
          <Input placeholder={tr("Delivery Fee", "ڈلیوری فیس")} type="number" value={newFee} onChange={(e) => setNewFee(e.target.value)} className="max-w-[120px]" />
          <Button onClick={addCity}><Plus className="h-4 w-4 mr-1" /> {tr("Add", "شامل")}</Button>
        </div>
        {loading ? <p className="text-muted-foreground">{tr("Loading...", "لوڈ ہو رہا ہے...")}</p> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr("City", "شہر")}</TableHead>
                <TableHead>{tr("Delivery Fee", "ڈلیوری فیس")}</TableHead>
                <TableHead>{tr("Actions", "ایکشنز")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cities.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>{c.name}</TableCell>
                  <TableCell>
                    {editingId === c.id ? (
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          value={editFee}
                          onChange={(e) => setEditFee(e.target.value)}
                          className="h-7 w-24 text-sm"
                          autoFocus
                          onKeyDown={(e) => e.key === "Enter" && updateFee(c.id)}
                        />
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => updateFee(c.id)}>
                          <Check className="h-3 w-3 text-green-600" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setEditingId(null)}>
                          <X className="h-3 w-3 text-destructive" />
                        </Button>
                      </div>
                    ) : (
                      <span className="cursor-pointer hover:text-primary" onClick={() => startEdit(c)}>
                        Rs {c.delivery_fee} <Pencil className="inline h-3 w-3 ml-1 text-muted-foreground" />
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={() => deleteCity(c.id)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {cities.length === 0 && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">{tr("No cities", "کوئی شہر نہیں")}</TableCell></TableRow>}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
};

export default AdminDashboard;
