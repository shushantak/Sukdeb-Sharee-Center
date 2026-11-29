# Security Specification — Sukdeb Sharee Center Ledger & Invoice System

## 1. Data Invariants
1. **Master Gate & Relational Integrity**: Every `LedgerEntry` under `/parties/{partyId}/entries/{entryId}` must reference an existing parent `/parties/{partyId}` document (`exists(...)` on create) and match `incoming().partyId == partyId`.
2. **Role & Privilege Isolation**: No user may self-assign `role: "admin"` in `/users/{userId}` or create a document in `/admins/{userId}` unless they are already an admin (`isAdmin()`, which includes the verified bootstrapped admin email `shushantak@gmail.com`).
3. **PII Isolation**: Customer/supplier `mobile`, `address`, and `linkedEmail` live only in `/parties/{partyId}` and `/invoices/{invoiceId}`. Public QR verification uses `/invoiceVerifications/{verificationCode}`, which stores zero PII and permits single-document `get` only (`allow list: if false`).
4. **Immutable Ownership & Timestamps**: `createdAt`, `createdBy`, and relational IDs (`uid`, `partyId`, `verificationCode`, `invoiceId`) are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
5. **Strict Bounds & Anti-Shadow-Write**: Every string has `.size()` bounds, IDs match `^[a-zA-Z0-9_\-]+$`, `items` arrays on invoices are bounded to `1..50` elements, and `hasOnly` / `affectedKeys().hasOnly(...)` reject any unexpected ghost fields.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Privilege Escalation**: Non-admin user creating `/users/{uid}` with `{ role: "admin", ... }`.
2. **Shadow Field Injection on Party**: Admin creating `/parties/{partyId}` with extra ghost field `{ isSuperVerified: true }`.
3. **Unverified Email Admin Spoof**: Token claiming admin email with `email_verified: false`.
4. **Cross-Party PII Read**: Signed-in non-admin customer reading another party's `/parties/{otherPartyId}` document.
5. **Blanket List Query Scraping**: Signed-in non-admin running `collection('parties')` list query without matching `linkedEmail`.
6. **Orphaned Ledger Entry**: Creating `/parties/nonexistent_party/entries/e1` where parent `/parties/nonexistent_party` does not exist.
7. **ID Poisoning**: Creating `/parties/` with a 200-char ID or invalid characters (`../bad`).
8. **Invoice Unbounded Array / Type Poisoning**: Creating `/invoices/{id}` with `items: []` or `items.size() > 50` or `items[0]` not a map.
9. **Client Timestamp Forgery**: Creating a ledger entry with backdated `createdAt` instead of `request.time`.
10. **Immutable Field Tampering**: Updating a ledger entry's `createdBy` or `partyId`.
11. **Public Verification Scraping**: Unauthenticated client issuing a `list` query against `/invoiceVerifications`.
12. **Customer Mutating Own Balance**: Linked customer attempting to update `currentDue` or `totalPaid` on `/parties/{partyId}`.
