import { freeDeliveryRemaining } from "@/lib/foodDeliveryThreshold";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { FIRST_ORDER_MIN } from "@/lib/firstOrderPromo";
import FirstOrderHint from "@/components/checkout/FirstOrderHint";
import FarAwayNotice from "@/components/checkout/FarAwayNotice";
import { addressCity } from "@/lib/addressCity";
import WalletPayOption from "@/components/checkout/WalletPayOption";
import { useWalletBalance } from "@/hooks/useWalletBalance";
import { shopWalletAllowed, walletSplit } from "@/lib/walletPay";
import { useQueryClient } from "@tanstack/react-query";
import { useCart } from "@/contexts/CartContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { ArrowLeft, MapPin, CreditCard, ShoppingBag, LocateFixed, Gift, User, Phone, Ticket, X, Truck, Minus, Plus } from "lucide-react";
import { calculateCartWeight, type DeliveryQuote } from "@/lib/deliveryPricing";
import { shopProcessingMessage } from "@/lib/shopProcessing";
import { deliveryQuoteMessage } from "@/lib/deliveryQuoteMessage";
import Navbar from "@/components/Navbar";
import PromotionalAds from "@/components/PromotionalAds";
import LocationSheet from "@/components/location/LocationSheet";
import BoughtTogether from "@/components/checkout/BoughtTogether";
import { setStoredLocation } from "@/hooks/useDeliveryLocation";
import { readDeliveryLocation } from "@/lib/deliveryLocationStorage";
import { useLanguage } from "@/contexts/LanguageContext";
import PhoneOtpForm from "@/components/auth/PhoneOtpForm";
import { otpStatus, type OtpStatus } from "@/lib/phoneOtp";

const GIFT_DELIVERY_ENABLED = false;

const Checkout = () => {
  const { user, loading: authLoading } = useAuth();
  const { items: cartItems, selectedItems: items, selectedTotal: totalPrice, clearSelected: clearCart, updateQuantity, setIsOpen } = useCart();
  const navigate = useNavigate();
  const { t, lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [useWallet, setUseWallet] = useState(true);
  const { data: walletBalance = 0 } = useWalletBalance(user?.id);
  const queryClient = useQueryClient();
  const [cities, setCities] = useState<any[]>([]);
  const [selectedCity, setSelectedCity] = useState("");
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [quoteError, setQuoteError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [restaurantDeliveryMode, setRestaurantDeliveryMode] = useState<string>("platform");
  const [storeType, setStoreType] = useState<string>("grocery");
  // Only a Bazar shop that ships nationwide lets the customer pick a destination city; a local shop always uses its own city.
  const [canPickCity, setCanPickCity] = useState(false);
  const [addressUnconfirmed, setAddressUnconfirmed] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<any[]>([]);
  const [saveThisAddress, setSaveThisAddress] = useState(false);
  const [locSheetOpen, setLocSheetOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState(false);

  // Voucher
  const [voucherCode, setVoucherCode] = useState("");
  const [voucher, setVoucher] = useState<{ code: string; discount: number } | null>(null);
  const [applyingVoucher, setApplyingVoucher] = useState(false);

  const quoteRequestKey = JSON.stringify([items, selectedCity, coords, voucher?.discount]);
  const [confirmedQuoteKey, setConfirmedQuoteKey] = useState("");

  // Gift / receiver fields
  const [isGift, setIsGift] = useState(false);
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");
  const [myPhone, setMyPhone] = useState("");
  const [otp, setOtp] = useState<OtpStatus | null>(null);
  const [changingPhone, setChangingPhone] = useState(false);
  useEffect(() => {
    if (!user) return;
    let live = true;
    otpStatus().then((s) => { if (!live) return; setOtp(s); if (s.verified_phone) setMyPhone(s.verified_phone); }).catch(() => { /* status unknown: legacy entry stays */ });
    return () => { live = false; };
  }, [user?.id]);
  const verifiedPhone = otp?.verified_phone ?? null;

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [user, authLoading, navigate]);

  useEffect(() => {
    toast.dismiss();
  }, []);

  // Auto-fill address and city from profile
  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("address, city_id, phone").eq("id", user.id).single().then(({ data }) => {
      if (data?.phone) setMyPhone((p) => p || String(data.phone).replace(/\D/g, ""));
      if (data?.address) setAddress((a) => a || data.address);
      if (data?.city_id) setSelectedCity((c) => c || data.city_id);
    });
    supabase.from("user_addresses").select("*").eq("user_id", user.id)
      .order("is_default", { ascending: false }).limit(6)
      .then(({ data }) => {
        setSavedAddresses(data || []);
        const stored = readDeliveryLocation(user.id);
        const def = stored || (data || []).find((a: any) => a.is_default) || (data || [])[0];
        if (def) {
          setAddress(def.address || "");
          setCoords(def.lat != null && def.lng != null ? { lat: def.lat, lng: def.lng } : null);
          if (!stored) setStoredLocation({ label: def.label || L("Address", "پتہ"), address: def.address, lat: def.lat, lng: def.lng }, user.id);
        }
      });
  }, [user]);


  useEffect(() => {
    supabase.from("cities").select("*").order("name").then(({ data }) => {
      setCities(data || []);
      if (data?.length) setSelectedCity((prev) => prev || (data.find((c: any) => /rahim/i.test(c.name || "")) || data[0]).id);
    });
  }, []);

  // Food and local grocery use the shop's city; wholesale may choose a destination city.
  useEffect(() => {
    const sourceId = items[0]?.sourceId;
    if (!sourceId) return;
    const isRest = items.every((i) => (i.source || "restaurant") === "restaurant");
    const q = isRest
      ? supabase.from("restaurants").select("city_id").eq("id", sourceId).maybeSingle()
      : supabase.from("grocery_stores").select("city_id, store_type, ships_nationwide").eq("id", sourceId).maybeSingle();
    let cancelled = false;
    q.then(({ data }) => {
      if (cancelled) return;
      setCanPickCity(!isRest && (data as any)?.store_type === "wholesale" && Boolean((data as any)?.ships_nationwide));
      if ((data as any)?.city_id && (isRest || (data as any)?.store_type !== "wholesale" || !(data as any)?.ships_nationwide)) setSelectedCity((data as any).city_id);
      setStoreType(isRest ? "restaurant" : ((data as any)?.store_type || "grocery"));
    });
    return () => { cancelled = true; };
  }, [items]);


  const [vendorPaysDelivery, setVendorPaysDelivery] = useState(false);
  // Bazar carts may hold several shops; each shop becomes its own package with its own server quote.
  const shopIds = Array.from(new Set(items.map((i) => i.sourceId).filter(Boolean))) as string[];
  const multiShop = shopIds.length > 1 && items.every((i) => i.source === "grocery" && i.bazar);
  const [packageQuotes, setPackageQuotes] = useState<{ storeId: string; name: string; subtotal: number; fee: number; quote: DeliveryQuote }[]>([]);

  useEffect(() => {
    if (!multiShop || !selectedCity) { setPackageQuotes([]); return; }
    let cancelled = false;
    setQuoteLoading(true); setQuoteError(""); setDeliveryQuote(null);
    Promise.allSettled(shopIds.map(async (storeId) => {
      const lines = items.filter((i) => i.sourceId === storeId);
      const subtotal = lines.reduce((sum, i) => sum + i.price * i.quantity, 0);
      const { data, error } = await (supabase.rpc as any)("shop_delivery_quote", { _store_id: storeId, _city_id: selectedCity, _lat: coords?.lat ?? null, _lng: coords?.lng ?? null, _weight_kg: calculateCartWeight(lines), _subtotal: subtotal });
      if (error || !data) throw new Error(`${lines[0]?.restaurant}: ${deliveryQuoteMessage(error?.message, L)}`);
      const quote = data as DeliveryQuote;
      return { storeId, name: lines[0]?.restaurant || "", subtotal, fee: Number(quote.customer_fee ?? quote.fee ?? 0), quote };
    })).then((results) => {
      if (cancelled) return;
      const list = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      const errors = results.flatMap((result) => result.status === "rejected" ? [String(result.reason?.message || result.reason)] : []);
      setPackageQuotes(list);
      if (errors.length) { setQuoteError(errors.join(" · ") + " " + L("Open the cart to remove the unavailable package or change the address.", "غیر دستیاب پیکیج ہٹانے یا پتہ بدلنے کے لیے ٹوکری کھولیں۔")); setDeliveryQuote(null); return; }
      setConfirmedQuoteKey(quoteRequestKey);
      setDeliveryFee(list.reduce((sum, q) => sum + q.fee, 0));
      setDeliveryQuote({ ...list[0].quote, needs_quote: list.some((q) => q.quote.needs_quote) });
      setVendorPaysDelivery(false);
    }).catch((e) => { if (!cancelled) { setPackageQuotes([]); setDeliveryFee(0); setQuoteError(e.message); } })
      .finally(() => { if (!cancelled) setQuoteLoading(false); });
    return () => { cancelled = true; };
  }, [items, selectedCity, coords, multiShop]);

  useEffect(() => {
    const sourceId = items[0]?.sourceId;
    const isFood = items.every((item) => (item.source || "restaurant") === "restaurant");
    const isGrocery = items.every((item) => item.source === "grocery");
    if (!sourceId || !selectedCity || items.length === 0 || (!isFood && !isGrocery) || multiShop) return;
    let cancelled = false;
    const totalWeight = calculateCartWeight(items);
    setQuoteLoading(true);
    setQuoteError("");
    setDeliveryQuote(null);
    (supabase.rpc as any)(isFood ? "quote_delivery" : "shop_delivery_quote", {
      ...(isFood ? { _store_kind: "food" } : {}),
      _store_id: sourceId,
      _city_id: selectedCity,
      _lat: coords?.lat ?? null,
      _lng: coords?.lng ?? null,
      _weight_kg: totalWeight,
      _subtotal: Math.max(0, totalPrice - (voucher?.discount || 0)),
    }).then(({ data, error }: { data: DeliveryQuote | null; error: any }) => {
      if (cancelled) return;
      if (error || !data) {
        setDeliveryQuote(null);
        setDeliveryFee(0);
        setQuoteError(deliveryQuoteMessage(error?.message, L));
      } else {
        setConfirmedQuoteKey(quoteRequestKey);
        setDeliveryQuote(data);
        setDeliveryFee(isFood ? restaurantDeliveryMode === "self" || vendorPaysDelivery ? 0 : Number(data.fee || 0) : Number(data.customer_fee ?? data.fee ?? 0));
        if (isGrocery) setVendorPaysDelivery(data.fee_payer === "vendor");
      }
      setQuoteLoading(false);
    });
    return () => { cancelled = true; };
  }, [items, selectedCity, coords, cities, totalPrice, restaurantDeliveryMode, vendorPaysDelivery, voucher?.discount, multiShop]);

  // Detect restaurant delivery mode
  useEffect(() => {
    const isRest = items.length > 0 && items.every(i => (i.source || "restaurant") === "restaurant");
    if (!isRest) { setRestaurantDeliveryMode("platform"); return; }
    const rid = items[0]?.sourceId;
    if (!rid) return;
    supabase.from("restaurants").select("delivery_mode").eq("id", rid).maybeSingle()
      .then(({ data }) => setRestaurantDeliveryMode(data?.delivery_mode || "platform"));
  }, [items]);

  const [foodMinimum, setFoodMinimum] = useState(0);
  const [freeAbove, setFreeAbove] = useState(0);
  // Vendor-funded (free) delivery
  useEffect(() => {
    const sourceId = items[0]?.sourceId;
    if (!sourceId || items.length === 0) { setVendorPaysDelivery(false); return; }
    const isRest = items.every((i) => (i.source || "restaurant") === "restaurant");
    if (!isRest) return;
    const q = isRest
      ? supabase.from("restaurants").select("pays_delivery_fee, minimum_order, free_delivery_above").eq("id", sourceId).maybeSingle()
      : supabase.from("grocery_stores").select("pays_delivery_fee").eq("id", sourceId).maybeSingle();
    q.then(({ data }) => { setVendorPaysDelivery(Boolean((data as any)?.pays_delivery_fee)); setFoodMinimum(Number((data as any)?.minimum_order) || 0); setFreeAbove(Number((data as any)?.free_delivery_above) || 0); });
  }, [items]);

  // First food order promotion: the server decides eligibility (Rs 500+ food, up to Rs 150 of the fee, paid by EasyLife).
  const [firstOrderSubsidy, setFirstOrderSubsidy] = useState(0);
  useEffect(() => {
    const food = items.length > 0 && items.every((i) => (i.source || "restaurant") === "restaurant");
    const thresholdFree = freeAbove > 0 && totalPrice >= freeAbove;
    if (!user || !food || vendorPaysDelivery || thresholdFree || deliveryFee <= 0 || totalPrice < FIRST_ORDER_MIN) { setFirstOrderSubsidy(0); return; }
    let live = true;
    (supabase.rpc as any)("my_food_first_order_subsidy", { _subtotal: totalPrice, _fee: deliveryFee })
      .then(({ data, error }: any) => { if (live) setFirstOrderSubsidy(error ? 0 : Number(data) || 0); });
    return () => { live = false; };
  }, [user, items, totalPrice, deliveryFee, vendorPaysDelivery, freeAbove]);


  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error(L("Your browser does not support location", "آپ کا براؤزر لوکیشن سپورٹ نہیں کرتا"));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords({ lat: latitude, lng: longitude });
        // Reverse geocode using free API
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=ur`);
          const data = await res.json();
          if (data.display_name) {
            setAddress(data.display_name);
            toast.success(L("Location found! 📍", "لوکیشن مل گئی! 📍"));
          }
        } catch {
          setAddress(`${latitude.toFixed(6)}, ${longitude.toFixed(6)}`);
          toast.success(L("Location set", "لوکیشن سیٹ ہو گئی"));
        }
        setLocating(false);
      },
      (err) => {
        toast.error(L("Location not found — allow access in browser", "لوکیشن نہیں مل سکی — براؤزر میں اجازت دیں"));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Auto-apply a voucher collected on the Bazar page (single-shop orders only; server validates).
  useEffect(() => {
    if (voucher || multiShop || items.length === 0) return;
    let codes: string[] = [];
    try { codes = JSON.parse(localStorage.getItem("bazar_collected_vouchers") || "[]"); } catch { codes = []; }
    if (!codes.length) return;
    let cancelled = false;
    const scope = items.every(i => i.source === "grocery") ? "grocery" : "food";
    (async () => {
      let best: { code: string; discount: number } | null = null;
      for (const c of codes.slice(0, 10)) {
        const { data } = await (supabase.rpc("validate_voucher" as any, { _code: c, _scope: scope, _subtotal: totalPrice }) as any);
        if (data?.ok && (!best || data.discount > best.discount)) best = { code: data.code, discount: data.discount };
      }
      if (cancelled || !best) return;
      setVoucher(best);
      setVoucherCode(best.code);
      toast.success(L(`Collected voucher ${best.code} applied — Rs ${best.discount} off`, `حاصل کردہ واؤچر ${best.code} لگ گیا — Rs ${best.discount} رعایت`));
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiShop, totalPrice, items.length]);

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <ShoppingBag className="w-16 h-16 mb-4 opacity-30" />
          <p className="text-lg font-bold">{cartItems.length > 0 ? L("No items selected", "کوئی چیز منتخب نہیں کی گئی") : t("cart.empty")}</p>
          <Button variant="outline" className="mt-4" onClick={() => cartItems.length > 0 ? setIsOpen(true) : navigate("/")}>{cartItems.length > 0 ? L("Select items", "اشیا منتخب کریں") : t("cart.viewRestaurants")}</Button>
        </div>
      </div>
    );
  }

  const isGroceryOrder = items.every(i => i.source === "grocery");
  const isRestaurantOrder = items.every(i => (i.source || "restaurant") === "restaurant");
  const freeLeft = isRestaurantOrder && !vendorPaysDelivery && restaurantDeliveryMode !== "self" ? freeDeliveryRemaining(totalPrice, freeAbove) : null;
  const belowFoodMinimum = isRestaurantOrder && items.length > 0 && foodMinimum > 0 && totalPrice < foodMinimum;
  const isMixed = !isGroceryOrder && !isRestaurantOrder;

  const applyVoucher = async () => {
    if (!voucherCode.trim()) return;
    setApplyingVoucher(true);
    const scope = isGroceryOrder ? "grocery" : "food";
    const { data, error } = await (supabase.rpc("validate_voucher" as any, {
      _code: voucherCode.trim(),
      _scope: scope,
      _subtotal: totalPrice,
    }) as any);
    setApplyingVoucher(false);
    if (error || !data?.ok) {
      toast.error(data?.error || L("Voucher could not be applied", "واؤچر لاگو نہیں ہو سکا"));
      setVoucher(null);
      return;
    }
    setVoucher({ code: data.code, discount: data.discount });
    toast.success(L(`Voucher applied! Rs ${data.discount} off 🎟️`, `واؤچر لاگو ہو گیا! Rs ${data.discount} رعایت 🎟️`));
  };

  const redeemVoucherOnOrder = async (kind: "food" | "grocery", orderId: string) => {
    if (!voucher) return;
    await (supabase.rpc("apply_voucher_to_order" as any, {
      _kind: kind,
      _order_id: orderId,
      _code: voucher.code,
    }) as any);
  };

  const payShopOrderFromWallet = async (orderId: string) => {
    const { data: paid, error } = await supabase.rpc("apply_wallet_to_shop_order", { _order_id: orderId });
    return !error && Number(paid) > 0;
  };

  const placeOrder = async () => {
    if (isMixed) { toast.error(L("Cart has items from different shops — order each shop separately", "کارٹ میں مختلف شاپس کے آئٹمز ہیں — ایک شاپ کا آرڈر الگ سے دیں")); return; }
    if (!address.trim()) { toast.error(L("Delivery address is required", "ڈلیوری ایڈریس درکار ہے")); return; }
    if (addressUnconfirmed) {
      toast.error(L("You are far from this address — confirm it or change it first", "آپ اس پتے سے دور ہیں — پہلے پتے کی تصدیق کریں یا پتہ بدلیں"));
      document.querySelector('[data-testid="far-away-notice"]')?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    if (!selectedCity) { toast.error(L("Delivery area unavailable — try again shortly", "ڈلیوری علاقہ دستیاب نہیں — تھوڑی دیر بعد کوشش کریں")); return; }
    let cleanPhone = myPhone.replace(/\D/g, "");
    if (/^923\d{9}$/.test(cleanPhone)) cleanPhone = "0" + cleanPhone.slice(2);
    else if (/^3\d{9}$/.test(cleanPhone)) cleanPhone = "0" + cleanPhone;
    if (!/^03\d{9}$/.test(cleanPhone)) { toast.error(L("Enter a valid 11-digit mobile number (e.g. 03001234567)", "درست 11 ہندسوں کا موبائل نمبر لکھیں (مثلاً 03001234567)")); return; }
    if (otp?.sms_ready && !verifiedPhone) { toast.error(L("Verify your mobile number with the SMS code first", "پہلے SMS کوڈ سے اپنا موبائل نمبر تصدیق کریں")); return; }
    if (verifiedPhone && cleanPhone !== verifiedPhone) { toast.error(L("Verify the new number with the SMS code first", "نئے نمبر کی پہلے SMS کوڈ سے تصدیق کریں")); return; }
    if (user && !verifiedPhone) {
      const { error: phoneErr } = await supabase.from("profiles").update({ phone: cleanPhone }).eq("id", user.id);
      if (phoneErr) {
        if ((phoneErr as any).code === "23505") {
          toast.error(L("This number is already linked to another account — enter your own number", "یہ نمبر پہلے سے کسی دوسرے اکاؤنٹ سے جڑا ہوا ہے — اپنا نمبر لکھیں"));
        } else {
          toast.error(L("Phone number could not be saved", "فون نمبر محفوظ نہیں ہو سکا"));
        }
        return;
      }
    }
    if (isGift && !receiverPhone.trim()) { toast.error(L("Receiver's phone number is required", "وصول کنندہ کا فون نمبر درکار ہے")); return; }
    if ((isGroceryOrder || isRestaurantOrder) && (quoteLoading || quoteError || !deliveryQuote || confirmedQuoteKey !== quoteRequestKey || deliveryQuote.needs_quote)) { toast.error(quoteError || L("Delivery confirmation is required", "ڈیلیوری کی تصدیق درکار ہے")); return; }
    setSubmitting(true);

    if (saveThisAddress && user) {
      await supabase.from("user_addresses").insert({
        user_id: user.id,
        label: L("My address", "میرا پتہ"),
        address: address.trim(),
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        is_default: savedAddresses.length === 0,
      });
    }

    try {
      if (multiShop) {
        const placed: string[] = [];
        let walletMissed = false;
        for (const storeId of shopIds) {
          const lines = items.filter((i) => i.sourceId === storeId);
          const { data: packageId, error } = await supabase.rpc("create_shop_order", {
            _store_id: storeId, _city_id: selectedCity, _delivery_address: address, _notes: notes || null,
            _items: lines.map((item) => ({ id: item.menu_item_id, quantity: item.quantity, variant_id: item.variant_id || null, variant_label: item.variant_label || null })),
            _receiver_name: isGift ? receiverName : null, _receiver_phone: isGift ? receiverPhone : null, _is_gift: isGift,
            _delivery_lat: coords?.lat ?? null, _delivery_lng: coords?.lng ?? null, _voucher_code: null,
          });
          if (error) {
            // Keep only the packages that were not placed, so the customer can retry them.
            placed.forEach((id) => items.filter((i) => i.sourceId === id).forEach((i) => updateQuantity(i.id, 0)));
            toast.error(L(`${placed.length} package(s) placed. ${lines[0]?.restaurant} failed: ${error.message}`, `${placed.length} پیکیج کا آرڈر ہو گیا۔ «${lines[0]?.restaurant}» کا آرڈر نہیں ہو سکا: ${error.message}`), { duration: 9000 });
            setSubmitting(false);
            return;
          }
          placed.push(storeId);
          // Each parcel takes what is left in the wallet; the server decides the real amount.
          if (walletPay.wallet > 0 && !(await payShopOrderFromWallet(packageId))) walletMissed = true;
        }
        if (walletPay.wallet > 0) {
          if (walletMissed) toast.warning(L("The wallet was not used on every parcel; check each order for the cash to pay.", "والیٹ ہر پارسل پر استعمال نہیں ہوا؛ نقد رقم ہر آرڈر میں دیکھ لیں۔"));
          void queryClient.invalidateQueries({ queryKey: ["wallet-balance"] });
        }
        toast.success(L(`${placed.length} packages ordered — each shop sends its own parcel`, `${placed.length} پیکیجز کا آرڈر ہو گیا — ہر دکان اپنا پارسل الگ بھیجے گی`));
        clearCart();
        navigate("/my-orders");
      } else if (isGroceryOrder) {
        const storeId = items[0]?.sourceId;
        if (!storeId) { toast.error(L("Store information not found", "اسٹور کی معلومات نہیں ملیں")); setSubmitting(false); return; }
        const orderItems = items.map(item => ({
          id: item.menu_item_id,
          quantity: item.quantity,
          variant_id: item.variant_id || null,
          variant_label: item.variant_label || null,
        }));

        const { data: newId, error } = await supabase.rpc("create_shop_order", {
          _store_id: storeId,
          _city_id: selectedCity,
          _delivery_address: address,
          _notes: notes || null,
          _items: orderItems,
          _receiver_name: isGift ? receiverName : null,
          _receiver_phone: isGift ? receiverPhone : null,
          _is_gift: isGift,
          _delivery_lat: coords?.lat ?? null,
          _delivery_lng: coords?.lng ?? null,
          _voucher_code: voucher?.code || null,
        });

        if (error) throw error;
        if (walletPay.wallet > 0) {
          if (!(await payShopOrderFromWallet(newId))) toast.warning(L("Wallet could not be used; please pay the full bill in cash.", "والیٹ استعمال نہیں ہو سکا؛ پورا بل نقد ادا کریں۔"));
          void queryClient.invalidateQueries({ queryKey: ["wallet-balance"] });
        }
        toast.success(storeType === "wholesale" ? L("Bazar order placed successfully! 🎉", "بازار آرڈر کامیابی سے دیا گیا! 🎉") : L("Grocery order placed successfully! 🛒🎉", "گروسری آرڈر کامیابی سے دیا گیا! 🛒🎉"));
        clearCart();
        navigate(`/order-confirmation/grocery/${newId}`);
      } else {
        // Restaurant order — lookup by sourceId first, fallback to name
        let restaurantId = items[0]?.sourceId;
        if (!restaurantId) {
          const restaurantName = items[0]?.restaurant;
          const { data: restData } = await supabase.from("restaurants").select("id").eq("name", restaurantName).limit(1).maybeSingle();
          if (!restData) { toast.error(L("Restaurant not found — add the item from cart again", "ریسٹورنٹ نہیں ملا — دوبارہ کارٹ سے آئٹم شامل کریں")); setSubmitting(false); return; }
          restaurantId = restData.id;
        }

        const menuItems = items.map((item) => ({
          menu_item_id: item.menu_item_id,
          quantity: item.quantity,
          variant_id: item.variant_id || null,
          option_ids: item.option_ids || [],
          line_type: item.line_type || "main",
          choice_id: item.choice_id || null,
        }));

        const { data: orderId, error: orderError } = await supabase.rpc("create_order", {
          _restaurant_id: restaurantId,
          _city_id: selectedCity,
          _delivery_address: address,
          _notes: [notes.trim(), ...items.filter(line => line.note).map(line => `${line.name}: ${line.note}`)].filter(Boolean).join(" | "),
          _payment_method: paymentMethod,
          _menu_items: menuItems,
          _receiver_name: isGift ? receiverName : null,
          _receiver_phone: isGift ? receiverPhone : null,
          _is_gift: isGift,
          _delivery_lat: coords?.lat ?? null,
          _delivery_lng: coords?.lng ?? null,
        });

        if (orderError) throw orderError;
        await redeemVoucherOnOrder("food", orderId);
        if (walletPay.wallet > 0) {
          const { data: paid, error: walletError } = await supabase.rpc("apply_wallet_to_order", { _order_id: orderId });
          if (walletError || !Number(paid)) toast.warning(L("Wallet could not be used; please pay the full bill in cash.", "والیٹ استعمال نہیں ہو سکا؛ پورا بل نقد ادا کریں۔"));
          void queryClient.invalidateQueries({ queryKey: ["wallet-balance"] });
        }
        toast.success(L("Order placed successfully! 🎉", "آرڈر کامیابی سے دیا گیا! 🎉"));
        clearCart();
        navigate(`/order-confirmation/food/${orderId}`);
      }
    } catch (error: any) {
      toast.error(error.message || L("There was a problem with the order", "آرڈر میں مسئلہ آ گیا"));
    } finally {
      setSubmitting(false);
    }
  };

  const quoteReady = !quoteLoading && !quoteError && !!deliveryQuote && confirmedQuoteKey === quoteRequestKey;
  const billPending = (isGroceryOrder || isRestaurantOrder) && !quoteReady;
  const processingNote = deliveryQuote ? shopProcessingMessage(deliveryQuote, lang) : null;
  const grandTotal = Math.max(0, totalPrice + (freeLeft === 0 ? 0 : deliveryFee - firstOrderSubsidy) - (voucher?.discount || 0));
  // Wallet payment covers food and rider-delivered shop orders; courier parcels stay cash. The server takes the real amount from the saved bill.
  const shopWallet = isGroceryOrder && shopWalletAllowed(multiShop ? packageQuotes.map((q) => q.quote.mode) : deliveryQuote ? [deliveryQuote.mode] : []);
  const canUseWallet = (isRestaurantOrder || shopWallet) && Math.floor(walletBalance) >= 1;
  const walletPay = walletSplit(walletBalance, grandTotal, canUseWallet && useWallet);

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-secondary/20 to-background pb-32">
      <Navbar />

      {/* Compact Hero Header */}
      <div className="bg-gradient-hero text-primary-foreground px-4 py-3 shadow-glow relative overflow-hidden">
        <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_right,white,transparent_60%)]" />
        <div className="container mx-auto max-w-2xl relative flex items-center gap-3">
          <button onClick={() => navigate(-1)} aria-label={t("checkout.back")} className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4" /> {t("checkout.title")}
            </h1>
            <p className="text-[11px] text-primary-foreground/80">{items.length} {t("checkout.items")} • {billPending ? (quoteError ? "—" : t("checkout.calculating")) : `Rs ${grandTotal}`}</p>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 max-w-2xl mt-3 space-y-3">

        {/* Order Summary - Glass */}
        <div className="glass rounded-2xl p-4 border border-border/50 shadow-elegant animate-fade-in">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-foreground flex items-center gap-1.5">
              <span className="w-1 h-4 bg-gradient-primary rounded-full" /> {t("checkout.orderDetails")}
            </h2>
            {items[0]?.sourceId && (
              <button type="button" onClick={() => navigate(items[0].source === "grocery" ? (storeType === "wholesale" ? `/bazar/${items[0].sourceId}` : `/grocery/${items[0].sourceId}`) : `/restaurant/${items[0].sourceId}`)}
                className="rounded-full border border-primary/40 px-2.5 py-1 text-[11px] font-bold text-primary">{L("+ Add more items", "+ مزید اشیاء شامل کریں")}</button>
            )}
          </div>
          <div className="space-y-2">
            {items.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-sm gap-2 rounded-lg bg-secondary/35 px-2.5 py-2">
                {item.image && <img src={item.image} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-lg border border-border/60 bg-background object-contain" />}
                <div className="min-w-0 flex-1">
                  {multiShop && <p className="truncate text-[10px] font-bold text-primary">{item.restaurant}</p>}
                  <p className="text-foreground/90 truncate">{item.name} <span className="text-muted-foreground">× {item.quantity}</span></p>
                  {(item.variant_label || (item.options && item.options.length > 0)) && (
                    <p className="text-[11px] text-muted-foreground truncate">
                      {[item.variant_label, ...(item.options || []).map((o) => o.choice)].filter(Boolean).join(" • ")}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <div className="flex items-center rounded-full border bg-background p-0.5">
                    <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full" onClick={() => updateQuantity(item.id, item.quantity - 1)}><Minus className="h-3 w-3" /></Button>
                    <span className="w-4 text-center text-xs font-bold">{item.quantity}</span>
                    <Button variant="ghost" size="icon" className="h-6 w-6 rounded-full" onClick={() => updateQuantity(item.id, item.quantity + 1)}><Plus className="h-3 w-3" /></Button>
                  </div>
                  <span className="font-bold">Rs {item.price * item.quantity}</span>
                </div>
              </div>
            ))}
            <div className="border-t border-dashed pt-2.5 mt-2.5 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{t("cart.subtotal")}</span>
                <span className="font-semibold">Rs {totalPrice}</span>
              </div>
              {freeLeft !== null && <p data-testid="free-delivery-hint" className="rounded-lg bg-primary/10 px-2 py-1.5 text-xs font-bold text-primary">{freeLeft > 0 ? L(`Add Rs ${freeLeft} more for free delivery`, `مزید Rs ${freeLeft} کی اشیاء شامل کریں اور فری ڈیلیوری پائیں`) : L("You got free delivery", "آپ کو فری ڈیلیوری مل گئی")}</p>}
              {belowFoodMinimum && <p role="alert" data-testid="min-order-alert" className="rounded-lg bg-destructive/10 px-2 py-1.5 text-xs font-bold text-destructive">{L(`Minimum order is Rs ${foodMinimum}. Add Rs ${foodMinimum - totalPrice} more.`, `کم از کم آرڈر Rs ${foodMinimum} ہے۔ مزید Rs ${foodMinimum - totalPrice} کی اشیاء شامل کریں۔`)}</p>}
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{t("checkout.deliveryFee")}</span>
                <span className="font-semibold">{quoteError ? "—" : billPending ? t("checkout.calculating") : (freeLeft === 0 || deliveryFee === 0 && (vendorPaysDelivery || restaurantDeliveryMode === "self")) ? L("Free delivery", "مفت ڈیلیوری") : firstOrderSubsidy > 0 ? (firstOrderSubsidy >= deliveryFee ? <><s className="mr-1 text-muted-foreground">Rs {deliveryFee}</s>{L("Free", "مفت")}</> : <><s className="mr-1 text-muted-foreground">Rs {deliveryFee}</s>Rs {deliveryFee - firstOrderSubsidy}</>) : `Rs ${deliveryFee}`}</span>
              </div>
              {firstOrderSubsidy > 0 && freeLeft !== 0 && <p data-testid="first-order-free-delivery" className="rounded-lg bg-primary/10 px-2 py-1.5 text-xs font-bold text-primary">{L("🎉 Free delivery on your first order — from EasyLife", "🎉 پہلے آرڈر پر مفت ڈیلیوری — EasyLife کی طرف سے")}</p>}
              {isRestaurantOrder && user && firstOrderSubsidy === 0 && freeLeft !== 0 && deliveryFee > 0 && totalPrice < FIRST_ORDER_MIN && <FirstOrderHint subtotal={totalPrice} userId={user.id} />}
              {quoteError && <p role="alert" data-testid="delivery-quote-error" className="rounded-lg bg-destructive/10 px-2 py-1.5 text-xs font-bold text-destructive">{quoteError}</p>}
              {multiShop && !quoteLoading && packageQuotes.length > 0 && (
                <div className="space-y-1 rounded-lg bg-primary/5 px-2.5 py-1.5 text-[11px]">
                  <p className="font-bold text-foreground">{L(`${packageQuotes.length} parcels`, `${packageQuotes.length} پارسل`)}</p>
                  {packageQuotes.map((q, i) => (
                    <div key={q.storeId} className="flex justify-between gap-2 text-muted-foreground">
                      <span className="min-w-0"><b className="text-foreground">{q.name}</b>{shopProcessingMessage(q.quote, lang) && <span className="mt-1 block">{shopProcessingMessage(q.quote, lang)}</span>}</span>
                      <span className="shrink-0 font-semibold text-foreground">Rs {q.subtotal} + {q.fee}</span>
                    </div>
                  ))}
                </div>
              )}
              {quoteReady && deliveryQuote && !isRestaurantOrder && !multiShop && (
                <div className="flex items-center gap-1.5 rounded-lg bg-primary/5 px-2.5 py-1.5 text-[11px] font-bold text-foreground">
                  <Truck className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>{deliveryQuote.mode === "courier" || deliveryQuote.mode === "intercity" ? L("Nationwide courier delivery", "ملک گیر کورئیر ڈیلیوری") : deliveryQuote.mode === "loader" ? L("Loader delivery", "لوڈر ڈیلیوری") : L("Local delivery", "مقامی ڈیلیوری")}</span>
                  {deliveryQuote.needs_quote && <span className="text-destructive">· {L("final fare after approval", "حتمی کرایہ منظوری کے بعد")}</span>}
                </div>
              )}
              {!multiShop && quoteReady && processingNote && <p data-testid="shop-processing-note" className="rounded-lg bg-secondary px-2.5 py-2 text-xs">{processingNote}</p>}
              {voucher && (
                <div className="flex justify-between text-xs text-success">
                  <span className="font-semibold">{t("cart.voucher")} ({voucher.code})</span>
                  <span className="font-bold">− Rs {voucher.discount}</span>
                </div>
              )}
            </div>

            {/* Voucher input */}
            {multiShop ? <p className="mt-2.5 text-[11px] text-muted-foreground">{L("Vouchers apply to single-shop orders only.", "واؤچر صرف ایک دکان کے آرڈر پر لگتا ہے۔")}</p> : !voucher ? (
              <div className="flex gap-2 mt-2.5">
                <div className="relative flex-1">
                  <Ticket className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />
                  <Input
                    placeholder={`${t("checkout.voucherPlaceholder")} (BAZAR10)`}
                    value={voucherCode}
                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                    className="h-10 pl-9 rounded-xl bg-background/80 font-mono text-sm"
                  />
                </div>
                <Button variant="outline" onClick={applyVoucher} disabled={applyingVoucher || !voucherCode.trim()} className="h-10 rounded-xl border-primary/40 text-primary font-bold">
                  {applyingVoucher ? "..." : t("checkout.apply")}
                </Button>
              </div>
            ) : (
              <button
                onClick={() => { setVoucher(null); setVoucherCode(""); }}
                className="mt-2.5 flex items-center gap-1.5 text-[11px] font-bold text-success bg-success/10 border border-success/30 rounded-full px-3 py-1.5"
              >
                <Ticket className="w-3.5 h-3.5" /> {voucher.code} {t("checkout.applied")}
                <X className="w-3 h-3 text-muted-foreground" />
              </button>
            )}
            <div className="border-t pt-3 flex justify-between items-baseline">
              <span className="font-extrabold text-foreground">{t("checkout.payable")}</span>
              <span className="text-2xl font-extrabold text-primary">{billPending ? (quoteError ? "—" : t("checkout.calculating")) : `Rs ${grandTotal}`}</span>
            </div>
            {canUseWallet && !billPending && <WalletPayOption balance={walletBalance} wallet={walletPay.wallet} cash={walletPay.cash} checked={useWallet} onChange={setUseWallet} />}
          </div>
        </div>

        <BoughtTogether
          sourceId={items[0]?.sourceId}
          source={(items[0]?.source as "restaurant" | "grocery") || "restaurant"}
          sourceName={items[0]?.restaurant || ""}
          bazar={items[0]?.bazar}
        />

        {/* Delivery Info - Glass */}
         <div className="glass rounded-2xl p-4 border border-border/50 shadow-card animate-fade-in" style={{ animationDelay: "60ms" }}>
          <h2 className="text-sm font-extrabold text-foreground mb-3 flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-primary text-primary-foreground flex items-center justify-center shadow-glow">
              <MapPin className="w-3.5 h-3.5" />
            </div>
            {t("checkout.deliveryInfo")}
          </h2>
          {storeType === "wholesale" && (canPickCity || multiShop) && cities.length > 0 && (
            <div className="mb-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
              <label className="mb-1 block text-xs font-bold text-foreground">{t("checkout.whereDeliver")}</label>
              <select data-testid="destination-city" value={selectedCity} onChange={(e) => setSelectedCity(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm">
                {cities.map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}
              </select>
              <p className="mt-1 text-[11px] text-muted-foreground">{L("Changing the city will automatically recalculate the intercity or courier delivery quote.", "شہر بدلنے پر دوسرے شہر یا کورئیر کا کرایہ خود دوبارہ نکلے گا۔")}</p>
            </div>
          )}
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-primary/25 bg-primary/5 p-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-muted-foreground">{t("checkout.deliveryAddress")}</p>
                <p className="truncate text-xs font-extrabold text-foreground">{address || t("checkout.noAddress")}</p>
                {addressCity(address, cities.map((c) => c.name)) && (
                  <p data-testid="delivery-address-city" className="mt-1 inline-block rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-extrabold text-primary">{L("City", "شہر")}: {addressCity(address, cities.map((c) => c.name))}</p>
                )}
              </div>
              <button
                onClick={() => setLocSheetOpen(true)}
                className="shrink-0 rounded-full bg-card px-3 py-1 text-[11px] font-bold text-primary shadow-soft active:scale-95 transition-transform"
              >
                {address ? t("checkout.change") : t("checkout.add")}
              </button>
            </div>

            <button
              onClick={() => setEditingAddress((v) => !v)}
              className="text-[11px] font-bold text-primary"
            >
              {editingAddress ? t("checkout.closeEdit") : t("checkout.editAddress")}
            </button>

            {editingAddress && (
              <>
                <div className="flex gap-2">
                  <Input placeholder={t("checkout.fullAddress")} value={address} onChange={(e) => { setAddress(e.target.value); setCoords(null); }} required className="flex-1 h-11 rounded-xl bg-background/80" />
                  <Button variant="outline" onClick={getCurrentLocation} disabled={locating} className="shrink-0 h-11 px-3 rounded-xl glass border-primary/30 hover:bg-primary/10">
                    <LocateFixed className={`h-4 w-4 text-primary ${locating ? "animate-spin" : ""}`} />
                  </Button>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-muted-foreground cursor-pointer">
                  <input type="checkbox" checked={saveThisAddress} onChange={(e) => setSaveThisAddress(e.target.checked)} className="accent-primary w-4 h-4" />
                  {t("checkout.saveAddress")}
                </label>
              </>
            )}
            <FarAwayNotice pin={coords} onChangeAddress={() => setLocSheetOpen(true)} onPendingChange={setAddressUnconfirmed} />
            {coords && (
              <p className="text-xs text-primary font-semibold">📍 GPS: {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}</p>
            )}
            <LocationSheet
              open={locSheetOpen}
              onOpenChange={setLocSheetOpen}
              onSelected={(loc) => {
                setAddress(loc.address);
                setCoords(loc.lat != null && loc.lng != null ? { lat: loc.lat, lng: loc.lng } : null);
                setSaveThisAddress(false);
              }}
            />
            <Input placeholder={t("checkout.notes")} value={notes} onChange={(e) => setNotes(e.target.value)} className="h-11 rounded-xl bg-background/80" />
            {restaurantDeliveryMode === "self" && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                🚚 {t("checkout.freeDelivery")}
              </div>
            )}
          </div>
        </div>

        <div className="glass rounded-2xl border border-border/50 shadow-card p-4 space-y-2">
          <label htmlFor="my-phone" className="flex items-center gap-2 text-sm font-extrabold text-foreground">
            <Phone className="w-4 h-4 text-primary" /> {L("Your mobile number", "آپ کا موبائل نمبر")}
          </label>
          {verifiedPhone && !changingPhone ? (
            <div className="flex items-center justify-between rounded-xl border border-border bg-background px-3 h-11">
              <span id="my-phone" className="font-semibold" dir="ltr">{verifiedPhone}</span>
              <span className="text-xs font-bold text-primary">✓ {L("Verified", "تصدیق شدہ")}</span>
              <button type="button" className="text-xs text-primary underline" onClick={() => setChangingPhone(true)}>{L("Change", "تبدیل کریں")}</button>
            </div>
          ) : otp?.sms_ready || changingPhone ? (
            <PhoneOtpForm purpose="link" initialPhone={myPhone} onDone={(p) => {
              setOtp((o) => ({ sms_ready: o?.sms_ready ?? true, verified_phone: p })); setMyPhone(p); setChangingPhone(false);
              toast.success(L("Mobile number verified", "موبائل نمبر تصدیق ہو گیا"));
            }} />
          ) : (
          <Input id="my-phone" type="tel" inputMode="numeric" maxLength={11} placeholder="03001234567"
            value={myPhone} onChange={(e) => setMyPhone(e.target.value.replace(/\D/g, "").slice(0, 11))}
            className="h-11 rounded-xl bg-background/80" />
          )}
          <p className="text-[11px] text-muted-foreground">{multiShop ? L("Each shop sends its own parcel; pay each on arrival. Up to 10 Bazar packages can be active.", "ہر دکان کا پارسل الگ آئے گا، رقم ہر پارسل پہنچنے پر دیں۔ بازار کے 10 پیکیج تک ایک ساتھ چل سکتے ہیں۔") : L("You can have at most 2 active orders at a time.", "ایک وقت میں زیادہ سے زیادہ 2 آرڈر چل سکتے ہیں۔")}</p>
        </div>

        {/* Gift delivery is hidden while payment is cash on delivery only (receiver must never pay). Re-enable with GIFT_DELIVERY_ENABLED once online prepayment exists. */}
        {GIFT_DELIVERY_ENABLED && (
         <details className="glass rounded-2xl border border-border/50 shadow-card animate-fade-in" style={{ animationDelay: "120ms" }}>
           <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-extrabold text-foreground">
             <div className="w-7 h-7 rounded-lg bg-secondary text-primary flex items-center justify-center"><Gift className="w-3.5 h-3.5" /></div>
             {t("checkout.gift")} <span className="ms-auto text-[11px] font-normal text-muted-foreground">{t("checkout.optional")}</span>
           </summary>
           <div className="px-4 pb-4">
          <label className={`flex items-center gap-3 p-3 border-2 rounded-xl cursor-pointer transition-all ${isGift ? "border-primary/60 bg-background" : "border-border hover:border-primary/30"}`}>
            <input type="checkbox" checked={isGift} onChange={(e) => setIsGift(e.target.checked)} className="accent-primary w-4 h-4" />
            <span className="font-semibold text-sm">{t("checkout.giftToggle")} 🎁</span>
          </label>
          {isGift && (
            <div className="space-y-3 mt-3 animate-fade-in">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-muted-foreground shrink-0" />
                <Input placeholder={t("checkout.receiverName")} value={receiverName} onChange={(e) => setReceiverName(e.target.value)} className="h-11 rounded-xl bg-background/80" />
               </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                <Input placeholder={t("checkout.receiverPhone")} value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} required className="h-11 rounded-xl bg-background/80" />
              </div>
            </div>
          )}
           </div>
         </details>

        )}

        {/* Payment - Glass */}
         <div className="glass rounded-2xl p-4 border border-border/50 shadow-card animate-fade-in" style={{ animationDelay: "180ms" }}>
          <h2 className="text-sm font-extrabold text-foreground mb-3 flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-secondary text-primary flex items-center justify-center">
              <CreditCard className="w-3.5 h-3.5" />
            </div>
            {t("checkout.payment")}
          </h2>
          <div className="flex items-center gap-3 p-3 border border-border bg-background rounded-xl">
            <span className="text-lg">💵</span>
            <span className="font-semibold text-sm text-foreground">{walletPay.wallet > 0 ? walletPay.cash === 0 ? L("EasyLife wallet", "EasyLife والیٹ") : L("Wallet + cash on delivery", "والیٹ + ڈیلیوری پر نقد") : t("checkout.cod")}</span>
            <span className="ms-auto text-[11px] text-muted-foreground">{walletPay.wallet > 0 ? L("Selected above", "اوپر منتخب") : L("Cash payment", "نقد ادائیگی")}</span>
          </div>
        </div>

        <PromotionalAds placement="checkout" className="!px-0" />
      </div>

      {/* Sticky Bottom CTA */}
      <div className="fixed inset-x-0 bottom-0 z-[70] border-t border-border/50 bg-background/95 px-4 py-2.5 pb-[calc(env(safe-area-inset-bottom)+10px)] shadow-elegant backdrop-blur-xl">
        <div className="container mx-auto max-w-2xl flex items-center gap-3">
          <div className="flex-1">
            <p className="text-[10px] text-muted-foreground">{walletPay.wallet > 0 ? L("Cash on delivery", "ڈیلیوری پر نقد") : t("checkout.payable")}</p>
            <p className="text-lg font-extrabold text-primary leading-tight">{billPending ? (quoteError ? "—" : t("checkout.calculating")) : `Rs ${walletPay.wallet > 0 ? walletPay.cash : grandTotal}`}</p>
          </div>
          <Button className="flex-[2] h-12 text-base font-extrabold bg-gradient-primary shadow-glow hover:shadow-elegant hover:scale-[1.02] transition-all" disabled={submitting || belowFoodMinimum || ((isGroceryOrder || isRestaurantOrder) && (billPending || deliveryQuote?.needs_quote))} onClick={placeOrder}>
            {submitting ? t("checkout.placing") : `${t("checkout.placeOrder")} ✓`}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
