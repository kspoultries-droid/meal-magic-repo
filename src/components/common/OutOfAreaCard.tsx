import { MapPinOff } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";

/** Neutral out-of-area notice: never names a city or asks the customer to change their real address. */
const OutOfAreaCard = () => {
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const L = (en: string, ur: string) => (lang === "ur" ? ur : en);
  return (
    <div className="rounded-2xl border bg-card p-6 text-center shadow-soft">
      <MapPinOff className="mx-auto mb-3 size-10 text-primary" />
      <h3 className="mb-1 text-lg font-extrabold text-foreground">{L("Service is not available at your location yet", "فی الحال آپ کے مقام پر سروس دستیاب نہیں ہے")}</h3>
      <p className="mb-4 text-sm text-muted-foreground">{L("We will start our services in your area soon. Meanwhile, Bazar delivers all over Pakistan.", "ہم جلد آپ کے علاقے میں اپنی سروسز شروع کریں گے۔ فی الحال بازار سے خریداری کریں، جہاں پورے پاکستان میں ڈیلیوری دستیاب ہے۔")}</p>
      <Button onClick={() => navigate("/bazar")}>{L("Explore Bazar", "بازار دیکھیں")}</Button>
    </div>
  );
};

export default OutOfAreaCard;
