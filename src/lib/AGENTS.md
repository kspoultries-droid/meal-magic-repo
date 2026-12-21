# Shared helpers
- Customer-facing delivery amounts and restaurant food value come from firstOrderPromo helpers, because orders.total_amount excludes the EasyLife-funded delivery.
- Checkout's far-address notice (farFromAddress) reads GPS only when already granted and holds the order until the customer answers it; ordering for another place stays allowed, and addressCity labels are display-only because the server quotes from the pin.
- Staff private documents load through a direct authenticated fetch (staffDocument), because functions.invoke decodes image responses as text.
- Food wallet payment: orders.wallet_paid is written only by apply_wallet_to_order (after the voucher, pending orders, whole rupees) and returned by the cancel trigger; payment_method stays "cod" and every cash figure (walletPay/deliveryCash, rider RPCs, ledger) is total minus wallet_paid. Rider-delivered grocery/Bazar cart orders use grocery_cart_orders.wallet_paid through apply_wallet_to_shop_order (cash = final bill minus wallet, never below zero; excess returns on delivery, all of it on cancel/return); courier parcels and ration lists stay cash because the courier collects its own money.

- Cancelled or returned wallet summaries (walletRefunded) use the persisted cancellation and wallet_paid snapshot to show the server refund; hide cash collection without altering the historical bill.

- Receipts share receiptModel for HTML/ESC/POS and one app-level preview across food/shop/ration to prevent cash-summary drift; Web Bluetooth/WebUSB print directly, with RawBT only as Android WebView fallback.
