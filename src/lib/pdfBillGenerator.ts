import { jsPDF } from 'jspdf';
import { AgencySettings } from '../types';
import { OFFICIAL_LOGO_URL } from '../data/defaultData';

export interface TourBillData {
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  customerAddress: string;
  packageName: string;
  duration: string;
  destination: string;
  travelDate: string;
  persons: number;
  pricePerPerson: number;
  extraCharges: number;
  extraChargesLabel: string;
  discount: number;
  advancePaid: number;
  paymentMode: 'UPI / GPay / PhonePe' | 'Cash' | 'Bank Transfer / NEFT' | 'Card';
  paymentStatus: 'Paid in Full' | 'Advance Paid' | 'Payment Due';
  includes: string[];
  notes: string;
}

export interface GeneratedBillPdfResult {
  blobUrl: string;
  fileName: string;
}

export function calculateBillTotals(bill: TourBillData) {
  const persons = Math.max(0, Number(bill.persons) || 0);
  const pricePerPerson = Math.max(0, Number(bill.pricePerPerson) || 0);
  const baseAmount = persons * pricePerPerson;
  const extras = Math.max(0, Number(bill.extraCharges) || 0);
  const discount = Math.max(0, Number(bill.discount) || 0);
  const totalAmount = Math.max(0, baseAmount + extras - discount);
  const advance = Math.max(0, Number(bill.advancePaid) || 0);
  const balanceDue = Math.max(0, totalAmount - advance);

  return {
    baseAmount,
    extras,
    discount,
    totalAmount,
    advance,
    balanceDue,
  };
}

function formatInrPdf(amount: number): string {
  const safeVal = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `INR ${safeVal.toLocaleString('en-IN')}`;
}

let cachedLogoDataUrl: string | null | undefined = undefined;
let logoPreloadPromise: Promise<string | null> | null = null;

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === 'string' ? reader.result : null;
        resolve(result);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function preloadBillLogo(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) {
    return Promise.resolve(cachedLogoDataUrl);
  }
  if (!logoPreloadPromise) {
    logoPreloadPromise = fetchImageAsDataUrl(OFFICIAL_LOGO_URL).then((dataUrl) => {
      cachedLogoDataUrl = dataUrl;
      return dataUrl;
    });
  }
  return logoPreloadPromise;
}

function triggerBrowserDownload(blobUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
  }, 500);
}

export async function generateAndDownloadBillPdf(
  bill: TourBillData,
  settings: AgencySettings
): Promise<GeneratedBillPdfResult> {
  // Use cached logo synchronously if already preloaded so browser click gesture stays active
  const logoDataUrl =
    cachedLogoDataUrl !== undefined ? cachedLogoDataUrl : await preloadBillLogo();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const totals = calculateBillTotals(bill);

  const safePaymentStatus = (bill.paymentStatus || 'Paid in Full').toUpperCase();
  const safePaymentMode = bill.paymentMode || 'UPI / GPay / PhonePe';
  const safeIncludes =
    Array.isArray(bill.includes) && bill.includes.length > 0
      ? bill.includes
      : ['Food', 'Accommodation / Stay', 'Travel / Transportation', 'Entry Tickets'];

  // 1. Top Navy Header Banner
  doc.setFillColor(10, 22, 40); // Deep Navy (#0A1628)
  doc.rect(0, 0, pageWidth, 44, 'F');

  // Golden Accent Line
  doc.setFillColor(245, 158, 11); // Amber/Gold (#F59E0B)
  doc.rect(0, 44, pageWidth, 2, 'F');

  // Render Official Logo if available
  let headerTextX = margin;
  if (logoDataUrl) {
    try {
      const format = logoDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 8, 26, 26, 3, 3, 'F');
      doc.addImage(logoDataUrl, format, margin + 1.5, 9.5, 23, 23);
      headerTextX = margin + 31;
    } catch {
      headerTextX = margin;
    }
  }

  // Agency Title & Tagline
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(settings.agencyName || 'NRej Travelling Agency', headerTextX, 17);

  doc.setTextColor(251, 191, 36); // Amber-400
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(10);
  doc.text(`"${settings.tagline || 'Your Journey, Our Responsibility!'}"`, headerTextX, 23);

  doc.setTextColor(203, 213, 225); // Slate-300
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `${settings.location || 'Kotturu, Karnataka, India'}  |  Phone: ${settings.phone || '+91 90353 07947'}`,
    headerTextX,
    29.5
  );
  doc.text(
    `Email: ${settings.email || 'nrejtravels@gmail.com'}  |  Instagram: @nrej_travels`,
    headerTextX,
    34.5
  );

  // Right side of Header: TOUR BILL / INVOICE label
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('OFFICIAL TOUR BILL', pageWidth - margin, 17, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(251, 191, 36);
  doc.text(`Bill No: ${bill.invoiceNumber || 'NREJ-BILL'}`, pageWidth - margin, 24, {
    align: 'right',
  });
  doc.setTextColor(226, 232, 240);
  doc.text(`Bill Date: ${bill.invoiceDate || ''}`, pageWidth - margin, 30, { align: 'right' });
  doc.text(`Status: ${safePaymentStatus}`, pageWidth - margin, 36, {
    align: 'right',
  });

  let y = 55;

  // 2. Two-Column Box: Customer Details (Left) & Tour Details (Right)
  const colWidth = (contentWidth - 6) / 2;

  // Left Box: Billed To
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, colWidth, 42, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161); // Sky-700
  doc.text('BILLED TO (CUSTOMER DETAILS)', margin + 4, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(bill.customerName || 'Valued Traveller', margin + 4, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Mobile: ${bill.customerMobile || 'N/A'}`, margin + 4, y + 21);
  doc.text(`Email: ${bill.customerEmail || 'N/A'}`, margin + 4, y + 27);
  doc.text(`Address: ${bill.customerAddress || 'Karnataka, India'}`, margin + 4, y + 33);

  // Right Box: Trip Summary
  const rightColX = margin + colWidth + 6;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(rightColX, y, colWidth, 42, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161);
  doc.text('TOUR & ITINERARY SUMMARY', rightColX + 4, y + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Destination: ${bill.destination || 'South India'}`, rightColX + 4, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Package: ${bill.packageName || 'Tour Package'}`, rightColX + 4, y + 21);
  doc.text(`Duration: ${bill.duration || 'All-Inclusive'}`, rightColX + 4, y + 27);
  doc.text(
    `Travel Date: ${bill.travelDate || 'Scheduled'}  |  Travellers: ${Math.max(1, Number(bill.persons) || 1)}`,
    rightColX + 4,
    33 + y
  );

  y += 50;

  // 3. Package Inclusions Banner
  doc.setFillColor(240, 249, 255); // Sky-50
  doc.setDrawColor(186, 230, 253); // Sky-200
  doc.roundedRect(margin, y, contentWidth, 14, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(3, 105, 161);
  doc.text('ALL-INCLUSIVE PACKAGE BENEFITS:', margin + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(safeIncludes.join('   |   '), margin + 4, y + 11.5);

  y += 22;

  // 4. Itemized Billing Table Header
  doc.setFillColor(15, 23, 42); // Slate-900
  doc.rect(margin, y, contentWidth, 10, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('DESCRIPTION', margin + 4, y + 6.5);
  doc.text('PERSONS / QTY', margin + 102, y + 6.5, { align: 'center' });
  doc.text('RATE (PER PERSON)', margin + 138, y + 6.5, { align: 'right' });
  doc.text('AMOUNT', pageWidth - margin - 4, y + 6.5, { align: 'right' });

  y += 10;

  // Row 1: Main Tour Package
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, y, contentWidth, 16, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${bill.packageName || 'Tour Package'} - ${bill.destination || ''}`, margin + 4, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Duration: ${bill.duration || ''} (Includes Food, Stay, Travel & Entry Tickets)`,
    margin + 4,
    y + 12
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${Math.max(1, Number(bill.persons) || 1)}`, margin + 102, y + 9, { align: 'center' });
  doc.text(formatInrPdf(bill.pricePerPerson), margin + 138, y + 9, { align: 'right' });
  doc.text(formatInrPdf(totals.baseAmount), pageWidth - margin - 4, y + 9, { align: 'right' });

  y += 16;

  // Optional Row 2: Extra Charges
  if (totals.extras > 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentWidth, 11, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(
      bill.extraChargesLabel || 'Additional Tour Services / Custom Arrangement',
      margin + 4,
      y + 7
    );
    doc.text('1', margin + 102, y + 7, { align: 'center' });
    doc.text(formatInrPdf(totals.extras), margin + 138, y + 7, { align: 'right' });
    doc.text(formatInrPdf(totals.extras), pageWidth - margin - 4, y + 7, { align: 'right' });
    y += 11;
  }

  // Optional Row 3: Discount
  if (totals.discount > 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentWidth, 11, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(4, 120, 87); // Emerald-700
    doc.text('Special Group / Agency Discount', margin + 4, y + 7);
    doc.text('-', margin + 102, y + 7, { align: 'center' });
    doc.text(`- ${formatInrPdf(totals.discount)}`, margin + 138, y + 7, { align: 'right' });
    doc.text(`- ${formatInrPdf(totals.discount)}`, pageWidth - margin - 4, y + 7, {
      align: 'right',
    });
    y += 11;
  }

  y += 6;

  // 5. Totals & Payment Summary Box (Right) + Payment Info & Notes (Left)
  const summaryBoxWidth = 84;
  const summaryBoxX = pageWidth - margin - summaryBoxWidth;

  // Left: Payment Mode & Remarks
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('PAYMENT INFORMATION', margin, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Payment Mode: ${safePaymentMode}`, margin, y + 11);
  doc.text(`Payment Status: ${bill.paymentStatus || 'Paid in Full'}`, margin, y + 16.5);

  const safeNotes = String(bill.notes || '').trim();
  if (safeNotes) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('NOTES / SPECIAL INSTRUCTIONS:', margin, y + 25);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const splitNotes = doc.splitTextToSize(safeNotes, contentWidth - summaryBoxWidth - 10);
    doc.text(splitNotes.slice(0, 4), margin, y + 30.5);
  }

  // Right: Totals Card
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(summaryBoxX, y, summaryBoxWidth, 42, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal:', summaryBoxX + 4, y + 8);
  doc.text(formatInrPdf(totals.baseAmount + totals.extras), pageWidth - margin - 4, y + 8, {
    align: 'right',
  });

  doc.text('Discount:', summaryBoxX + 4, y + 14.5);
  doc.text(
    totals.discount > 0 ? `- ${formatInrPdf(totals.discount)}` : 'INR 0',
    pageWidth - margin - 4,
    y + 14.5,
    { align: 'right' }
  );

  doc.setDrawColor(203, 213, 225);
  doc.line(summaryBoxX + 4, y + 18, pageWidth - margin - 4, y + 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Total Bill:', summaryBoxX + 4, y + 24.5);
  doc.text(formatInrPdf(totals.totalAmount), pageWidth - margin - 4, y + 24.5, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(4, 120, 87);
  doc.text('Advance Paid:', summaryBoxX + 4, y + 31);
  doc.text(formatInrPdf(totals.advance), pageWidth - margin - 4, y + 31, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(totals.balanceDue > 0 ? 180 : 4, totals.balanceDue > 0 ? 83 : 120, 9);
  doc.text('Balance Due:', summaryBoxX + 4, y + 38);
  doc.text(formatInrPdf(totals.balanceDue), pageWidth - margin - 4, y + 38, {
    align: 'right',
  });

  y += 54;

  // 6. Tour Policy & Terms Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 28, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('TERMS & TOUR GUIDELINES - NREJ TRAVELLING AGENCY:', margin + 4, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    '1. Package includes Hygienic Food, Verified Accommodation / Stay, Travel / Transportation, and Monument Entry Tickets.',
    margin + 4,
    y + 12
  );
  doc.text(
    '2. Karnataka tours: 1 Day (INR 2,099), 2 Days (INR 3,299), 3 Days (INR 4,499). Non-Karnataka (Kerala & Tamil Nadu only): 3 Days (INR 8,499).',
    margin + 4,
    y + 17
  );
  doc.text(
    '3. Please carry a valid government photo ID during travel. For support, call or WhatsApp +91 90353 07947.',
    margin + 4,
    y + 22
  );

  y += 42;

  // 7. Signature & Official Stamp Area
  doc.setDrawColor(148, 163, 184);
  doc.line(margin, y + 12, margin + 55, y + 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Customer Signature', margin, y + 17);

  doc.line(pageWidth - margin - 65, y + 12, pageWidth - margin, y + 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('For NRej Travelling Agency', pageWidth - margin, y + 17, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Authorized Signatory (Kotturu, Karnataka)', pageWidth - margin, y + 21.5, {
    align: 'right',
  });

  // 8. Bottom Footer Bar
  doc.setFillColor(10, 22, 40);
  doc.rect(0, 285, pageWidth, 12, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  doc.text(
    'Thank you for travelling with NRej Travelling Agency - "Your Journey, Our Responsibility!"',
    pageWidth / 2,
    292.5,
    { align: 'center' }
  );

  const safeCustomer = (bill.customerName || 'Customer')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_');
  const safeInvoice = (bill.invoiceNumber || 'BILL').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `NRej_Bill_${safeInvoice}_${safeCustomer}.pdf`;

  const pdfBlob = doc.output('blob');
  const blobUrl = URL.createObjectURL(pdfBlob);

  // Trigger download via a real DOM anchor so mobile, desktop, and iframe browsers accept it reliably
  triggerBrowserDownload(blobUrl, fileName);

  return { blobUrl, fileName };
}
