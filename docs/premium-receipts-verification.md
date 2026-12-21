# EasyLife premium receipts

- EasyLife is the prominent brand. Business names identify the order only; no merchant advertising. New promotional copy: EasyLife کے ساتھ آسان خریداری / کھانا • گروسری • بازار. Services are not advertised as available.
- One receipt model drives HTML and ESC/POS; one app-level dialog serves food, grocery/Bazar cart and ration reference slips. Food kitchen/picking receipts omit amounts and marketing footer.
- Customer receipt displays persisted total/final amount, customer-paid delivery, recorded discount, wallet payment/refund and remaining COD or recorded collected cash. Courier parcels never claim rider collection. Initial shop bills are explicitly provisional.
- Shop print refreshes the authorized exact store/order and packing lines, including substitutes and unavailable items; errors block stale printing. No writes or new financial rules.
- Photo ration lists keep original images/system printing. A separate EasyLife thermal parcel reference has no payable total; it does not replace the customer's approved receipt.
- Public install QR is rendered locally with quiet zone and no private order data. Only a valid configured company helpline prints. No invented tax amount is added from a mutable restaurant setting.
- Conservative bottom raster margin 96 dots plus ESC d 8, then cut command. Physical tear-bar dimensions and cutter support are not inferred from a photo; real hardware must verify feed/cut.

## Automated verification
- Full Vitest run: 126 suites, 644 tests passed.
- Relevant receipt/picking accounting and failed-read tests passed. QR image load and SVG namespace covered by the browser raster/decoder checks.
- Browser: desktop 1280×1800 and Android-like 411×709, actual shared dialog and ShopOrderPrint with intercepted read-only sample rows. Food 58/80mm USB raster; shop Bluetooth raster; kitchen/picking and courier presentation. Six emitted ESC/POS rasters decoded back to the correct public install URL with zxing-cpp.
- Hardware APIs simulated: no real USB/Bluetooth connection, paper print or cutter test. No real orders/payments created or edited. No backend schema or functions changed.
- Image output reviewed: long names wrap, EasyLife prominent, wallet/cash separated, footer and QR inside canvas with blank bottom margin.
