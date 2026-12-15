import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Confirmed wallet balance of the signed-in customer; 0 while loading or signed out. */
export function useWalletBalance(userId?: string | null) {
  return useQuery({
    queryKey: ["wallet-balance", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("wallets").select("balance").eq("user_id", userId!).maybeSingle();
      if (error) throw error;
      return Number(data?.balance) || 0;
    },
  });
}
