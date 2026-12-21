import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Printer, ArrowLeft } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RECEIPT_PREVIEW_EVENT, receiptDocument, type ReceiptKind } from "@/lib/receiptPrint";
import { tr } from "@/lib/i18n/tr";
import { toast } from "sonner";
import { AppLauncher } from "@capacitor/app-launcher";
import { Bluetooth, Usb } from "lucide-react";
import { receiptLines, receiptPng, receiptDots, receiptEscPos, rawbtUrl, rawbtIntentUrl } from "@/lib/receiptImage";
import { bluetoothSupported, usbSupported, printerDots, sendToPrinter, printerFailure, type PrinterLink } from "@/lib/thermalPrinter";
import { useCompanySettings } from "@/hooks/useCompanySettings";
import { receiptQrImage } from "@/lib/receiptQr";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function ReceiptPreview() {
  const { data: company } = useCompanySettings();
  const [receipt, setReceipt] = useState<{ html: string; kind: ReceiptKind; order?: any; opts?: any } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [width, setWidth] = useState<58 | 80>(() => {
    try { return localStorage.getItem("receipt_width_dots") === "384" ? 58 : 80; } catch { return 80; }
  });
  const [png, setPng] = useState<string | null>(null);
  const [preparationError, setPreparationError] = useState(false);
  const [busy, setBusy] = useState(false);
  const printing = useRef(false);
  useEffect(() => {
    const open = (event: Event) => {
      setReady(false);
      setPng(null);
      setReceipt((event as CustomEvent).detail);
    };
    window.addEventListener(RECEIPT_PREVIEW_EVENT, open);
    return () => window.removeEventListener(RECEIPT_PREVIEW_EVENT, open);
  }, []);
  const native = Capacitor.isNativePlatform();
  const android = Capacitor.getPlatform() === "android" || /Android/i.test(navigator.userAgent);
  const thermal = android && !!receipt?.order;
  const canBluetooth = !!receipt?.order && bluetoothSupported();
  const canUsb = !!receipt?.order && usbSupported();
  const direct = canBluetooth || canUsb;
  /** The Android app's built-in browser cannot reach printers itself, so a helper app stays as its only route. */
  const helperOnly = thermal && !direct;
  const printDirect = async (link: PrinterLink) => {
    if (!receipt?.order || printing.current) return;
    printing.current = true; setBusy(true);
    try {
      await document.fonts?.ready;
      const qr = receipt.kind === "bill" ? await receiptQrImage() : undefined;
      await sendToPrinter(link, receiptEscPos(receiptLines(receipt.order, receipt.kind, { ...receipt.opts, helpline: company?.helpline_phone }), printerDots(width), qr));
      toast.success(tr("Sent to printer", "پرنٹر کو بھیج دیا گیا"));
    } catch (error) {
      const why = printerFailure(error);
      if (why === "bluetooth_off") toast.error(tr("Turn on Bluetooth on this device, then retry.", "اس آلے کا بلوٹوتھ آن کریں، پھر دوبارہ کوشش کریں۔"));
      else if (why === "not_printer") toast.error(tr("The selected device is not a supported receipt printer. Choose your thermal printer.", "منتخب آلہ رسید پرنٹر نہیں ہے۔ اپنا تھرمل پرنٹر منتخب کریں۔"));
      else if (why === "busy") toast.error(tr("This computer's printer driver is using the printer. Use System print instead.", "اس کمپیوٹر کا ڈرائیور پرنٹر استعمال کر رہا ہے۔ سسٹم پرنٹ استعمال کریں۔"));
      else if (why === "failed") toast.error(link === "usb" ? tr("USB printer did not respond. Check the cable and that it is switched on, then retry.", "USB پرنٹر نے جواب نہیں دیا۔ کیبل اور پرنٹر کا آن ہونا دیکھ کر دوبارہ کوشش کریں۔") : tr("Bluetooth printer did not respond. Check that it is switched on and nearby, then retry.", "بلوٹوتھ پرنٹر نے جواب نہیں دیا۔ پرنٹر آن اور قریب رکھ کر دوبارہ کوشش کریں۔"));
    } finally { printing.current = false; setBusy(false); }
  };
  useEffect(() => {
    let cancelled = false;
    setPng(null);
    setPreparationError(false);
    if (!receipt?.order) return;
    const prepare = async () => {
      try {
        await document.fonts?.ready;
        const qr = receipt.kind === "bill" ? await receiptQrImage() : undefined;
        const image = receiptPng(receiptLines(receipt.order, receipt.kind, { ...receipt.opts, helpline: company?.helpline_phone }), bluetoothSupported() || usbSupported() ? printerDots(width) : receiptDots(width), qr);
        if (!cancelled) setPng(image);
      } catch { if (!cancelled) setPreparationError(true); }
    };
    void prepare();
    return () => { cancelled = true; };
  }, [receipt, width, company?.helpline_phone]);
  const html = receipt?.order ? receiptDocument(receipt.order, receipt.kind, { ...receipt.opts, width, helpline: company?.helpline_phone }) : receipt?.html;
  return <Dialog open={!!receipt} onOpenChange={open => { if (!open) setReceipt(null); }}>
    <DialogContent className="max-w-md w-[calc(100%-2rem)] max-h-[90dvh] p-4" dir="rtl">
      <DialogHeader>
        <DialogTitle>{receipt?.kind === "kitchen" ? tr("Kitchen slip", "کچن سلپ") : receipt?.kind === "picking" ? tr("Picking slip", "پکنگ سلپ") : tr("Bill", "بل")}</DialogTitle>
        <DialogDescription>{direct
          ? tr("Choose the paper size, then print straight to your Bluetooth or USB thermal printer. The first time, pick your printer from the list; no extra app is needed. USB on a phone needs an OTG cable.", "کاغذ کا سائز چنیں، پھر سیدھا اپنے بلوٹوتھ یا USB تھرمل پرنٹر پر پرنٹ کریں۔ پہلی بار فہرست سے اپنا پرنٹر چنیں؛ کسی اضافی ایپ کی ضرورت نہیں۔ فون پر USB کے لیے OTG کیبل چاہیے۔")
          : helperOnly
            ? tr("Direct Bluetooth / USB printing works when you open EasyLife in Chrome. Inside this app, printing needs the RawBT helper app.", "براہِ راست بلوٹوتھ / USB پرنٹ Chrome میں EasyLife کھولنے پر چلتا ہے۔ اس ایپ کے اندر پرنٹ کے لیے RawBT معاون ایپ درکار ہے۔")
            : tr("Choose your thermal paper size, then select your printer in system printing.", "تھرمل کاغذ کا سائز چنیں، پھر سسٹم پرنٹ میں اپنا پرنٹر منتخب کریں۔")}</DialogDescription>
      </DialogHeader>
      <Select value={String(width)} disabled={busy} onValueChange={value => {
        setReady(false); setPng(null); setWidth(value === "80" ? 80 : 58);
        try { localStorage.setItem("receipt_width_dots", value === "80" ? "576" : "384"); } catch { toast.error(tr("Paper preference could not be saved", "کاغذ کی ترجیح محفوظ نہیں ہو سکی")); }
      }}>
        <SelectTrigger aria-label={tr("Receipt paper size", "رسید کے کاغذ کا سائز")}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="58">58mm — {tr("Thermal", "تھرمل")}</SelectItem><SelectItem value="80">80mm — {tr("Thermal", "تھرمل")}</SelectItem></SelectContent>
      </Select>
      {receipt && (thermal ? <div className="h-[42dvh] overflow-auto rounded-md border bg-white p-2">{png ? <img src={png} alt={tr("Receipt preview", "رسید کا پیش منظر")} className="mx-auto h-auto max-w-full" style={{ width: width === 58 ? 219 : 302 }} /> : <p role={preparationError ? "alert" : "status"}>{preparationError ? tr("Receipt image could not be prepared. Close and retry.", "رسید کی تصویر نہیں بن سکی۔ بند کر کے دوبارہ کوشش کریں۔") : tr("Preparing receipt…", "رسید تیار ہو رہی ہے…")}</p>}</div> : <iframe key={width} ref={frame} title={tr("Receipt preview", "رسید کا پیش منظر")} srcDoc={html} sandbox="allow-same-origin allow-modals" onLoad={() => setReady(true)} className="w-full h-[42dvh] border rounded-md bg-background" />)}
      <div className="flex flex-wrap gap-2 justify-end">
        <Button variant="outline" onClick={() => setReceipt(null)}><ArrowLeft className="size-4 me-2" />{tr("Back to orders", "آرڈرز پر واپس")}</Button>
        {canBluetooth && <Button disabled={busy} onClick={() => void printDirect("bluetooth")}><Bluetooth className="size-4 me-2" />{tr("Bluetooth print", "بلوٹوتھ پرنٹ")}</Button>}
        {canUsb && <Button disabled={busy} variant={canBluetooth && android ? "outline" : "default"} onClick={() => void printDirect("usb")}><Usb className="size-4 me-2" />{tr("USB print", "USB پرنٹ")}</Button>}
        {helperOnly && <Button disabled={!png || busy} onClick={async () => {
          if (!png || printing.current) return;
          printing.current = true; setBusy(true);
          try {
            if (native) {
              const result = await AppLauncher.openUrl({ url: rawbtUrl(png) });
              if (!result.completed) throw new Error("Printer app not opened");
            } else { window.location.href = rawbtIntentUrl(png); }
          } catch { toast.error(tr("RawBT could not open. Open EasyLife in Chrome to print directly, or install RawBT.", "RawBT نہیں کھل سکی۔ براہِ راست پرنٹ کے لیے EasyLife کو Chrome میں کھولیں، یا RawBT انسٹال کریں۔")); }
          finally { printing.current = false; setBusy(false); }
        }}><Printer className="size-4 me-2" />{tr("Print with RawBT", "RawBT سے پرنٹ")}</Button>}
        {!thermal && <Button disabled={!ready} variant={direct ? "outline" : "default"} onClick={() => {
          try { frame.current?.contentWindow?.focus(); frame.current?.contentWindow?.print(); }
          catch { toast.error(tr("Printing is unavailable on this device", "اس آلے پر پرنٹ دستیاب نہیں")); }
        }}><Printer className="size-4 me-2" />{tr("System print", "سسٹم پرنٹ")}</Button>}
      </div>
    </DialogContent>
  </Dialog>;
}