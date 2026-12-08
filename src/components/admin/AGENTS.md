# Operations lists
- Apply status, Karachi date boundaries and sanitized search before bounded server ranges; exact counts drive pagination so historical or active orders are not hidden by a latest-row cap.
- Preserve drafts and expanded records on background refresh, reject obsolete request results, and retain successful rows on read errors; list UX must never change authorized lifecycle actions.

# Ads
- Pick existing authorized businesses/items and derive canonical destinations; copied ad drafts never change catalog prices.
- Preview the prepared creative, verify image readability before save, retain uploaded URLs on record errors and lock duplicate submissions so upload failures cannot publish imageless ads.

# Catalog review
- Share local barcode decoding between shop setup and admin review; decoded numbers are draft evidence, never automatic photo verification or a replacement for server uniqueness.
- Advance review only after an authorized save returns a row; keep failed drafts and the selected review queue intact.
# Shop products
- Grocery/Bazar approval is protected independently of daily availability; use the reasoned set_shop_approval RPC, never an owner toggle, for platform decisions.
- Products open in a per-shop dialog; save the row first, then attach the photo via the product-ID upload helper so upload failures keep the product.
