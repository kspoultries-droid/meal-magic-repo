import { useState, useEffect, useRef, createContext, useContext } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";
import { writeDeliveryLocation } from "@/lib/deliveryLocationStorage";
import { clearPendingShopping } from "@/lib/shoppingAccess";
import { useLanguage } from "@/contexts/LanguageContext";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  isAdmin: boolean;
  isRestaurantOwner: boolean;
  isRider: boolean;
  isSupport: boolean;
  isMechanic: boolean;
  isServiceManager: boolean;
  permissions: string[];
  isStaff: boolean;
  refreshRoles: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  isAdmin: false,
  isRestaurantOwner: false,
  isRider: false,
  isSupport: false,
  isMechanic: false,
  isServiceManager: false,
  permissions: [],
  isStaff: false,
  refreshRoles: async () => {},
  signOut: async () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const queryClient = useQueryClient();
  const { lang, dir } = useLanguage();
  const activeUser = useRef<string | null>(null);
  const generation = useRef(0);
  const verifiedUser = useRef<string | null>(null);
  const inFlight = useRef<{ generation: number; promise: Promise<void> } | null>(null);
  const [roleError, setRoleError] = useState(false);
  const previousPermissions = useRef<string[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  // Start true so `loading` never reports false before the first role check runs;
  // otherwise children (e.g. RoleStartRedirect) see user set with roles still false.
  const [rolesLoading, setRolesLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isRestaurantOwner, setIsRestaurantOwner] = useState(false);
  const [isRider, setIsRider] = useState(false);
  const [isSupport, setIsSupport] = useState(false);
  const [isMechanic, setIsMechanic] = useState(false);
  const [isServiceManager, setIsServiceManager] = useState(false);
  const [permissions, setPermissions] = useState<string[]>([]);

  const loading = !authReady || rolesLoading;

  // A failed read is unknown, not a server-confirmed denial. Deduplicate reads
  // and reject obsolete account results before publishing any access state.
  const checkRoles = (userId: string) => {
    const epoch = generation.current;
    if (inFlight.current?.generation === epoch) return inFlight.current.promise;
    const promise = (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const controller = new AbortController();
        let timer: number | undefined;
        try {
          const reads = Promise.all([
            ...["admin", "restaurant_owner", "rider", "support", "mechanic", "service_manager"].map(_role =>
              supabase.rpc("has_role", { _user_id: userId, _role: _role as any }).abortSignal(controller.signal)),
            (supabase as any).rpc("my_permissions").abortSignal(controller.signal),
          ]);
          const timeout = new Promise<never>((_, reject) => {
            timer = window.setTimeout(() => {
              controller.abort();
              reject(new Error("Role check timed out"));
            }, 15000);
          });
          const results = await Promise.race([reads, timeout]);
          if (epoch !== generation.current || activeUser.current !== userId) return;
          if (results.some(res => res.error)) throw new Error("Role check unavailable");
          const [admin, owner, rider, support, mechanic, manager, perms] = results;
          setIsAdmin(!!admin.data);
          setIsRestaurantOwner(!!owner.data);
          setIsRider(!!rider.data);
          setIsSupport(!!support.data);
          setIsMechanic(!!mechanic.data);
          setIsServiceManager(!!manager.data);
          const nextPermissions: string[] = Array.isArray(perms.data) ? perms.data : [];
          if (previousPermissions.current.some(permission => !nextPermissions.includes(permission))) queryClient.clear();
          previousPermissions.current = nextPermissions;
          setPermissions(nextPermissions);
          verifiedUser.current = userId;
          setRoleError(false);
          setRolesLoading(false);
          return;
        } catch {
          if (epoch !== generation.current || activeUser.current !== userId) return;
          if (attempt === 2 && verifiedUser.current !== userId) {
            setRoleError(true);
            // Keep route guards waiting; never turn a network failure into logout.
            setRolesLoading(true);
          }
        } finally {
          if (timer !== undefined) window.clearTimeout(timer);
        }
      }
    })();
    inFlight.current = { generation: epoch, promise };
    void promise.finally(() => {
      if (inFlight.current?.promise === promise) inFlight.current = null;
    });
    return promise;
  };

  const clearRoles = () => {
    if (previousPermissions.current.length) queryClient.clear();
    previousPermissions.current = [];
    setIsAdmin(false);
    setIsRestaurantOwner(false);
    setIsRider(false);
    setIsSupport(false);
    setIsMechanic(false);
    setIsServiceManager(false);
    setPermissions([]);
  };

  const syncAuthState = (nextSession: Session | null) => {
    const nextId = nextSession?.user.id ?? null;
    if (activeUser.current !== nextId) {
      activeUser.current = nextId;
      generation.current++;
      verifiedUser.current = null;
      clearRoles();
      setRoleError(false);
      setRolesLoading(!!nextId);
    }
    setSession(nextSession);
    setUser(nextSession?.user ?? null);
    setAuthReady(true);
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (_event === "SIGNED_OUT") { writeDeliveryLocation(null); clearPendingShopping(); queryClient.clear(); }
      syncAuthState(nextSession);
    });

    // A weak signal on app open must never look like a logout: retry before giving up.
    const loadSession = (attempt = 0) => {
      void supabase.auth.getSession()
        .then(({ data: { session } }) => syncAuthState(session))
        .catch((error) => {
          console.error("Error loading session:", error);
          if (attempt < 3) window.setTimeout(() => loadSession(attempt + 1), 1500 * (attempt + 1));
          else syncAuthState(null);
        });
    };
    loadSession();
    // Refresh the token when the phone/app comes back to the foreground.
    const onVisible = () => { if (document.visibilityState === "visible") void supabase.auth.getSession(); };
    document.addEventListener("visibilitychange", onVisible);

    return () => { subscription.unsubscribe(); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      clearRoles();
      setRolesLoading(false);
      return;
    }

    setRolesLoading(true);
    void checkRoles(user.id);
  }, [authReady, user?.id]);

  useEffect(() => {
    if (!user) return;
    const refresh = () => { if (document.visibilityState === "visible") void checkRoles(user.id); };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("focus", refresh); window.removeEventListener("online", refresh); };
  }, [user?.id]);

  const signOut = async () => {
    writeDeliveryLocation(null);
    clearPendingShopping();
    queryClient.clear();
    await supabase.auth.signOut();
  };

  const refreshRoles = async () => {
    if (!user) {
      clearRoles();
      return;
    }
    setRoleError(false);
    if (verifiedUser.current !== user.id) setRolesLoading(true);
    await checkRoles(user.id);
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, isAdmin, isRestaurantOwner, isRider, isSupport, isMechanic, isServiceManager, permissions, isStaff: permissions.length > 0, refreshRoles, signOut }}>
      {roleError ? <div className="min-h-screen bg-background flex items-center justify-center p-6" dir={dir}>
        <section className="max-w-md space-y-4 text-center" role="alert">
          <p>{lang === "ur" ? "کنکشن کی وجہ سے آپ کی رسائی کی تصدیق نہیں ہو سکی۔ آپ کا لاگ اِن محفوظ ہے۔" : "Your access could not be checked because of the connection. You are still signed in."}</p>
          <button className="rounded-md bg-primary text-primary-foreground px-4 py-2" onClick={() => void refreshRoles()}>
            {lang === "ur" ? "دوبارہ کوشش کریں" : "Try again"}
          </button>
        </section>
      </div> : children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
