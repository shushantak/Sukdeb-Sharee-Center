import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { BUSINESS_INFO } from './i18n';
import { Invoice, LedgerEntry, Party } from '../types';

function formatRs(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const absVal = Math.abs(safe);
  return `${sign}Rs. ${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
  }).format(absVal)}`;
}

function formatMonthLabel(monthYYYYMM: string): string {
  if (!monthYYYYMM || monthYYYYMM === 'all') return 'Complete History';
  const [yr, mo] = monthYYYYMM.split('-');
  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const idx = Number(mo) - 1;
  if (idx >= 0 && idx < 12 && yr) {
    return `${monthNames[idx]} ${yr}`;
  }
  return monthYYYYMM;
}

export function getVerifyUrl(verificationCode: string): string {
  return `${window.location.origin}/?verify=${verificationCode}`;
}

function drawMinimalM3Header(
  doc: jsPDF,
  opts: {
    badgeText: string;
    docTitleRight: string;
    docSubtitleRight: string;
    margin?: number;
  }
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = opts.margin ?? 15;

  let y = 18;

  // Left brand identity
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(17, 24, 39);
  doc.text(BUSINESS_INFO.name, margin, y);

  // Soft M3 tonal badge (Right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  const badgeTextW = doc.getTextWidth(opts.badgeText);
  const badgeW = Math.max(36, badgeTextW + 10);
  doc.setFillColor(232, 238, 255);
  doc.roundedRect(pageWidth - margin - badgeW, y - 5.2, badgeW, 6.4, 3, 3, 'F');
  doc.setTextColor(29, 78, 216);
  doc.text(opts.badgeText, pageWidth - margin - badgeW / 2, y - 0.9, {
    align: 'center',
  });

  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(107, 114, 128);
  doc.text(
    `${BUSINESS_INFO.subtitle}  ·  ${BUSINESS_INFO.phone}`,
    margin,
    y
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(17, 24, 39);
  doc.text(opts.docTitleRight, pageWidth - margin, y + 0.5, {
    align: 'right',
  });

  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  doc.text(BUSINESS_INFO.address, margin, y);
  doc.text(opts.docSubtitleRight, pageWidth - margin, y + 0.5, {
    align: 'right',
  });

  y += 6.5;
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.25);
  doc.line(margin, y, pageWidth - margin, y);

  return y + 6;
}

function drawKpiStrip(
  doc: jsPDF,
  y: number,
  boxes: Array<{
    label: string;
    value: string;
    subtext?: string;
    color?: [number, number, number];
    bgColor?: [number, number, number];
  }>,
  margin = 15
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const gap = 4;
  const totalWidth = pageWidth - margin * 2;
  const boxWidth = (totalWidth - gap * (boxes.length - 1)) / boxes.length;
  const boxHeight = 19;

  boxes.forEach((box, idx) => {
    const x = margin + idx * (boxWidth + gap);
    const bg = box.bgColor || [246, 248, 252];
    doc.setFillColor(bg[0], bg[1], bg[2]);
    doc.roundedRect(x, y, boxWidth, boxHeight, 3, 3, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(107, 114, 128);
    doc.text(box.label.toUpperCase(), x + 4.5, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    const col = box.color || [17, 24, 39];
    doc.setTextColor(col[0], col[1], col[2]);
    doc.text(box.value, x + 4.5, y + 11.8);

    if (box.subtext) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(107, 114, 128);
      doc.text(box.subtext, x + 4.5, y + 16);
    }
  });

  return y + boxHeight + 6.5;
}

function drawPageFooters(doc: jsPDF, docLabel: string, margin = 15): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const stamp = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.25);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(156, 163, 175);
    doc.text(
      `${BUSINESS_INFO.name}  ·  ${docLabel}  ·  Generated ${stamp}`,
      margin,
      pageHeight - 7.5
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 7.5, {
      align: 'right',
    });
  }
}

export async function downloadInvoicePdf(invoice: Invoice): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  let y = 20;

  // Minimal M3 Brand Letterhead
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(17, 24, 39);
  doc.text(BUSINESS_INFO.name, margin, y);

  // Soft M3 Tonal Badge (Right)
  doc.setFillColor(232, 238, 255);
  doc.roundedRect(pageWidth - margin - 26, y - 5.2, 26, 6.5, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(29, 78, 216);
  doc.text('INVOICE', pageWidth - margin - 13, y - 0.8, { align: 'center' });

  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(107, 114, 128);
  doc.text(
    `${BUSINESS_INFO.subtitle}  ·  ${BUSINESS_INFO.phone}`,
    margin,
    y
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(17, 24, 39);
  doc.text(invoice.invoiceNumber, pageWidth - margin, y + 0.5, {
    align: 'right',
  });

  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  doc.text(BUSINESS_INFO.address, margin, y);
  doc.text(
    `Issued ${invoice.issueDate}${invoice.dueDate ? `  ·  Due ${invoice.dueDate}` : ''}`,
    pageWidth - margin,
    y + 0.5,
    { align: 'right' }
  );

  y += 7;
  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.25);
  doc.line(margin, y, pageWidth - margin, y);

  // Clean Unboxed Metadata Row inside soft M3 tonal surface
  y += 6;
  const totalPieces = invoice.items.reduce(
    (s, it) => s + (Number(it.quantity) || 0),
    0
  );

  doc.setFillColor(246, 248, 252);
  doc.roundedRect(margin, y, contentWidth, 23, 3, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(107, 114, 128);
  doc.text(
    invoice.partyType === 'supplier' ? 'SUPPLIER' : 'BILLED TO',
    margin + 5,
    y + 5.5
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(17, 24, 39);
  doc.text(invoice.partyName, margin + 5, y + 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(75, 85, 99);
  const addrPart = invoice.partyAddress ? `  ·  ${invoice.partyAddress}` : '';
  const contactText = `${invoice.partyMobile}${addrPart}`;
  const contactLine = (
    doc.splitTextToSize(contactText, contentWidth * 0.58) as string[]
  )[0];
  doc.text(contactLine, margin + 5, y + 16.5);

  // Right side inside tonal box: Status + Pieces
  const statusPillBg: [number, number, number] =
    invoice.status === 'paid'
      ? [220, 252, 231]
      : invoice.status === 'partial'
      ? [254, 243, 199]
      : [254, 226, 226];
  const statusTextCol: [number, number, number] =
    invoice.status === 'paid'
      ? [21, 128, 61]
      : invoice.status === 'partial'
      ? [180, 83, 9]
      : [185, 28, 28];

  const pillW = 22;
  doc.setFillColor(statusPillBg[0], statusPillBg[1], statusPillBg[2]);
  doc.roundedRect(pageWidth - margin - pillW - 5, y + 4, pillW, 5.8, 2.8, 2.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(statusTextCol[0], statusTextCol[1], statusTextCol[2]);
  doc.text(
    invoice.status.toUpperCase(),
    pageWidth - margin - pillW / 2 - 5,
    y + 8,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(75, 85, 99);
  doc.text(
    `${totalPieces} pcs (${invoice.items.length} lots)`,
    pageWidth - margin - 5,
    y + 15.2,
    { align: 'right' }
  );
  doc.text(
    `ID: ${invoice.verificationCode}`,
    pageWidth - margin - 5,
    y + 19.6,
    { align: 'right' }
  );

  y += 29;

  // Minimal M3 Table
  const colX = {
    idx: margin + 3,
    date: margin + 11,
    desc: margin + 33,
    remarks: margin + 94,
    qty: margin + 128,
    rate: margin + 152,
    amount: pageWidth - margin - 3,
  };

  const drawTableHeader = (currY: number) => {
    doc.setFillColor(246, 248, 252);
    doc.roundedRect(margin, currY, contentWidth, 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(107, 114, 128);
    const textY = currY + 5.2;
    doc.text('#', colX.idx, textY);
    doc.text('DATE', colX.date, textY);
    doc.text('DESCRIPTION', colX.desc, textY);
    doc.text('REMARKS', colX.remarks, textY);
    doc.text('QTY', colX.qty, textY, { align: 'right' });
    doc.text('RATE', colX.rate, textY, { align: 'right' });
    doc.text('AMOUNT', colX.amount, textY, { align: 'right' });
    return currY + 9;
  };

  y = drawTableHeader(y);

  invoice.items.forEach((item, index) => {
    const descLines = doc.splitTextToSize(item.description || '-', 57) as string[];
    const rowHeight = Math.max(8, descLines.length * 4.2 + 3.8);

    if (y + rowHeight > pageHeight - 68) {
      doc.addPage();
      y = 18;
      y = drawTableHeader(y);
    }

    const textY = y + 5.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(156, 163, 175);
    doc.text(String(index + 1), colX.idx, textY);
    doc.setTextColor(107, 114, 128);
    doc.text(item.date || '-', colX.date, textY);
    doc.setTextColor(17, 24, 39);
    doc.text(descLines, colX.desc, textY);
    doc.setTextColor(107, 114, 128);
    doc.text((item.remarks || '—').slice(0, 18), colX.remarks, textY);
    doc.setTextColor(55, 65, 81);
    doc.text(String(item.quantity), colX.qty, textY, { align: 'right' });
    doc.text(formatRs(item.price), colX.rate, textY, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(17, 24, 39);
    doc.text(formatRs(item.amount), colX.amount, textY, { align: 'right' });

    y += rowHeight;
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.2);
    doc.line(margin, y, pageWidth - margin, y);
  });

  if (y > pageHeight - 74) {
    doc.addPage();
    y = 22;
  } else {
    y += 10;
  }

  // Generate QR Data URL
  const verifyUrl = getVerifyUrl(invoice.verificationCode);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
  });

  const blockStartY = y;

  // Left card: Minimal M3 Tonal QR Verification Card
  doc.setFillColor(246, 248, 252);
  doc.roundedRect(margin, blockStartY, 96, 32, 3, 3, 'F');
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin + 3, blockStartY + 3, 26, 26, 2, 2, 'F');
  doc.addImage(qrDataUrl, 'PNG', margin + 4, blockStartY + 4, 24, 24);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(17, 24, 39);
  doc.text('Verify Authenticity', margin + 33, blockStartY + 8.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(29, 78, 216);
  doc.text(`Code: ${invoice.verificationCode}`, margin + 33, blockStartY + 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(107, 114, 128);
  const qrHelp = doc.splitTextToSize(
    'Scan QR or enter code on Sukdeb Sharee Center portal to verify.',
    58
  ) as string[];
  doc.text(qrHelp, margin + 33, blockStartY + 19);

  // Right side: Minimal Financial Summary
  const sumX = margin + 106;
  const sumW = contentWidth - 106;
  let ty = blockStartY + 4;

  const drawSummaryLine = (
    label: string,
    val: string,
    bold = false,
    color: [number, number, number] = [55, 65, 81]
  ) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 9.5 : 8.2);
    doc.setTextColor(color[0], color[1], color[2]);
    doc.text(label, sumX, ty);
    doc.text(val, sumX + sumW, ty, { align: 'right' });
    ty += bold ? 5.8 : 4.8;
  };

  drawSummaryLine('Subtotal', formatRs(invoice.subtotal), false, [107, 114, 128]);
  if (invoice.discount > 0) {
    drawSummaryLine('Discount', `-${formatRs(invoice.discount)}`, false, [107, 114, 128]);
  }
  if (invoice.shippingCharge > 0) {
    drawSummaryLine('Transport / Packing', `+${formatRs(invoice.shippingCharge)}`, false, [107, 114, 128]);
  }
  if (invoice.taxAmount > 0) {
    drawSummaryLine(`GST (${invoice.taxPercent}%)`, `+${formatRs(invoice.taxAmount)}`, false, [107, 114, 128]);
  }
  if (invoice.previousDue !== 0) {
    drawSummaryLine('Previous Due', formatRs(invoice.previousDue), false, [107, 114, 128]);
  }

  doc.setDrawColor(229, 231, 235);
  doc.setLineWidth(0.25);
  doc.line(sumX, ty - 2, sumX + sumW, ty - 2);
  ty += 2.5;

  drawSummaryLine('Grand Total', formatRs(invoice.grandTotal), true, [17, 24, 39]);
  drawSummaryLine('Paid Amount', formatRs(invoice.paidAmount), false, [21, 128, 61]);

  // Tonal highlight pill for Balance Due
  const dueBg: [number, number, number] =
    invoice.dueAmount > 0 ? [254, 242, 242] : [240, 253, 244];
  const dueCol: [number, number, number] =
    invoice.dueAmount > 0 ? [185, 28, 28] : [21, 128, 61];
  doc.setFillColor(dueBg[0], dueBg[1], dueBg[2]);
  doc.roundedRect(sumX - 2, ty - 3.5, sumW + 4, 8, 2.2, 2.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(dueCol[0], dueCol[1], dueCol[2]);
  doc.text('Balance Due', sumX + 1, ty + 1.8);
  doc.text(formatRs(invoice.dueAmount), sumX + sumW - 1, ty + 1.8, {
    align: 'right',
  });
  ty += 8;

  // Quiet Notes & Signatory
  const footerY = Math.max(blockStartY + 40, ty + 6);
  doc.setDrawColor(241, 245, 249);
  doc.line(margin, footerY, pageWidth - margin, footerY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(107, 114, 128);
  doc.text('NOTES', margin, footerY + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(107, 114, 128);
  const notesLines = doc.splitTextToSize(invoice.notes || '', 105) as string[];
  doc.text(notesLines, margin, footerY + 10.5);

  doc.setDrawColor(209, 213, 219);
  doc.line(pageWidth - margin - 44, footerY + 12, pageWidth - margin, footerY + 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(55, 65, 81);
  doc.text('Authorized Signatory', pageWidth - margin, footerY + 16.5, {
    align: 'right',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(156, 163, 175);
  doc.text(BUSINESS_INFO.name, pageWidth - margin, footerY + 20.5, {
    align: 'right',
  });

  drawPageFooters(doc, `Invoice ${invoice.invoiceNumber}`);

  const safeFilename = `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
  doc.save(safeFilename);
}

/**
 * Generates an executive Statement of Account PDF for a single Customer/Supplier
 * for either a selected month (YYYY-MM) WITH exact Brought Forward previous balance,
 * or full history ('all').
 */
export function downloadPartyMonthlyStatementPdf(
  party: Party,
  allEntries: LedgerEntry[],
  monthYYYYMM: string
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;

  const isAll = !monthYYYYMM || monthYYYYMM === 'all';
  const periodLabel = formatMonthLabel(monthYYYYMM);
  const monthStart = isAll ? '0000-00-00' : `${monthYYYYMM}-01`;

  const sorted = [...allEntries].sort((a, b) => a.date.localeCompare(b.date));

  let broughtForward = Number(party.openingBalance) || 0;
  const periodEntries: LedgerEntry[] = [];

  sorted.forEach((entry) => {
    if (!isAll && entry.date < monthStart) {
      broughtForward += (Number(entry.total) || 0) - (Number(entry.payment) || 0);
    } else if (isAll || entry.date.startsWith(monthYYYYMM)) {
      periodEntries.push(entry);
    }
  });

  let periodBilled = 0;
  let periodPaid = 0;
  let periodPieces = 0;
  let running = broughtForward;

  const computedRows = periodEntries.map((entry) => {
    const qty = Number(entry.quantity) || 0;
    const total = Number(entry.total) || 0;
    const pay = Number(entry.payment) || 0;
    const net = total - pay;
    running += net;
    periodPieces += qty;
    periodBilled += total;
    periodPaid += pay;
    return {
      ...entry,
      rowNet: net,
      runningDue: running,
    };
  });

  const closingBalance = broughtForward + periodBilled - periodPaid;

  let y = drawMinimalM3Header(doc, {
    badgeText: 'STATEMENT',
    docTitleRight: `${party.name}  ·  ${party.partyType === 'customer' ? 'Customer' : 'Supplier'}`,
    docSubtitleRight: `${periodLabel}  ·  ${party.mobile}${party.address ? `  ·  ${party.address}` : ''}`,
    margin,
  });

  y = drawKpiStrip(
    doc,
    y,
    [
      {
        label: isAll ? 'Opening Balance' : 'Previous Balance (B/F)',
        value: formatRs(broughtForward),
        subtext: isAll ? 'Initial account balance' : `Carried forward before ${periodLabel}`,
        color: [29, 78, 216],
      },
      {
        label: isAll ? 'Total Billed' : 'Month Billed',
        value: formatRs(periodBilled),
        subtext: `${periodPieces} pcs across ${computedRows.length} entries`,
        color: [17, 24, 39],
      },
      {
        label: isAll ? 'Total Paid' : 'Month Paid',
        value: formatRs(periodPaid),
        subtext: 'Payments settled',
        color: [21, 128, 61],
      },
      {
        label: 'Closing Balance Due',
        value: formatRs(closingBalance),
        subtext: `Net balance end of ${periodLabel}`,
        color: closingBalance > 0 ? [185, 28, 28] : [21, 128, 61],
        bgColor: closingBalance > 0 ? [254, 242, 242] : [240, 253, 244],
      },
    ],
    margin
  );

  const cols = {
    date: margin + 3.5,
    desc: margin + 27,
    qty: margin + 101,
    rate: margin + 126,
    total: margin + 154,
    pay: margin + 182,
    net: margin + 209,
    due: margin + 238,
    rem: margin + 243,
  };

  const drawTableHeader = (cy: number) => {
    doc.setFillColor(246, 248, 252);
    doc.roundedRect(margin, cy, contentWidth, 8.2, 2.2, 2.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(107, 114, 128);
    const ty = cy + 5.3;
    doc.text('DATE', cols.date, ty);
    doc.text('DESCRIPTION', cols.desc, ty);
    doc.text('QTY', cols.qty, ty, { align: 'right' });
    doc.text('RATE', cols.rate, ty, { align: 'right' });
    doc.text('TOTAL', cols.total, ty, { align: 'right' });
    doc.text('PAYMENT', cols.pay, ty, { align: 'right' });
    doc.text('ROW NET', cols.net, ty, { align: 'right' });
    doc.text('RUNNING DUE', cols.due, ty, { align: 'right' });
    doc.text('REMARKS', cols.rem, ty);
    return cy + 9.2;
  };

  y = drawTableHeader(y);

  // Brought Forward tonal row
  doc.setFillColor(239, 246, 255);
  doc.roundedRect(margin, y, contentWidth, 8, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(29, 78, 216);
  doc.text(isAll ? 'Opening' : monthStart, cols.date, y + 5.2);
  doc.text(
    isAll
      ? 'Opening Balance'
      : `Previous Balance Brought Forward (Before ${periodLabel})`,
    cols.desc,
    y + 5.2
  );
  doc.text('—', cols.qty, y + 5.2, { align: 'right' });
  doc.text('—', cols.rate, y + 5.2, { align: 'right' });
  doc.text('—', cols.total, y + 5.2, { align: 'right' });
  doc.text('—', cols.pay, y + 5.2, { align: 'right' });
  doc.text('—', cols.net, y + 5.2, { align: 'right' });
  doc.text(formatRs(broughtForward), cols.due, y + 5.2, { align: 'right' });
  doc.text('B/F', cols.rem, y + 5.2);
  y += 9;

  if (computedRows.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(107, 114, 128);
    doc.text(
      `No transactions recorded in ${periodLabel}. Previous balance carried forward.`,
      margin + 4,
      y + 7
    );
    y += 12;
  } else {
    computedRows.forEach((row) => {
      const descLines = doc.splitTextToSize(row.description || '—', 60) as string[];
      const rowHeight = Math.max(7.6, descLines.length * 4 + 3.6);

      if (y + rowHeight > pageHeight - 26) {
        doc.addPage();
        y = 16;
        y = drawTableHeader(y);
      }

      const ty = y + 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(107, 114, 128);
      doc.text(row.date, cols.date, ty);
      doc.setTextColor(17, 24, 39);
      doc.text(descLines, cols.desc, ty);
      doc.setTextColor(55, 65, 81);
      doc.text(row.quantity > 0 ? String(row.quantity) : '—', cols.qty, ty, {
        align: 'right',
      });
      doc.text(row.price > 0 ? formatRs(row.price) : '—', cols.rate, ty, {
        align: 'right',
      });
      doc.text(formatRs(row.total), cols.total, ty, { align: 'right' });
      doc.setTextColor(21, 128, 61);
      doc.text(formatRs(row.payment), cols.pay, ty, { align: 'right' });
      doc.setTextColor(75, 85, 99);
      doc.text(formatRs(row.rowNet), cols.net, ty, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(17, 24, 39);
      doc.text(formatRs(row.runningDue), cols.due, ty, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(107, 114, 128);
      doc.text((row.remarks || '—').slice(0, 14), cols.rem, ty);

      y += rowHeight;
      doc.setDrawColor(241, 245, 249);
      doc.setLineWidth(0.2);
      doc.line(margin, y, pageWidth - margin, y);
    });
  }

  // Closing Totals Tonal Bar
  if (y > pageHeight - 25) {
    doc.addPage();
    y = 16;
  } else {
    y += 3;
  }

  doc.setFillColor(246, 248, 252);
  doc.roundedRect(margin, y, contentWidth, 9.5, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(17, 24, 39);
  doc.text(`Closing Summary  ·  ${periodLabel}`, cols.desc, y + 6);
  doc.text(String(periodPieces), cols.qty, y + 6, { align: 'right' });
  doc.text(formatRs(periodBilled), cols.total, y + 6, { align: 'right' });
  doc.setTextColor(21, 128, 61);
  doc.text(formatRs(periodPaid), cols.pay, y + 6, { align: 'right' });
  doc.setTextColor(
    closingBalance > 0 ? 185 : 21,
    closingBalance > 0 ? 28 : 128,
    closingBalance > 0 ? 28 : 61
  );
  doc.text(formatRs(closingBalance), cols.due, y + 6, { align: 'right' });

  drawPageFooters(doc, `Statement: ${party.name} (${periodLabel})`, margin);

  const safeName = party.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const suffix = isAll ? 'Full_Ledger' : monthYYYYMM;
  doc.save(`${safeName}_Statement_${suffix}.pdf`);
}

/**
 * Generates an executive 1-Month Complete Business Report PDF across ALL parties
 * showing each party's Previous Balance (B/F), Monthly Billed, Monthly Paid, and Closing Balance.
 */
export function downloadMonthlyBusinessReportPdf(
  parties: Party[],
  entriesByPartyId: Record<string, LedgerEntry[]>,
  monthYYYYMM: string
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const periodLabel = formatMonthLabel(monthYYYYMM);
  const monthStart = `${monthYYYYMM}-01`;

  const partyRows = parties.map((party) => {
    const entries = entriesByPartyId[party.id] || [];
    let prevBal = Number(party.openingBalance) || 0;
    let monthBilled = 0;
    let monthPaid = 0;
    let monthPieces = 0;

    entries.forEach((entry) => {
      if (entry.date < monthStart) {
        prevBal += (Number(entry.total) || 0) - (Number(entry.payment) || 0);
      } else if (entry.date.startsWith(monthYYYYMM)) {
        monthPieces += Number(entry.quantity) || 0;
        monthBilled += Number(entry.total) || 0;
        monthPaid += Number(entry.payment) || 0;
      }
    });

    const closingBal = prevBal + monthBilled - monthPaid;
    return {
      party,
      prevBal,
      monthPieces,
      monthBilled,
      monthPaid,
      closingBal,
    };
  });

  const grandPrev = partyRows.reduce((s, r) => s + r.prevBal, 0);
  const grandPieces = partyRows.reduce((s, r) => s + r.monthPieces, 0);
  const grandBilled = partyRows.reduce((s, r) => s + r.monthBilled, 0);
  const grandPaid = partyRows.reduce((s, r) => s + r.monthPaid, 0);
  const grandClosing = partyRows.reduce((s, r) => s + r.closingBal, 0);

  let y = drawMinimalM3Header(doc, {
    badgeText: 'MONTHLY REPORT',
    docTitleRight: `${periodLabel} Consolidated Ledger`,
    docSubtitleRight: `${parties.length} Active Accounts  ·  Includes Previous Balances (B/F)`,
    margin,
  });

  y = drawKpiStrip(
    doc,
    y,
    [
      {
        label: 'Total Previous Balance (B/F)',
        value: formatRs(grandPrev),
        subtext: `Carried forward before ${periodLabel}`,
        color: [29, 78, 216],
      },
      {
        label: `${periodLabel} Total Billed`,
        value: formatRs(grandBilled),
        subtext: `${grandPieces} total sharee pcs`,
        color: [17, 24, 39],
      },
      {
        label: `${periodLabel} Total Paid`,
        value: formatRs(grandPaid),
        subtext: 'Payments settled in period',
        color: [21, 128, 61],
      },
      {
        label: 'Net Closing Balance',
        value: formatRs(grandClosing),
        subtext: 'Previous + Billed - Paid',
        color: grandClosing > 0 ? [185, 28, 28] : [21, 128, 61],
        bgColor: grandClosing > 0 ? [254, 242, 242] : [240, 253, 244],
      },
    ],
    margin
  );

  const cols = {
    idx: margin + 3.5,
    name: margin + 12,
    type: margin + 80,
    mobile: margin + 104,
    prev: margin + 158,
    pcs: margin + 180,
    billed: margin + 209,
    paid: margin + 237,
    closing: pageWidth - margin - 4,
  };

  const drawHeader = (cy: number) => {
    doc.setFillColor(246, 248, 252);
    doc.roundedRect(margin, cy, contentWidth, 8.2, 2.2, 2.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(107, 114, 128);
    const ty = cy + 5.3;
    doc.text('#', cols.idx, ty);
    doc.text('CUSTOMER / SUPPLIER', cols.name, ty);
    doc.text('TYPE', cols.type, ty);
    doc.text('MOBILE', cols.mobile, ty);
    doc.text('PREV. BALANCE', cols.prev, ty, { align: 'right' });
    doc.text('PCS', cols.pcs, ty, { align: 'right' });
    doc.text('MONTH BILLED', cols.billed, ty, { align: 'right' });
    doc.text('MONTH PAID', cols.paid, ty, { align: 'right' });
    doc.text('CLOSING DUE', cols.closing, ty, { align: 'right' });
    return cy + 9.2;
  };

  y = drawHeader(y);

  partyRows.forEach((row, idx) => {
    if (y > pageHeight - 26) {
      doc.addPage();
      y = 16;
      y = drawHeader(y);
    }

    const ty = y + 5.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    doc.setTextColor(156, 163, 175);
    doc.text(String(idx + 1), cols.idx, ty);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(17, 24, 39);
    doc.text(row.party.name.slice(0, 34), cols.name, ty);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(107, 114, 128);
    doc.text(
      row.party.partyType === 'customer' ? 'Customer' : 'Supplier',
      cols.type,
      ty
    );
    doc.text(row.party.mobile, cols.mobile, ty);
    doc.setTextColor(55, 65, 81);
    doc.text(formatRs(row.prevBal), cols.prev, ty, { align: 'right' });
    doc.text(String(row.monthPieces), cols.pcs, ty, { align: 'right' });
    doc.text(formatRs(row.monthBilled), cols.billed, ty, { align: 'right' });
    doc.setTextColor(21, 128, 61);
    doc.text(formatRs(row.monthPaid), cols.paid, ty, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(
      row.closingBal > 0 ? 185 : 21,
      row.closingBal > 0 ? 28 : 128,
      row.closingBal > 0 ? 28 : 61
    );
    doc.text(formatRs(row.closingBal), cols.closing, ty, { align: 'right' });

    y += 7.8;
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.2);
    doc.line(margin, y, pageWidth - margin, y);
  });

  if (y > pageHeight - 25) {
    doc.addPage();
    y = 16;
  } else {
    y += 3;
  }

  doc.setFillColor(246, 248, 252);
  doc.roundedRect(margin, y, contentWidth, 9.5, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(17, 24, 39);
  doc.text(`Consolidated Totals  ·  ${periodLabel}`, cols.name, y + 6);
  doc.text(formatRs(grandPrev), cols.prev, y + 6, { align: 'right' });
  doc.text(String(grandPieces), cols.pcs, y + 6, { align: 'right' });
  doc.text(formatRs(grandBilled), cols.billed, y + 6, { align: 'right' });
  doc.setTextColor(21, 128, 61);
  doc.text(formatRs(grandPaid), cols.paid, y + 6, { align: 'right' });
  doc.setTextColor(
    grandClosing > 0 ? 185 : 21,
    grandClosing > 0 ? 28 : 128,
    grandClosing > 0 ? 28 : 61
  );
  doc.text(formatRs(grandClosing), cols.closing, y + 6, { align: 'right' });

  drawPageFooters(
    doc,
    `Consolidated Monthly Statement (${periodLabel})`,
    margin
  );
  doc.save(`Sukdeb_Sharee_Center_Monthly_Statement_${monthYYYYMM}.pdf`);
}

export function downloadInvoiceCsv(invoice: Invoice): void {
  const headers = [
    'Invoice No',
    'Issue Date',
    'Party Name',
    'Mobile',
    'Item Date',
    'Description',
    'Demark / Remarks',
    'Quantity',
    'Rate',
    'Amount',
  ];

  const rows = invoice.items.map((item) => [
    `"${invoice.invoiceNumber}"`,
    invoice.issueDate,
    `"${invoice.partyName.replace(/"/g, '""')}"`,
    `"${invoice.partyMobile}"`,
    item.date,
    `"${item.description.replace(/"/g, '""')}"`,
    `"${(item.remarks || '').replace(/"/g, '""')}"`,
    item.quantity,
    item.price,
    item.amount,
  ]);

  rows.push([]);
  rows.push(['', '', '', '', '', '', 'Subtotal', '', '', invoice.subtotal]);
  if (invoice.discount > 0) {
    rows.push(['', '', '', '', '', '', 'Discount', '', '', -invoice.discount]);
  }
  if (invoice.shippingCharge > 0) {
    rows.push(['', '', '', '', '', '', 'Transport / Packing', '', '', invoice.shippingCharge]);
  }
  if (invoice.taxAmount > 0) {
    rows.push(['', '', '', '', '', '', `GST (${invoice.taxPercent}%)`, '', '', invoice.taxAmount]);
  }
  if (invoice.previousDue !== 0) {
    rows.push(['', '', '', '', '', '', 'Previous Due', '', '', invoice.previousDue]);
  }
  rows.push(['', '', '', '', '', '', 'Grand Total', '', '', invoice.grandTotal]);
  rows.push(['', '', '', '', '', '', 'Paid Amount', '', '', invoice.paidAmount]);
  rows.push(['', '', '', '', '', '', 'Balance Due', '', '', invoice.dueAmount]);
  rows.push(['', '', '', '', '', '', 'Verification Code', '', '', invoice.verificationCode]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function downloadInvoiceQrPng(invoice: Invoice): Promise<void> {
  const verifyUrl = getVerifyUrl(invoice.verificationCode);
  const dataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 512,
    margin: 2,
    errorCorrectionLevel: 'H',
  });
  const link = document.createElement('a');
  link.href = dataUrl;
  link.setAttribute(
    'download',
    `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}_QR.png`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function buildInvoiceShareSummary(invoice: Invoice): string {
  const totalPieces = invoice.items.reduce(
    (sum, it) => sum + (Number(it.quantity) || 0),
    0
  );
  return [
    `*${BUSINESS_INFO.name}*`,
    `Invoice No: ${invoice.invoiceNumber}`,
    `Date: ${invoice.issueDate}`,
    `Party: ${invoice.partyName} (${invoice.partyMobile})`,
    `Total Sharees: ${totalPieces} pcs`,
    `Grand Total: ${formatRs(invoice.grandTotal)}`,
    `Paid: ${formatRs(invoice.paidAmount)}`,
    `Balance Due: ${formatRs(invoice.dueAmount)}`,
    `Status: ${invoice.status.toUpperCase()}`,
    `Verify Invoice: ${getVerifyUrl(invoice.verificationCode)}`,
  ].join('\n');
}

export function downloadLedgerPdf(
  party: Party,
  entries: Array<LedgerEntry & { rowNet: number; runningDue: number }>
): void {
  downloadPartyMonthlyStatementPdf(party, entries, 'all');
}
