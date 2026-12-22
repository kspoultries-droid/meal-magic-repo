# Delivery location
- With no current or saved location, a signed-in customer reuses the latest order pin for browsing only; the server still decides delivery.
- Addresses are chosen and typed only in LocationSheet, where PinPicker attaches a map pin to the written text; checkout has no pinless inline edit because the server quotes from the pin, and long geocoded text is shortened for display only.

# Authentication
- Role reads are atomic, retried and account-generation scoped; failed reads retain same-account verified access or keep guards pending with retry UI, because network errors are not authorization denials. Successful denials still revoke access.
