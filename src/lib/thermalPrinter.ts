/**
 * Direct ESC/POS thermal printing from the browser (Web Bluetooth / WebUSB), no helper app.
 * Receipts are sent as a 1-bit raster so Urdu prints exactly as previewed.
 */
const ESC = 0x1b, GS = 0x1d;
export type PaperWidth = 58 | 80;
export type PrinterLink = "bluetooth" | "usb";

/** Printable dots: 58mm heads are 384 wide; low-cost 80mm heads clip beyond about 504. */
export const printerDots = (width: PaperWidth) => (width === 80 ? 504 : 384);

export const bluetoothSupported = () => typeof navigator !== "undefined" && !!(navigator as any).bluetooth;
export const usbSupported = () => typeof navigator !== "undefined" && !!(navigator as any).usb;

/** RGBA pixels → ESC/POS: init, raster bands (GS v 0), feed and cut. Width is trimmed to whole bytes. */
export const escPosRaster = (image: { data: ArrayLike<number>; width: number; height: number }, bandRows = 48): Uint8Array => {
  const bw = Math.floor(image.width / 8), h = image.height;
  if (!bw || !h) throw new Error("Empty receipt image");
  const parts: number[] = [ESC, 0x40, ESC, 0x61, 0];
  for (let top = 0; top < h; top += bandRows) {
    const rows = Math.min(bandRows, h - top);
    const raster = new Uint8Array(rows * bw);
    let usedWidth = 1;
    for (let y = top; y < top + rows; y++) for (let bx = 0; bx < bw; bx++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const i = (y * image.width + bx * 8 + bit) * 4;
        const alpha = image.data[i + 3] ?? 255;
        if (alpha > 127 && image.data[i] + image.data[i + 1] + image.data[i + 2] < 384) byte |= 0x80 >> bit;
      }
      raster[(y - top) * bw + bx] = byte;
      if (byte) usedWidth = Math.max(usedWidth, bx + 1);
    }
    // Omit only white columns on the right. Keep every row and left offset,
    // preserving QR/text geometry and feed without sending empty full-width data.
    parts.push(GS, 0x76, 0x30, 0x00, usedWidth & 0xff, usedWidth >> 8, rows & 0xff, rows >> 8);
    for (let row = 0; row < rows; row++) for (let bx = 0; bx < usedWidth; bx++) parts.push(raster[row * bw + bx]);
  }
  // Extra feed is a conservative default, not a hardware cut guarantee.
  parts.push(ESC, 0x64, 8, GS, 0x56, 0x42, 0x00);
  return Uint8Array.from(parts);
};

const PRINTER_SERVICES: (number | string)[] = [0x18f0, 0xff00, 0xffe0, "49535343-fe7d-4ae5-8fa9-9fafd205e455", "e7810a71-73ae-499d-8c15-faa9aef0c3f2"];
const DEVICE_KEY = "thermal_bt_device";
let btDevice: any = null;
let usbDevice: any = null;

const pickBluetooth = async () => {
  const bt = (navigator as any).bluetooth;
  let saved = ""; try { saved = localStorage.getItem(DEVICE_KEY) || ""; } catch { /* storage blocked */ }
  const granted = saved ? await bt.getDevices?.().catch(() => []) : [];
  const known = (granted || []).find((d: any) => d?.id === saved);
  if (known) return known;
  return bt.requestDevice({ acceptAllDevices: true, optionalServices: PRINTER_SERVICES });
};

const writableCharacteristic = async (server: any) => {
  for (const id of PRINTER_SERVICES) {
    try {
      const service = await server.getPrimaryService(id);
      for (const ch of await service.getCharacteristics()) if (ch.properties.write || ch.properties.writeWithoutResponse) return ch;
    } catch { /* service absent on this printer */ }
  }
  throw new Error("NOT_A_PRINTER");
};

export const sendBluetoothBytes = async (bytes: Uint8Array) => {
  if (!bluetoothSupported()) throw new Error("UNSUPPORTED");
  const device = btDevice?.gatt ? btDevice : await pickBluetooth();
  let server: any;
  try {
    server = await device.gatt.connect();
    const ch = await writableCharacteristic(server);
    for (let i = 0; i < bytes.length; i += 180) {
      const slice = bytes.slice(i, i + 180);
      if (ch.properties.write) await ch.writeValueWithResponse(slice);
      else { await ch.writeValueWithoutResponse(slice); await new Promise(r => setTimeout(r, 15)); }
    }
    btDevice = device;
    try { localStorage.setItem(DEVICE_KEY, device.id || ""); } catch { /* storage blocked */ }
  } catch (error) {
    btDevice = null;
    try { localStorage.removeItem(DEVICE_KEY); } catch { /* storage blocked */ }
    throw error;
  } finally { try { server?.disconnect(); } catch { /* already closed */ } }
};

const pickUsb = async () => {
  const usb = (navigator as any).usb;
  const granted = (await usb.getDevices?.().catch(() => [])) || [];
  if (granted.length === 1) return granted[0];
  return usb.requestDevice({ filters: [] });
};

export const sendUsbBytes = async (bytes: Uint8Array) => {
  if (!usbSupported()) throw new Error("UNSUPPORTED");
  const device = usbDevice || await pickUsb();
  let claimed: number | null = null;
  try {
    if (!device.opened) await device.open();
    if (device.configuration === null) await device.selectConfiguration(1);
    let out: number | null = null;
    for (const iface of device.configuration.interfaces) {
      const endpoint = iface.alternate.endpoints.find((e: any) => e.direction === "out" && e.type === "bulk");
      if (!endpoint) continue;
      await device.claimInterface(iface.interfaceNumber);
      claimed = iface.interfaceNumber; out = endpoint.endpointNumber; break;
    }
    if (out === null) throw new Error("NOT_A_PRINTER");
    for (let i = 0; i < bytes.length; i += 4096) await device.transferOut(out, bytes.slice(i, i + 4096));
    usbDevice = device;
  } catch (error) {
    usbDevice = null;
    // A remembered non-printer would be reused forever; forgetting it brings the chooser back.
    if (String((error as any)?.message).includes("NOT_A_PRINTER")) { try { await device.forget?.(); } catch { /* older browser */ } }
    throw error;
  }
  finally {
    try { if (claimed !== null) await device.releaseInterface(claimed); } catch { /* released */ }
    try { await device.close(); } catch { /* closed */ }
  }
};

export const sendToPrinter = (link: PrinterLink, bytes: Uint8Array) => (link === "usb" ? sendUsbBytes(bytes) : sendBluetoothBytes(bytes));

/** "cancelled" = the owner closed the device chooser; nothing failed. */
export const printerFailure = (error: unknown): "cancelled" | "bluetooth_off" | "not_printer" | "busy" | "failed" => {
  const name = (error as any)?.name, text = String((error as any)?.message || error).toLowerCase();
  if (text.includes("adapter")) return "bluetooth_off";
  if (text.includes("cancel") || text.includes("no device selected")) return "cancelled";
  if (text.includes("not_a_printer")) return "not_printer";
  if (name === "SecurityError" || text.includes("claim") || text.includes("access denied") || text.includes("protected")) return "busy";
  return "failed";
};
