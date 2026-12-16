# Database migrations
- Order rows (food, grocery cart, ration list, service booking) remove their uncaptured payment, rider offers and staff case through delete triggers, and refuse hard deletion once a captured payment or ledger transaction exists; order_kind/order_id tables have no cascading foreign key, so cancel money-touched orders instead.
