# Security Specification — NRej Travelling Agency

## 1. Data Invariants

1. **Global Default Deny**: Any path not explicitly matched is denied for all `read` and `write` operations.
2. **Admin Verification & Anti-Spoofing**: Admin privileges require `request.auth != null`, `request.auth.token.email_verified == true`, and either the bootstrapped admin email (`ramh21202003@gmail.com`) or an existing `/admins/$(request.auth.uid)` record. Unverified email tokens are always rejected.
3. **PII Isolation on Bookings**: `/bookings/{bookingId}` contains customer PII (`customerName`, `mobile`, `email`). While public visitors may submit (`create`) a booking inquiry with initial status `'new'` and `request.time` timestamps, reading (`get`, `list`), updating, and deleting inquiries is strictly restricted to `isAdmin()`.
4. **Strict Schema & Volumetric Bounds**: Every string field enforces `.size() >= min && .size() <= max` matching `firebase-blueprint.json`. Every array field enforces `.size() <= 15` and validates element type.
5. **Temporal & Immortal Field Integrity**: `createdAt` must equal `request.time` on `create` and remain immutable (`incoming().createdAt == existing().createdAt`) on `update`. `updatedAt` must equal `request.time` on every write.
6. **Terminal State Locking**: Booking inquiries in terminal states (`'completed'` or `'cancelled'`) cannot be updated by non-admins, and even admin status transitions must explicitly follow the action-based `affectedKeys().hasOnly(...)` gate.

## 2. The "Dirty Dozen" Payloads

1. **Shadow Field Injection on Booking Create**: Adding `"isVerifiedAdmin": true` to a `/bookings/{bookingId}` create payload.
2. **Status Shortcutting on Booking Create**: Creating a booking inquiry with `"status": "confirmed"` instead of `"new"`.
3. **Timestamp Forgery on Booking Create**: Supplying a past or future `createdAt` timestamp instead of `request.time`.
4. **PII Blanket Read Attack**: Non-admin authenticated user attempting `get` or `list` on `/bookings/{bookingId}`.
5. **Unverified Admin Email Spoof**: User with `email: "ramh21202003@gmail.com"` but `email_verified: false` attempting to update `/packages/pkg-1`.
6. **ID Poisoning Attack**: Creating a booking document with a 300-character ID or special characters (`../admin`).
7. **Denial-of-Wallet String Overflow**: Submitting a booking inquiry with a 50,000-character `requirements` string.
8. **Invalid Package Price Mutation**: Non-admin user attempting to lower `/packages/pkg-1` price from `2099` to `1`.
9. **Immortal Field Tampering**: Admin updating a package while modifying `createdAt`.
10. **Array Overflow Attack**: Admin creating a package with 50 items in `includes` (exceeding max 15) or non-string first element.
11. **Self-Assigned Admin Escalation**: Regular authenticated user attempting to write their own UID into `/admins/{uid}`.
12. **Value Poisoning on Update**: Admin updating only `status` on `/bookings/{bookingId}` with an invalid value `"hacked"` or non-string type.
