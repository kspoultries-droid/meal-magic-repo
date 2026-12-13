# Delivery presentation
- Tracking and confirmation share deliveryPresentation; derive vehicle labels from persisted mode and authorized vehicle metadata, never recalculate dispatch or charges for display.
- Live-map controls require an assigned active local delivery; courier and terminal records retain their own presentation without live GPS claims.
- Restaurant actions use the row-locked restaurant_order_action RPC, not sequential client saves; print only a newly accepted returned result to avoid partial acceptance and duplicate slips.