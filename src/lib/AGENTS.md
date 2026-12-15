# Shared helpers
- Customer-facing delivery amounts and restaurant food value come from firstOrderPromo helpers, because orders.total_amount excludes the EasyLife-funded delivery.
- Checkout's far-address notice is advisory (farFromAddress) and reads GPS only when already granted; ordering for another place stays allowed.
- Staff private documents load through a direct authenticated fetch (staffDocument), because functions.invoke decodes image responses as text.
