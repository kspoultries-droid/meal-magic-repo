# Delivery location
- With no current or saved location, a signed-in customer reuses the latest order pin for browsing only; the server still decides delivery.

# Authentication
- Role reads are atomic, retried and account-generation scoped; failed reads retain same-account verified access or keep guards pending with retry UI, because network errors are not authorization denials. Successful denials still revoke access.
