import { User, LogOut, Shield, Store, Bike, Menu, X, Headphones, Wrench, ClipboardList } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import LocationPill from "@/components/location/LocationPill";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import NotificationBell from "@/components/common/NotificationBell";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { saveMode, type AppMode } from "@/lib/appMode";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";

const Navbar = () => {
  const { user, isAdmin, isRestaurantOwner, isRider, isSupport, isMechanic, isServiceManager, isStaff, signOut } = useAuth();
  const navigate = useNavigate();
  const { t, lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 120 || y < last - 8) root.dataset.navHidden = "false";
      else if (y > last + 8) root.dataset.navHidden = "true";
      if (Math.abs(y - last) > 8) last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); delete root.dataset.navHidden; };
  }, []);

  const hasRoles = isStaff || isAdmin || isRestaurantOwner || isRider || isSupport || isMechanic || isServiceManager;

  return (
    <nav aria-label="Easy Life" className="app-navbar sticky top-0 z-50 isolate pt-[env(safe-area-inset-top)] shadow-soft">
      <div className="container mx-auto flex min-h-14 min-w-0 items-center justify-between gap-1 px-3 sm:min-h-16 sm:px-4">
        {/* Logo */}
        <Button variant="ghost" aria-label="Easy Life" className="group h-auto shrink-0 gap-2 p-0 text-primary-foreground hover:text-primary-foreground hover:bg-transparent" onClick={() => navigate("/")}>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-primary-foreground/15 flex items-center justify-center transition-transform group-hover:scale-105">
            <span className="text-primary-foreground font-extrabold text-base sm:text-lg">EL</span>
          </div>
          <span className="hidden text-lg sm:inline sm:text-xl font-extrabold text-primary-foreground">
            Easy<span className="text-primary-foreground/80">Life</span>
          </span>
        </Button>

        <LocationPill className="mx-2 flex-1 justify-center sm:flex-none" />

        {/* Desktop role links */}
        <div className="hidden xl:flex items-center gap-2">
          {(isAdmin || isStaff) && (
            <Button variant="ghost"
              onClick={() => navigate("/admin")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground transition-colors"
            >
              <Shield className="w-3.5 h-3.5" /> {t("role.admin")}
            </Button>
          )}
          {isRestaurantOwner && (
            <Button variant="ghost"
              onClick={() => navigate("/restaurant-dashboard")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground transition-colors"
            >
              <Store className="w-3.5 h-3.5" /> {t("role.restaurant")}
            </Button>
          )}
          {isRider && (
            <Button variant="ghost"
              onClick={() => navigate("/rider-dashboard")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground transition-colors"
            >
              <Bike className="w-3.5 h-3.5" /> {t("role.rider")}
            </Button>
          )}
          {isSupport && (
            <Button variant="ghost"
              onClick={() => navigate("/support-dashboard")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground transition-colors"
            >
              <Headphones className="w-3.5 h-3.5" /> {t("role.support")}
            </Button>
          )}
          {isMechanic && (
            <Button variant="ghost"
              onClick={() => navigate("/mechanic-dashboard")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground transition-colors"
            >
              <Wrench className="w-3.5 h-3.5" /> {t("role.mechanic")}
            </Button>
          )}
          {isServiceManager && (
            <Button variant="ghost"
              onClick={() => navigate("/service-manager")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground transition-colors"
            >
              <ClipboardList className="w-3.5 h-3.5" /> {t("role.serviceManager")}
            </Button>
          )}
        </div>

        {/* Right side actions */}
        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageSwitcher tone="light" />
          {user && <NotificationBell />}
          {user ? (
            <>

              {/* Mobile menu for roles + logout */}
              <div className="xl:hidden relative">
                {hasRoles ? (
                  <Popover open={menuOpen} onOpenChange={setMenuOpen}>
                    <PopoverTrigger asChild>
                    <Button variant="ghost"
                      className="h-10 w-10 p-2 rounded-lg text-primary-foreground hover:text-primary-foreground hover:bg-primary-foreground/20 transition-colors"
                      aria-label={L("Menu", "مینو")}
                    >
                      {menuOpen ? <X className="w-5 h-5 text-primary-foreground" /> : <Menu className="w-5 h-5 text-primary-foreground" />}
                    </Button>
                    </PopoverTrigger>
                    {menuOpen && (() => {
                      const go = (path: string, mode?: AppMode) => {
                        if (mode) saveMode(mode);
                        navigate(path);
                        setMenuOpen(false);
                      };
                      const items = [
                        { show: true, label: L("Customer", "کسٹمر"), icon: User, path: "/", mode: "customer" as AppMode },
                        { show: isRider, label: t("role.rider"), icon: Bike, path: "/rider-dashboard", mode: "rider" as AppMode },
                        { show: isRestaurantOwner, label: L("Shop", "دکان"), icon: Store, path: "/restaurant-dashboard", mode: "restaurant" as AppMode },
                        { show: isAdmin || isStaff, label: t("role.admin"), icon: Shield, path: "/admin" },
                        { show: isSupport, label: t("role.support"), icon: Headphones, path: "/support-dashboard" },
                        { show: isMechanic, label: t("role.mechanic"), icon: Wrench, path: "/mechanic-dashboard" },
                        { show: isServiceManager, label: t("role.serviceManager"), icon: ClipboardList, path: "/service-manager" },
                      ].filter((i) => i.show);
                      return (
                        <>
                          <PopoverContent dir={lang === "ur" ? "rtl" : "ltr"} align="end" side="bottom" collisionPadding={12} className="z-[60] w-60 max-w-[calc(100vw-24px)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto bg-card p-2 shadow-elegant">
                            <p className="px-1 pb-1.5 text-[11px] font-semibold text-muted-foreground">{L("Select mode", "موڈ منتخب کریں")}</p>
                            <div className="grid grid-cols-3 gap-1.5">
                              {items.map(({ label, icon: Icon, path, mode }) => (
                                <Button variant="ghost"
                                  key={path}
                                  type="button"
                                  onClick={() => go(path, mode)}
                                  className="h-auto flex flex-col items-center justify-center gap-1 whitespace-normal rounded-lg bg-secondary px-1 py-2 text-[11px] font-semibold text-foreground hover:bg-primary/10 transition-colors"
                                >
                                  <Icon className="w-4 h-4 text-primary" />
                                  <span className="leading-tight text-center">{label}</span>
                                </Button>
                              ))}
                            </div>
                            <Button variant="ghost"
                              type="button"
                              onClick={async () => { await signOut(); navigate("/"); setMenuOpen(false); }}
                              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary"
                            >
                              <LogOut className="w-4 h-4" /> {t("common.logout")}
                            </Button>
                          </PopoverContent>
                        </>
                      );
                    })()}
                  </Popover>
                ) : (
                  <Button variant="ghost"
                    onClick={async () => { await signOut(); navigate("/"); }}
                    className="h-10 w-10 p-2 rounded-lg text-primary-foreground hover:text-primary-foreground hover:bg-primary-foreground/20 transition-colors"
                    aria-label={t("common.logout")}
                  >
                    <LogOut className="w-5 h-5 text-primary-foreground" />
                  </Button>
                )}
              </div>

              {/* Desktop logout */}
              <Button variant="ghost"
                onClick={async () => { await signOut(); navigate("/"); }}
                className="hidden xl:flex h-10 w-10 p-2 rounded-lg text-primary-foreground hover:text-primary-foreground hover:bg-primary-foreground/20 transition-colors"
                aria-label={t("common.logout")}
              >
                <LogOut className="w-5 h-5 text-primary-foreground" />
              </Button>
            </>
          ) : (
            <Button variant="ghost"
              onClick={() => navigate("/auth")}
              className="h-10 w-10 p-2 rounded-lg text-primary-foreground hover:text-primary-foreground hover:bg-primary-foreground/20 transition-colors"
              aria-label={L("Log in / Sign up", "لاگ ان / سائن اپ")}
            >
              <User className="w-5 h-5 text-primary-foreground" />
            </Button>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
