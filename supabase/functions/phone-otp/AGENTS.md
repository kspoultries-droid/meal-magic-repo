# Phone OTP
- Phone OTP uses the phone-otp function: random HMAC-stored 6-digit codes sent through the owner's Android SIM gateway (TextBee secrets), rate/attempt limits and verified-phone records in service-only webauthn_challenges because profiles.phone_verified is user-writable; phone sign-in never resets passwords of email accounts.
- Keep SMS payload preparation in phone-otp/smsPayload.ts so transport formatting is testable without sending SMS; plain messages omit the domain-bound WebOTP footer.
- Linking sends pass their purpose; sendGuard refuses a number verified on another account before any SMS and caps refusals per account, so no code is wasted and numbers cannot be looked up in bulk.
