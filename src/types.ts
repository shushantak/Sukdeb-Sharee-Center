export type Language = 'en' | 'bn';

export type PartyType = 'customer' | 'supplier';

export type UserRole = 'admin' | 'customer' | 'supplier';

export type EntryType = 'sale' | 'payment';

export type InvoiceStatus = 'paid' | 'partial' | 'unpaid' | 'cancelled';

export type AppView =
  | 'overview'
  | 'ledger'
  | 'parties'
  | 'invoices'
  | 'verify'
  | 'users';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: UserRole;
  partyId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Party {
  id: string;
  name: string;
  partyType: PartyType;
  code: string;
  mobile: string;
  address: string;
  linkedEmail: string;
  openingBalance: number;
  totalBilled: number;
  totalPaid: number;
  currentDue: number;
  totalPieces: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerEntry {
  id: string;
  partyId: string;
  partyLinkedEmail: string;
  date: string;
  entryType: EntryType;
  description: string;
  quantity: number;
  price: number;
  total: number;
  payment: number;
  remarks: string;
  invoiceId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InvoiceItem {
  date: string;
  description: string;
  quantity: number;
  price: number;
  amount: number;
  remarks: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  verificationCode: string;
  partyId: string;
  partyName: string;
  partyMobile: string;
  partyAddress: string;
  partyType: PartyType;
  partyLinkedEmail: string;
  issueDate: string;
  dueDate: string;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  shippingCharge: number;
  taxPercent: number;
  taxAmount: number;
  previousDue: number;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  status: InvoiceStatus;
  notes: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InvoiceVerification {
  verificationCode: string;
  invoiceId: string;
  invoiceNumber: string;
  businessName: string;
  partyName: string;
  issueDate: string;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  status: InvoiceStatus;
  itemCount: number;
  totalPieces: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}
