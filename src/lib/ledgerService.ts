import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Invoice,
  InvoiceItem,
  InvoiceStatus,
  InvoiceVerification,
  LedgerEntry,
  Party,
  PartyType,
  UserProfile,
  UserRole,
} from '../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function safeNum(value: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function isValidIsoDate(dateStr: string): boolean {
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateStr);
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function syncUserProfileOnLogin(adminEmail: string): Promise<{
  profile: UserProfile;
  isAdmin: boolean;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('No authenticated user');
  }

  const uid = currentUser.uid;
  const email = clampString((currentUser.email || '').toLowerCase(), 160);
  const displayName = clampString(currentUser.displayName || email.split('@')[0] || 'User', 120);
  const photoURL = clampString(currentUser.photoURL || '', 500);

  const isBootstrappedAdmin =
    currentUser.emailVerified && email === adminEmail.toLowerCase();

  let isAdminDoc = false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    isAdminDoc = adminSnap.exists();
  } catch {
    isAdminDoc = false;
  }

  const isAdmin = isBootstrappedAdmin || isAdminDoc;
  const userRef = doc(db, 'users', uid);

  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      const role: UserRole = isAdmin ? 'admin' : 'customer';
      const newProfile: UserProfile = {
        uid,
        displayName,
        email,
        photoURL,
        role,
        partyId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, newProfile);
      return { profile: { ...newProfile }, isAdmin };
    }

    const existing = userSnap.data() as UserProfile;
    await updateDoc(userRef, {
      displayName,
      photoURL,
      updatedAt: serverTimestamp(),
    });
    return {
      profile: { ...existing, displayName, photoURL },
      isAdmin: isAdmin || existing.role === 'admin',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function createParty(input: {
  name: string;
  partyType: PartyType;
  code: string;
  mobile: string;
  address: string;
  linkedEmail: string;
  openingBalance: number;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const id = makeSafeId('PTY');
  const opening = safeNum(input.openingBalance);
  const payload = {
    name: clampString(input.name, 140),
    partyType: input.partyType,
    code: clampString(input.code, 40),
    mobile: clampString(input.mobile, 30),
    address: clampString(input.address, 300),
    linkedEmail: clampString(input.linkedEmail.toLowerCase(), 160),
    openingBalance: opening,
    totalBilled: 0,
    totalPaid: 0,
    currentDue: opening,
    totalPieces: 0,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'parties', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `parties/${id}`);
  }
}

export async function updateParty(
  partyId: string,
  input: {
    name: string;
    partyType: PartyType;
    code: string;
    mobile: string;
    address: string;
    linkedEmail: string;
    openingBalance: number;
  }
): Promise<void> {
  try {
    const entriesSnap = await getDocs(collection(db, 'parties', partyId, 'entries'));
    let totalBilled = 0;
    let totalPaid = 0;
    let totalPieces = 0;
    const normalizedEmail = clampString(input.linkedEmail.toLowerCase(), 160);

    const batch = writeBatch(db);
    entriesSnap.forEach((d) => {
      const entry = d.data() as LedgerEntry;
      totalBilled += safeNum(entry.total);
      totalPaid += safeNum(entry.payment);
      totalPieces += safeNum(entry.quantity);
      if (entry.partyLinkedEmail !== normalizedEmail) {
        batch.update(d.ref, {
          partyLinkedEmail: normalizedEmail,
          updatedAt: serverTimestamp(),
        });
      }
    });

    const opening = safeNum(input.openingBalance);
    const currentDue = safeNum(opening + totalBilled - totalPaid);

    batch.update(doc(db, 'parties', partyId), {
      name: clampString(input.name, 140),
      partyType: input.partyType,
      code: clampString(input.code, 40),
      mobile: clampString(input.mobile, 30),
      address: clampString(input.address, 300),
      linkedEmail: normalizedEmail,
      openingBalance: opening,
      totalBilled: safeNum(totalBilled),
      totalPaid: safeNum(totalPaid),
      currentDue,
      totalPieces: safeNum(totalPieces),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `parties/${partyId}`);
  }
}

export async function recalculatePartyTotals(partyId: string): Promise<void> {
  try {
    const partyRef = doc(db, 'parties', partyId);
    const partySnap = await getDoc(partyRef);
    if (!partySnap.exists()) return;
    const party = partySnap.data() as Party;

    const entriesSnap = await getDocs(collection(db, 'parties', partyId, 'entries'));
    let totalBilled = 0;
    let totalPaid = 0;
    let totalPieces = 0;

    entriesSnap.forEach((docSnap) => {
      const entry = docSnap.data() as LedgerEntry;
      totalBilled += safeNum(entry.total);
      totalPaid += safeNum(entry.payment);
      totalPieces += safeNum(entry.quantity);
    });

    const currentDue = safeNum(safeNum(party.openingBalance) + totalBilled - totalPaid);

    await updateDoc(partyRef, {
      totalBilled: safeNum(totalBilled),
      totalPaid: safeNum(totalPaid),
      currentDue,
      totalPieces: safeNum(totalPieces),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `parties/${partyId}`);
  }
}

export async function addLedgerEntry(
  party: Party,
  input: {
    date: string;
    entryType: 'sale' | 'payment';
    description: string;
    quantity: number;
    price: number;
    payment: number;
    remarks: string;
    invoiceId?: string;
  }
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const entryId = makeSafeId('ENT');
  const quantity = input.entryType === 'payment' ? 0 : Math.max(0, safeNum(input.quantity));
  const price = input.entryType === 'payment' ? 0 : Math.max(0, safeNum(input.price));
  const total = input.entryType === 'payment' ? 0 : safeNum(quantity * price);
  const payment = Math.max(0, safeNum(input.payment));
  const safeDate = isValidIsoDate(input.date) ? input.date : todayIsoDate();

  const payload = {
    partyId: party.id,
    partyLinkedEmail: clampString((party.linkedEmail || '').toLowerCase(), 160),
    date: safeDate,
    entryType: input.entryType,
    description: clampString(
      input.description || (input.entryType === 'payment' ? 'Payment' : 'Sharee Lot'),
      200
    ),
    quantity,
    price,
    total,
    payment,
    remarks: clampString(input.remarks || '', 160),
    invoiceId: clampString(input.invoiceId || '', 128),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'parties', party.id, 'entries', entryId), payload);
    await recalculatePartyTotals(party.id);
    return entryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `parties/${party.id}/entries/${entryId}`);
  }
}

export async function updateLedgerEntry(
  party: Party,
  entryId: string,
  input: {
    date: string;
    entryType: 'sale' | 'payment';
    description: string;
    quantity: number;
    price: number;
    payment: number;
    remarks: string;
  }
): Promise<void> {
  const quantity = input.entryType === 'payment' ? 0 : Math.max(0, safeNum(input.quantity));
  const price = input.entryType === 'payment' ? 0 : Math.max(0, safeNum(input.price));
  const total = input.entryType === 'payment' ? 0 : safeNum(quantity * price);
  const payment = Math.max(0, safeNum(input.payment));
  const safeDate = isValidIsoDate(input.date) ? input.date : todayIsoDate();

  try {
    await updateDoc(doc(db, 'parties', party.id, 'entries', entryId), {
      partyLinkedEmail: clampString((party.linkedEmail || '').toLowerCase(), 160),
      date: safeDate,
      entryType: input.entryType,
      description: clampString(input.description || 'Entry', 200),
      quantity,
      price,
      total,
      payment,
      remarks: clampString(input.remarks || '', 160),
      updatedAt: serverTimestamp(),
    });
    await recalculatePartyTotals(party.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `parties/${party.id}/entries/${entryId}`);
  }
}

export async function deleteLedgerEntry(partyId: string, entryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'parties', partyId, 'entries', entryId));
    await recalculatePartyTotals(partyId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `parties/${partyId}/entries/${entryId}`);
  }
}

export async function deletePartyAndEntries(partyId: string): Promise<void> {
  try {
    const entriesSnap = await getDocs(collection(db, 'parties', partyId, 'entries'));
    const batch = writeBatch(db);
    entriesSnap.forEach((entryDoc) => batch.delete(entryDoc.ref));
    batch.delete(doc(db, 'parties', partyId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `parties/${partyId}`);
  }
}

async function generateUniqueVerificationCode(issueDate: string): Promise<string> {
  const safeDate = isValidIsoDate(issueDate) ? issueDate : todayIsoDate();
  const dd = safeDate.slice(8, 10);
  const mm = safeDate.slice(5, 7);
  const prefix = `${dd}${mm}`;

  for (let attempt = 0; attempt < 5; attempt++) {
    const randomSix = String(Math.floor(100000 + Math.random() * 900000));
    const candidate = `${prefix}${randomSix}`;
    try {
      const existingSnap = await getDoc(doc(db, 'invoiceVerifications', candidate));
      if (!existingSnap.exists()) {
        return candidate;
      }
    } catch {
      return candidate;
    }
  }

  const fallbackSix = String(Date.now()).slice(-6);
  return `${prefix}${fallbackSix}`;
}

export async function createInvoiceAtomic(input: {
  party: Party;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string;
  items: InvoiceItem[];
  discount: number;
  shippingCharge: number;
  taxPercent: number;
  previousDue: number;
  paidAmount: number;
  notes: string;
  alsoAddToLedger: boolean;
}): Promise<{ invoiceId: string; verificationCode: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const safeItems = input.items.slice(0, 50).map((item) => {
    const quantity = Math.max(0, safeNum(item.quantity));
    const price = Math.max(0, safeNum(item.price));
    return {
      date: isValidIsoDate(item.date) ? item.date : input.issueDate,
      description: clampString(item.description || 'Sharee Lot', 180),
      quantity,
      price,
      amount: safeNum(quantity * price),
      remarks: clampString(item.remarks || '', 120),
    };
  });

  if (safeItems.length === 0) {
    throw new Error('At least one line item is required');
  }

  const subtotal = safeNum(safeItems.reduce((acc, it) => acc + it.amount, 0));
  const discount = Math.max(0, safeNum(input.discount));
  const shippingCharge = Math.max(0, safeNum(input.shippingCharge));
  const taxPercent = Math.max(0, safeNum(input.taxPercent));
  const taxableBase = Math.max(0, subtotal - discount + shippingCharge);
  const taxAmount = safeNum((taxableBase * taxPercent) / 100);
  const previousDue = safeNum(input.previousDue);
  const grandTotal = safeNum(taxableBase + taxAmount + previousDue);
  const paidAmount = Math.max(0, safeNum(input.paidAmount));
  const dueAmount = safeNum(grandTotal - paidAmount);

  let status: InvoiceStatus = 'unpaid';
  if (dueAmount <= 0) status = 'paid';
  else if (paidAmount > 0) status = 'partial';

  const invoiceId = makeSafeId('INV');
  const issueDate = isValidIsoDate(input.issueDate) ? input.issueDate : todayIsoDate();
  const verificationCode = await generateUniqueVerificationCode(issueDate);
  const totalPieces = safeNum(safeItems.reduce((acc, it) => acc + it.quantity, 0));

  const invoicePayload = {
    invoiceNumber: clampString(input.invoiceNumber, 60),
    verificationCode,
    partyId: input.party.id,
    partyName: clampString(input.party.name, 140),
    partyMobile: clampString(input.party.mobile, 30),
    partyAddress: clampString(input.party.address, 300),
    partyType: input.party.partyType,
    partyLinkedEmail: clampString((input.party.linkedEmail || '').toLowerCase(), 160),
    issueDate,
    dueDate: clampString(input.dueDate || '', 20),
    items: safeItems,
    subtotal,
    discount,
    shippingCharge,
    taxPercent,
    taxAmount,
    previousDue,
    grandTotal,
    paidAmount,
    dueAmount,
    status,
    notes: clampString(input.notes || '', 600),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const verificationPayload = {
    verificationCode,
    invoiceId,
    invoiceNumber: clampString(input.invoiceNumber, 60),
    businessName: 'SUKDEB SHAREE CENTER',
    partyName: clampString(input.party.name, 140),
    issueDate,
    grandTotal,
    paidAmount,
    dueAmount,
    status,
    itemCount: safeItems.length,
    totalPieces,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'invoices', invoiceId), invoicePayload);
    batch.set(doc(db, 'invoiceVerifications', verificationCode), verificationPayload);

    if (input.alsoAddToLedger) {
      const ledgerAmount = safeNum(taxableBase + taxAmount);
      const entryId = makeSafeId('ENT');
      batch.set(doc(db, 'parties', input.party.id, 'entries', entryId), {
        partyId: input.party.id,
        partyLinkedEmail: clampString((input.party.linkedEmail || '').toLowerCase(), 160),
        date: issueDate,
        entryType: 'sale',
        description: clampString(`Invoice ${input.invoiceNumber} (${safeItems.length} lots)`, 200),
        quantity: totalPieces,
        price: totalPieces > 0 ? safeNum(ledgerAmount / totalPieces) : ledgerAmount,
        total: ledgerAmount,
        payment: paidAmount,
        remarks: clampString(verificationCode, 160),
        invoiceId,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    if (input.alsoAddToLedger) {
      await recalculatePartyTotals(input.party.id);
    }
    return { invoiceId, verificationCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `invoices/${invoiceId}`);
  }
}

export async function updateInvoicePayment(
  invoice: Invoice,
  newPaidAmount: number,
  notes?: string
): Promise<void> {
  const paidAmount = Math.max(0, safeNum(newPaidAmount));
  const dueAmount = safeNum(invoice.grandTotal - paidAmount);
  let status: InvoiceStatus = 'unpaid';
  if (dueAmount <= 0) status = 'paid';
  else if (paidAmount > 0) status = 'partial';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invoices', invoice.id), {
      paidAmount,
      dueAmount,
      status,
      notes: clampString(notes ?? invoice.notes ?? '', 600),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'invoiceVerifications', invoice.verificationCode), {
      paidAmount,
      dueAmount,
      status,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `invoices/${invoice.id}`);
  }
}

export async function lookupInvoiceVerification(
  codeOrUrl: string
): Promise<InvoiceVerification | null> {
  let code = codeOrUrl.trim();
  if (code.includes('verify=')) {
    try {
      const parsed = new URL(code.startsWith('http') ? code : `https://example.com/${code}`);
      code = parsed.searchParams.get('verify') || code;
    } catch {
      const match = code.match(/verify=([a-zA-Z0-9_\-]+)/);
      if (match) code = match[1];
    }
  }
  code = code.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!code) return null;

  try {
    const snap = await getDoc(doc(db, 'invoiceVerifications', code));
    if (!snap.exists()) return null;
    return snap.data() as InvoiceVerification;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `invoiceVerifications/${code}`);
  }
}

export async function adminUpdateUserRoleAndParty(
  targetUser: UserProfile,
  role: UserRole,
  partyId: string
): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) throw new Error('Authentication required');

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUser.uid), {
      role,
      partyId: clampString(partyId, 128),
      updatedAt: serverTimestamp(),
    });

    if (role === 'admin') {
      batch.set(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: clampString(targetUser.email.toLowerCase(), 160),
        addedBy: currentUid,
        createdAt: serverTimestamp(),
      });
    } else if (targetUser.uid !== currentUid) {
      batch.delete(doc(db, 'admins', targetUser.uid));
    }

    // If linked to a party, also store their email on that party so RBAC rules grant read access
    if (partyId) {
      batch.update(doc(db, 'parties', partyId), {
        linkedEmail: clampString(targetUser.email.toLowerCase(), 160),
        updatedAt: serverTimestamp(),
      });
      const entriesSnap = await getDocs(collection(db, 'parties', partyId, 'entries'));
      entriesSnap.forEach((entryDoc) => {
        batch.update(entryDoc.ref, {
          partyLinkedEmail: clampString(targetUser.email.toLowerCase(), 160),
          updatedAt: serverTimestamp(),
        });
      });
      const invSnap = await getDocs(
        query(collection(db, 'invoices'), where('partyId', '==', partyId))
      );
      invSnap.forEach((invDoc) => {
        batch.update(invDoc.ref, {
          partyLinkedEmail: clampString(targetUser.email.toLowerCase(), 160),
          updatedAt: serverTimestamp(),
        });
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`);
  }
}

export async function seedSampleSheetData(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const skdId = 'PTY_SKD_SHEET';
  const majedulId = 'PTY_MAJEDUL_SHEET';
  const lalmiahId = 'PTY_LALMIAH_SHEET';
  const shaidId = 'PTY_SHAID_SHEET';

  const sampleEntries: Array<{
    date: string;
    entryType: 'sale' | 'payment';
    description: string;
    quantity: number;
    price: number;
    payment: number;
    remarks: string;
  }> = [
    { date: '2026-10-01', entryType: 'sale', description: 'Jori', quantity: 60, price: 600, payment: 0, remarks: '' },
    { date: '2026-10-01', entryType: 'sale', description: 'Mamun', quantity: 70, price: 660, payment: 0, remarks: '' },
    { date: '2026-10-01', entryType: 'sale', description: 'Rakib', quantity: 14, price: 760, payment: 0, remarks: '' },
    { date: '2026-10-01', entryType: 'sale', description: 'Shamim', quantity: 40, price: 850, payment: 0, remarks: '3Cartun' },
    { date: '2026-10-01', entryType: 'sale', description: 'Rofiqul', quantity: 20, price: 850, payment: 0, remarks: '1153' },
    { date: '2026-10-04', entryType: 'sale', description: 'Majedul', quantity: 60, price: 950, payment: 0, remarks: '' },
    { date: '2026-10-04', entryType: 'sale', description: 'Shamim', quantity: 30, price: 850, payment: 0, remarks: '9Cartun' },
    { date: '2026-10-08', entryType: 'sale', description: 'Jori', quantity: 250, price: 600, payment: 0, remarks: '' },
    { date: '2026-10-14', entryType: 'sale', description: 'Am', quantity: 10, price: 850, payment: 0, remarks: '4Car' },
    { date: '2026-11-08', entryType: 'payment', description: 'Payment', quantity: 0, price: 0, payment: 282400, remarks: 'Bank Transfer' },
    { date: '2026-11-15', entryType: 'payment', description: 'Payment', quantity: 0, price: 0, payment: 150000, remarks: 'Cash Deposit' },
  ];

  const skdTotalBilled = sampleEntries.reduce((s, r) => s + r.quantity * r.price, 0);
  const skdTotalPaid = sampleEntries.reduce((s, r) => s + r.payment, 0);
  const skdTotalPieces = sampleEntries.reduce((s, r) => s + r.quantity, 0);

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'parties', skdId), {
      name: 'S.K.D',
      partyType: 'customer',
      code: 'SKD-01',
      mobile: '8926400990',
      address: 'Fulia, Buicha Basak Para, Shantipur, Nadia',
      linkedEmail: '',
      openingBalance: 0,
      totalBilled: skdTotalBilled,
      totalPaid: skdTotalPaid,
      currentDue: skdTotalBilled - skdTotalPaid,
      totalPieces: skdTotalPieces,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    sampleEntries.forEach((row, idx) => {
      const eId = `ENT_SKD_${idx + 1}`;
      batch.set(doc(db, 'parties', skdId, 'entries', eId), {
        partyId: skdId,
        partyLinkedEmail: '',
        date: row.date,
        entryType: row.entryType,
        description: row.description,
        quantity: row.quantity,
        price: row.price,
        total: row.quantity * row.price,
        payment: row.payment,
        remarks: row.remarks,
        invoiceId: '',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, 'parties', majedulId), {
      name: 'Majedul Islam',
      partyType: 'supplier',
      code: 'SUP-MJ',
      mobile: '9832145670',
      address: 'Shantipur Tantipara, Nadia',
      linkedEmail: '',
      openingBalance: 0,
      totalBilled: 95000,
      totalPaid: 60000,
      currentDue: 35000,
      totalPieces: 100,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'parties', majedulId, 'entries', 'ENT_MJ_1'), {
      partyId: majedulId,
      partyLinkedEmail: '',
      date: '2026-11-10',
      entryType: 'sale',
      description: 'Jamdani Silk Lot',
      quantity: 100,
      price: 950,
      total: 95000,
      payment: 60000,
      remarks: '4Cartun',
      invoiceId: '',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'parties', lalmiahId), {
      name: 'Lalmiah Rana Roy',
      partyType: 'customer',
      code: 'CUS-LM',
      mobile: '9734512098',
      address: 'Phulia Station Road, Nadia',
      linkedEmail: '',
      openingBalance: 12000,
      totalBilled: 51000,
      totalPaid: 25000,
      currentDue: 38000,
      totalPieces: 60,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'parties', lalmiahId, 'entries', 'ENT_LM_1'), {
      partyId: lalmiahId,
      partyLinkedEmail: '',
      date: '2026-11-12',
      entryType: 'sale',
      description: 'Shamim Cotton Zari',
      quantity: 60,
      price: 850,
      total: 51000,
      payment: 25000,
      remarks: '1159',
      invoiceId: '',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'parties', shaidId), {
      name: 'Shaidul Textiles',
      partyType: 'supplier',
      code: 'SUP-SH',
      mobile: '9434011223',
      address: 'Nabagram Handloom Cluster, Nadia',
      linkedEmail: '',
      openingBalance: 0,
      totalBilled: 76000,
      totalPaid: 76000,
      currentDue: 0,
      totalPieces: 80,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'parties', shaidId, 'entries', 'ENT_SH_1'), {
      partyId: shaidId,
      partyLinkedEmail: '',
      date: '2026-11-18',
      entryType: 'sale',
      description: 'Jori Border Handloom',
      quantity: 80,
      price: 950,
      total: 76000,
      payment: 76000,
      remarks: '1166',
      invoiceId: '',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'parties');
  }
}

export async function fetchAllPartiesForOrder(): Promise<Party[]> {
  try {
    const q = query(collection(db, 'parties'), orderBy('name', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Party, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'parties');
  }
}

export async function fetchPartyEntries(partyId: string): Promise<LedgerEntry[]> {
  const path = `parties/${partyId}/entries`;
  try {
    const q = query(collection(db, path), orderBy('date', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LedgerEntry, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

