# Operations lists
- City dispatch changes require explicit city-named confirmation and a returned row matching the prior state; do not cancel offers or change fares. Display actual server dispatch constants rather than ineffective timeout/attempt inputs.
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

# Service supervisors
- Departments are assigned from Team via ServiceDepartmentsDialog (service_manager_categories); service_job_action's staff branch also requires staff_enabled and staff_city_allowed so suspension and city scope apply to job actions as well as assignment.
- Quote approval reconciles only an uncaptured pending service payment to the approved total, recording the previous amount in metadata.

- Service pricing and inspection settings use active-admin RPCs; fixed prices require included scope and zero inspection fee, while new bookings retain immutable pricing/fee snapshots.
- Team access restoration preserves existing scope and reporting supervisor through staff_manage_controls; dialogs identify the selected member separately from the manager dropdown.
- Completed-service collection review is read-only and uses authorized paginated bookings with exact counts; captured timestamps/refunds, held inspection and commission accrual remain separate, never payout permission.
- Post-departure inspection refunds use the active-admin review RPC: worker fault refunds fully, customer-cancellation expenses need private evidence, and retained amounts stay held rather than becoming automatic income or payout.
- ServiceCashControl uses active-admin custody RPCs, exact returned provider/booking/amount and revision checks; changing any attested field resets confirmation, and immediate locks retain failed drafts. Custody never captures payments or authorizes payouts.
- Item ads take the catalog price as the original price and link restaurant dishes as /restaurant/:id?dish=:itemId, which opens and highlights that dish; admin-made ads default to paid, and the food page reads both "home" and legacy "restaurant" placements.

# Operations presentation

- Support tickets are server-filtered into complaints and business-location requests by their reserved description prefix, including legacy requests without GPS; location review never changes pins when closing a ticket.
- Operations retains audit and external delivery tools in secondary expandable sections; preserve existing staff access and action authorization.

# Cities and routes
- Cities are added, removed and configured only in City Settings; cities.delivery_fee is shown as a backup fee because rate cards price orders. Routes show whether a destination city is linked, since unlinked routes are never charged.
