# Security Specification — Wahat Alaa El-Din Firestore Rules

## 1. Data Invariants
1. **Default Deny**: Every unspecified path in Firestore is denied for read and write.
2. **Menu Integrity**: Customers can read `/menu/{itemId}` (`get`, `list`), while only verified admins (`isAdmin()`) can create, update, or delete menu dishes. All string fields enforce explicit `.size()` bounds and category allowlists.
3. **Settings Integrity**: Customers can read `/settings/store` (`get` only, no `list`) to obtain branch WhatsApp numbers. Only verified admins (`isAdmin()`) can create or update `/settings/store`.
4. **Order PII Isolation**: Customer orders in `/orders/{orderId}` contain PII (`customerName`, `phone`, `address`). Unauthenticated or non-admin users can NEVER `get`, `list`, `update`, or `delete` any order. Customers may only `create` an order with strict schema validation, server-verified `createdAt == request.time`, forced initial `status == 'جديد'`, valid `orderType` (`delivery | pickup | table`), valid `branchId`, and bounded `items` (`1..40`).
5. **Terminal Order Locking**: Once an order reaches terminal status `'تم التسليم'`, updates are restricted to `isAdmin()` overrides.
6. **Privilege Escalation Prevention**: `/admins/{uid}` cannot be created, updated, or deleted from client SDKs; admin identity relies on verified email (`request.auth.token.email == 'lala.tamer3hsh@gmail.com' && request.auth.token.email_verified == true`) or existing `/admins/{uid}` doc.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field on Order Create**: `{ ..., isAdmin: true }` -> Rejected by `hasOnly(...)`.
2. **Spoofed Status on Order Create**: `{ ..., status: 'تم التسليم' }` -> Rejected (`status == 'جديد'` required).
3. **Spoofed Timestamp on Order Create**: `{ ..., createdAt: '2020-01-01T00:00:00Z' }` -> Rejected (`createdAt == request.time` required).
4. **Oversized ID Poisoning**: `/orders/${'a'.repeat(500)}` -> Rejected by `isValidId(orderId)`.
5. **Unbounded Items Array**: `{ ..., items: [/* 50 items */] }` -> Rejected (`items.size() <= 40` required).
6. **Non-Map Item Element**: `{ ..., items: ['invalid'] }` -> Rejected (`items[0] is map` required).
7. **Unauthorized Order Read (PII Leak)**: Non-admin `getDoc('/orders/ORD-123')` -> Rejected (`isAdmin()` required).
8. **Unauthorized Order List Scraping**: Non-admin `getDocs('/orders')` -> Rejected (`isAdmin()` required).
9. **Unauthorized Menu Mutation**: Non-admin `updateDoc('/menu/siniya-1', { price: 1 })` -> Rejected (`isAdmin()` required).
10. **Email Unverified Admin Spoof**: Token with `email: 'lala.tamer3hsh@gmail.com', email_verified: false` -> Rejected (`email_verified == true` required).
11. **Self-Assigned Admin Document**: Authenticated user `setDoc('/admins/' + uid, { email: '...' })` -> Rejected (`allow write: if false`).
12. **Invalid Order Type / Branch Poisoning**: `{ ..., branchId: 'unknown', orderType: 'hack' }` -> Rejected by enum allowlists.
