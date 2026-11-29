/**
 * Security Rule Verification Matrix for Sukdeb Sharee Center
 * Maps each of the Dirty Dozen adversarial payloads from security_spec.md
 * to the Firestore rules invariant that enforces PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Admin Privilege Escalation',
    collectionPath: 'users/attacker_uid',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "incoming().role == 'customer' for non-admin creates",
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Party',
    collectionPath: 'parties/party_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidParty(incoming()) checks keys().hasOnly(...)',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    collectionPath: 'parties/party_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 4,
    name: 'Cross-Party PII Read',
    collectionPath: 'parties/other_party',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'existing().linkedEmail == request.auth.token.email || isAdmin()',
  },
  {
    id: 5,
    name: 'Blanket List Query Scraping',
    collectionPath: 'parties',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'allow list evaluates resource.data.linkedEmail == request.auth.token.email',
  },
  {
    id: 6,
    name: 'Orphaned Ledger Entry',
    collectionPath: 'parties/nonexistent/entries/e1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'exists(/databases/$(database)/documents/parties/$(partyId))',
  },
  {
    id: 7,
    name: 'ID Poisoning',
    collectionPath: 'parties/invalid..id',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "isValidId(partyId) enforces ^[a-zA-Z0-9_\\-]+$ and <= 128 chars",
  },
  {
    id: 8,
    name: 'Invoice Unbounded Array / Type Poisoning',
    collectionPath: 'invoices/inv_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'data.items is list && data.items.size() >= 1 && data.items.size() <= 50 && data.items[0] is map',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    collectionPath: 'parties/party_1/entries/e1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    id: 10,
    name: 'Immutable Field Tampering',
    collectionPath: 'parties/party_1/entries/e1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().partyId == existing().partyId && incoming().createdBy == existing().createdBy',
  },
  {
    id: 11,
    name: 'Public Verification Scraping',
    collectionPath: 'invoiceVerifications',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'allow list: if false',
  },
  {
    id: 12,
    name: 'Customer Mutating Own Balance',
    collectionPath: 'parties/party_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'allow update: if ... && isAdmin()',
  },
];
