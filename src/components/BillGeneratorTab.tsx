import React, { useCallback, useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Check,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  MessageCircle,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  AgencySettings,
  BookingInquiry,
  Destination,
  SavedBillRecord,
  TravelPackage,
} from '../types';
import {
  isNonKarnatakaDestination,
  isNonKarnatakaPackage,
  OFFICIAL_LOGO_URL,
} from '../data/defaultData';
import {
  calculateBillTotals,
  generateAndDownloadBillPdf,
  preloadBillLogo,
  TourBillData,
} from '../lib/pdfBillGenerator';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { buildWhatsAppUrl } from '../lib/whatsapp';

interface BillGeneratorTabProps {
  bookings: BookingInquiry[];
  packages: TravelPackage[];
  destinations: Destination[];
  settings: AgencySettings;
  preselectedBooking: BookingInquiry | null;
  onNotice: (msg: string) => void;
  onBillsChanged?: () => Promise<void>;
}

function generateNewInvoiceNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `NREJ-${year}-${rand}`;
}

function getTodayDateString(): string {
  return new Date().toISOString().split('T')[0];
}

export const BillGeneratorTab: React.FC<BillGeneratorTabProps> = ({
  bookings,
  packages,
  destinations,
  settings,
  preselectedBooking,
  onNotice,
  onBillsChanged,
}) => {
  const [selectedBookingId, setSelectedBookingId] = useState<string>('');
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [savedBills, setSavedBills] = useState<SavedBillRecord[]>([]);
  const [loadingBills, setLoadingBills] = useState<boolean>(false);
  const [savingBill, setSavingBill] = useState<boolean>(false);
  const [generatingPdf, setGeneratingPdf] = useState<boolean>(false);
  const [billSearchQuery, setBillSearchQuery] = useState<string>('');
  const [readyPdf, setReadyPdf] = useState<{
    blobUrl: string;
    fileName: string;
    invoiceNumber: string;
    customerName: string;
  } | null>(null);

  useEffect(() => {
    void preloadBillLogo();
  }, []);

  useEffect(() => {
    return () => {
      if (readyPdf?.blobUrl) {
        URL.revokeObjectURL(readyPdf.blobUrl);
      }
    };
  }, [readyPdf]);

  const defaultPkg = packages[0] || {
    title: 'ONE DAY TRIP (Karnataka)',
    duration: '1 Day (Morning to Night)',
    price: 2099,
    includes: [
      'Food',
      'Accommodation / Stay',
      'Travel / Transportation',
      'Entry Tickets',
    ],
  };

  const [bill, setBill] = useState<TourBillData>({
    invoiceNumber: generateNewInvoiceNumber(),
    invoiceDate: getTodayDateString(),
    customerName: '',
    customerMobile: '',
    customerEmail: '',
    customerAddress: 'Kotturu, Karnataka',
    packageName: defaultPkg.title,
    duration: defaultPkg.duration,
    destination: destinations[0]?.name || 'Mysuru',
    travelDate: getTodayDateString(),
    persons: 2,
    pricePerPerson: defaultPkg.price,
    extraCharges: 0,
    extraChargesLabel: 'Additional Pickup / Custom Service',
    discount: 0,
    advancePaid: defaultPkg.price * 2,
    paymentMode: 'UPI / GPay / PhonePe',
    paymentStatus: 'Paid in Full',
    includes:
      defaultPkg.includes?.length > 0
        ? defaultPkg.includes
        : [
            'Food',
            'Accommodation / Stay',
            'Travel / Transportation',
            'Entry Tickets',
          ],
    notes: '',
  });

  const fetchSavedBills = useCallback(async () => {
    setLoadingBills(true);
    try {
      const q = query(collection(db, 'bills'), where('persons', '>=', 1), limit(100));
      const snap = await getDocs(q);
      const list: SavedBillRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SavedBillRecord, 'id'>),
      }));
      list.sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
      setSavedBills(list);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'bills');
    } finally {
      setLoadingBills(false);
    }
  }, []);

  useEffect(() => {
    fetchSavedBills();
  }, [fetchSavedBills]);

  const applyBookingToBill = (booking: BookingInquiry) => {
    const matchedPkg =
      packages.find(
        (p) => p.title.toLowerCase() === booking.selectedPackage.toLowerCase()
      ) ||
      packages.find((p) =>
        isNonKarnatakaDestination(booking.destination, destinations)
          ? isNonKarnatakaPackage(p)
          : !isNonKarnatakaPackage(p)
      ) ||
      packages[0];

    const unitPrice = matchedPkg ? matchedPkg.price : 2099;
    const total = unitPrice * Math.max(1, booking.persons);

    setEditingBillId(null);
    setBill((prev) => ({
      ...prev,
      invoiceNumber: generateNewInvoiceNumber(),
      invoiceDate: getTodayDateString(),
      customerName: booking.customerName,
      customerMobile: booking.mobile,
      customerEmail: booking.email,
      packageName: matchedPkg ? matchedPkg.title : booking.selectedPackage,
      duration: matchedPkg ? matchedPkg.duration : 'All-Inclusive Tour',
      destination: booking.destination,
      travelDate: booking.travelDate || getTodayDateString(),
      persons: Math.max(1, booking.persons),
      pricePerPerson: unitPrice,
      extraCharges: 0,
      discount: 0,
      advancePaid: total,
      paymentStatus: 'Paid in Full',
      includes:
        matchedPkg && matchedPkg.includes?.length > 0
          ? matchedPkg.includes
          : [
              'Food',
              'Accommodation / Stay',
              'Travel / Transportation',
              'Entry Tickets',
            ],
      notes: [
        booking.requirements?.trim() || '',
        booking.travelers && booking.travelers.length > 0
          ? `Travelers: ${booking.travelers
              .map((t, idx) => `${idx + 1}. ${t.name} (${t.age}y, ${t.mobile})`)
              .join('; ')}`
          : '',
      ]
        .filter(Boolean)
        .join(' | '),
    }));
  };

  useEffect(() => {
    if (preselectedBooking) {
      setSelectedBookingId(preselectedBooking.id);
      applyBookingToBill(preselectedBooking);
    }
  }, [preselectedBooking]);

  const handleSelectExistingBooking = (bookingId: string) => {
    setSelectedBookingId(bookingId);
    if (!bookingId) return;
    const found = bookings.find((b) => b.id === bookingId);
    if (found) {
      applyBookingToBill(found);
      onNotice(`Loaded booking inquiry for ${found.customerName} into Bill Generator.`);
    }
  };

  const handleLoadSavedBillForEdit = (saved: SavedBillRecord) => {
    setEditingBillId(saved.id);
    setSelectedBookingId('');
    setBill({
      invoiceNumber: saved.invoiceNumber,
      invoiceDate: saved.invoiceDate,
      customerName: saved.customerName,
      customerMobile: saved.customerMobile,
      customerEmail: saved.customerEmail,
      customerAddress: saved.customerAddress,
      packageName: saved.packageName,
      duration: saved.duration,
      destination: saved.destination,
      travelDate: saved.travelDate,
      persons: saved.persons,
      pricePerPerson: saved.pricePerPerson,
      extraCharges: saved.extraCharges,
      extraChargesLabel: saved.extraChargesLabel || 'Additional Pickup / Custom Service',
      discount: saved.discount,
      advancePaid: saved.advancePaid,
      paymentMode: saved.paymentMode,
      paymentStatus: saved.paymentStatus,
      includes:
        Array.isArray(saved.includes) && saved.includes.length > 0
          ? saved.includes
          : [
              'Food',
              'Accommodation / Stay',
              'Travel / Transportation',
              'Entry Tickets',
            ],
      notes: saved.notes || '',
    });
    onNotice(`Loaded saved bill ${saved.invoiceNumber} (${saved.customerName}) for editing.`);
  };

  const handleResetNewBill = () => {
    setEditingBillId(null);
    setSelectedBookingId('');
    setBill((prev) => ({
      ...prev,
      invoiceNumber: generateNewInvoiceNumber(),
      invoiceDate: getTodayDateString(),
      customerName: '',
      customerMobile: '',
      customerEmail: '',
      notes: '',
    }));
  };

  const handleDestinationChange = (newDestName: string) => {
    const nonKa = isNonKarnatakaDestination(newDestName, destinations);
    const matchingPkg = nonKa
      ? packages.find((p) => isNonKarnatakaPackage(p))
      : packages.find(
          (p) =>
            !isNonKarnatakaPackage(p) &&
            p.title.toLowerCase() === bill.packageName.toLowerCase()
        ) || packages.find((p) => !isNonKarnatakaPackage(p));

    if (matchingPkg) {
      setBill((prev) => ({
        ...prev,
        destination: newDestName,
        packageName: matchingPkg.title,
        duration: matchingPkg.duration,
        pricePerPerson: matchingPkg.price,
        includes: matchingPkg.includes,
      }));
    } else {
      setBill((prev) => ({
        ...prev,
        destination: newDestName,
      }));
    }
  };

  const handlePackageSelect = (newPkgTitle: string) => {
    const found = packages.find((p) => p.title === newPkgTitle);
    if (found) {
      setBill((prev) => ({
        ...prev,
        packageName: found.title,
        duration: found.duration,
        pricePerPerson: found.price,
        includes: found.includes,
      }));
    } else {
      setBill((prev) => ({
        ...prev,
        packageName: newPkgTitle,
      }));
    }
  };

  const totals = calculateBillTotals(bill);

  const persistBillToFirestore = async (): Promise<boolean> => {
    if (bill.customerName.trim().length < 2) {
      onNotice('Please enter a valid customer name (at least 2 characters).');
      return false;
    }
    if (bill.customerMobile.trim().length < 7) {
      onNotice('Please enter a valid customer mobile number (at least 7 digits).');
      return false;
    }

    setSavingBill(true);
    const sanitizedIncludes = (
      Array.isArray(bill.includes) && bill.includes.length > 0
        ? bill.includes
        : [
            'Food',
            'Accommodation / Stay',
            'Travel / Transportation',
            'Entry Tickets',
          ]
    )
      .map((item) => String(item).trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 15);

    const payload = {
      invoiceNumber: (bill.invoiceNumber.trim() || generateNewInvoiceNumber()).slice(0, 60),
      invoiceDate: (bill.invoiceDate.trim() || getTodayDateString()).slice(0, 25),
      customerName: bill.customerName.trim().slice(0, 100),
      customerMobile: bill.customerMobile.trim().slice(0, 25),
      customerEmail: bill.customerEmail.trim().slice(0, 150),
      customerAddress: bill.customerAddress.trim().slice(0, 200),
      packageName: (bill.packageName.trim() || 'Tour Package').slice(0, 120),
      duration: (bill.duration.trim() || 'All-Inclusive Tour').slice(0, 60),
      destination: (bill.destination.trim() || 'Karnataka').slice(0, 120),
      travelDate: (bill.travelDate.trim() || getTodayDateString()).slice(0, 25),
      persons: Math.min(500, Math.max(1, Number(bill.persons) || 1)),
      pricePerPerson: Math.min(1000000, Math.max(0, Number(bill.pricePerPerson) || 0)),
      extraCharges: Math.min(1000000, Math.max(0, Number(bill.extraCharges) || 0)),
      extraChargesLabel: (bill.extraChargesLabel || 'Extra Service').trim().slice(0, 120),
      discount: Math.min(1000000, Math.max(0, Number(bill.discount) || 0)),
      totalAmount: Math.min(10000000, totals.totalAmount),
      advancePaid: Math.min(10000000, totals.advance),
      balanceDue: Math.min(10000000, totals.balanceDue),
      paymentMode: bill.paymentMode.slice(0, 40),
      paymentStatus: bill.paymentStatus,
      includes:
        sanitizedIncludes.length > 0
          ? sanitizedIncludes
          : ['Food', 'Accommodation / Stay', 'Travel / Transportation', 'Entry Tickets'],
      notes: (bill.notes || '').trim().slice(0, 1000),
    };

    try {
      if (editingBillId) {
        await updateDoc(doc(db, 'bills', editingBillId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingMatch = savedBills.find(
          (s) => s.invoiceNumber.toLowerCase() === payload.invoiceNumber.toLowerCase()
        );
        if (existingMatch) {
          await updateDoc(doc(db, 'bills', existingMatch.id), {
            ...payload,
            updatedAt: serverTimestamp(),
          });
          setEditingBillId(existingMatch.id);
        } else {
          const docRef = await addDoc(collection(db, 'bills'), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setEditingBillId(docRef.id);
        }
      }
      await fetchSavedBills();
      if (onBillsChanged) {
        await onBillsChanged();
      }
      return true;
    } catch (error) {
      handleFirestoreError(
        error,
        editingBillId ? OperationType.UPDATE : OperationType.CREATE,
        'bills'
      );
      return false;
    } finally {
      setSavingBill(false);
    }
  };

  const handleSaveBillOnly = async () => {
    const ok = await persistBillToFirestore();
    if (ok) {
      onNotice(
        `Bill ${bill.invoiceNumber} (${bill.customerName}) saved to Admin Dashboard database.`
      );
    }
  };

  const handleSaveAndDownloadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bill.customerName.trim().length < 2) {
      onNotice('Please enter a valid customer name (at least 2 characters).');
      return;
    }
    if (bill.customerMobile.trim().length < 7) {
      onNotice('Please enter a valid customer mobile number (at least 7 digits).');
      return;
    }

    setGeneratingPdf(true);
    try {
      // Generate & trigger PDF download immediately while click gesture is active
      const pdfResult = await generateAndDownloadBillPdf(bill, settings);
      setReadyPdf({
        blobUrl: pdfResult.blobUrl,
        fileName: pdfResult.fileName,
        invoiceNumber: bill.invoiceNumber,
        customerName: bill.customerName,
      });

      // Persist bill to Firestore right after without blocking the PDF download
      try {
        const savedOk = await persistBillToFirestore();
        if (savedOk) {
          onNotice(
            `Bill ${bill.invoiceNumber} saved to dashboard and downloaded as PDF for ${bill.customerName}.`
          );
        }
      } catch (saveError) {
        console.error('Bill PDF downloaded, but Firestore save failed:', saveError);
        onNotice(
          `PDF bill ${bill.invoiceNumber} generated! However, saving to dashboard failed — click "Save Bill to Dashboard" to retry.`
        );
      }
    } catch (error) {
      console.error('Failed to generate PDF bill:', error);
      onNotice('Could not generate PDF bill. Please verify the inputs and try again.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadSavedBillPdf = async (saved: SavedBillRecord) => {
    try {
      const pdfResult = await generateAndDownloadBillPdf(saved, settings);
      setReadyPdf({
        blobUrl: pdfResult.blobUrl,
        fileName: pdfResult.fileName,
        invoiceNumber: saved.invoiceNumber,
        customerName: saved.customerName,
      });
      onNotice(`Downloaded PDF bill ${saved.invoiceNumber} (${saved.customerName}).`);
    } catch (error) {
      console.error('Failed to re-download saved PDF bill:', error);
      onNotice('Could not generate PDF for this saved bill. Please try again.');
    }
  };

  const handleDeleteSavedBill = async (id: string, invoiceNo: string) => {
    try {
      await deleteDoc(doc(db, 'bills', id));
      if (editingBillId === id) {
        setEditingBillId(null);
      }
      await fetchSavedBills();
      if (onBillsChanged) {
        await onBillsChanged();
      }
      onNotice(`Deleted saved bill ${invoiceNo} from dashboard.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `bills/${id}`);
    }
  };

  const buildCustomerWhatsAppBillMessage = (targetBill: TourBillData) => {
    const t = calculateBillTotals(targetBill);
    return buildWhatsAppUrl(
      targetBill.customerMobile || settings.whatsapp,
      `*OFFICIAL TOUR BILL — ${settings.agencyName}*\n` +
        `Bill No: *${targetBill.invoiceNumber}*\n` +
        `Date: ${targetBill.invoiceDate}\n\n` +
        `*Customer:* ${targetBill.customerName || 'Valued Guest'}\n` +
        `*Destination:* ${targetBill.destination}\n` +
        `*Package:* ${targetBill.packageName} (${targetBill.duration})\n` +
        `*Travel Date:* ${targetBill.travelDate}\n` +
        `*Travellers:* ${targetBill.persons} Person(s) × ₹${targetBill.pricePerPerson.toLocaleString('en-IN')}\n` +
        `*Total Bill Amount:* ₹${t.totalAmount.toLocaleString('en-IN')}\n` +
        `*Advance Paid:* ₹${t.advance.toLocaleString('en-IN')} (${targetBill.paymentMode})\n` +
        `*Balance Payable:* ₹${t.balanceDue.toLocaleString('en-IN')}\n` +
        `*Status:* ${targetBill.paymentStatus}\n\n` +
        `Includes: Food, Accommodation / Stay, Travel / Transportation & Entry Tickets.\n` +
        `Thank you for choosing ${settings.agencyName}, Kotturu! “${settings.tagline}”`
    );
  };

  const filteredSavedBills = savedBills.filter((item) => {
    if (!billSearchQuery.trim()) return true;
    const q = billSearchQuery.toLowerCase();
    return (
      item.invoiceNumber.toLowerCase().includes(q) ||
      item.customerName.toLowerCase().includes(q) ||
      item.customerMobile.toLowerCase().includes(q) ||
      item.destination.toLowerCase().includes(q) ||
      item.packageName.toLowerCase().includes(q)
    );
  });

  const totalBilledRevenue = savedBills.reduce((acc, b) => acc + (b.totalAmount || 0), 0);
  const totalAdvanceCollected = savedBills.reduce((acc, b) => acc + (b.advancePaid || 0), 0);
  const totalBalancePending = savedBills.reduce((acc, b) => acc + (b.balanceDue || 0), 0);

  return (
    <div className="space-y-10">
      {/* TOP SECTION: BILL FORM (LEFT) + LIVE PDF PREVIEW (RIGHT) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN: BILL GENERATOR FORM */}
        <form
          onSubmit={handleSaveAndDownloadPdf}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-950">
                {editingBillId
                  ? `Editing Saved Bill (${bill.invoiceNumber})`
                  : 'Generate & Save Customer PDF Bill'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every generated bill is saved to your Admin Dashboard and downloaded as an official A4 PDF.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetNewBill}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>New Bill</span>
            </button>
          </div>

          {/* Quick-Fill from Existing Customer Booking Inquiry */}
          <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200/80 space-y-1.5">
            <label
              htmlFor="bill-booking-select"
              className="flex items-center gap-1.5 text-xs font-semibold text-sky-900"
            >
              <UserCheck className="w-3.5 h-3.5 text-sky-700" />
              <span>Quick-Fill from Customer Booking Inquiries</span>
            </label>
            <select
              id="bill-booking-select"
              value={selectedBookingId}
              onChange={(e) => handleSelectExistingBooking(e.target.value)}
              className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-sky-300 bg-white text-xs sm:text-sm font-medium text-slate-800"
            >
              <option value="">-- Custom / Walk-in Customer Bill --</option>
              {bookings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.customerName} ({b.mobile}) — {b.destination} · {b.selectedPackage} (
                  {b.persons} persons)
                </option>
              ))}
            </select>
          </div>

          {/* Invoice Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bill / Invoice Number *
              </label>
              <input
                type="text"
                required
                value={bill.invoiceNumber}
                onChange={(e) => setBill({ ...bill, invoiceNumber: e.target.value })}
                className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bill Date *
              </label>
              <input
                type="date"
                required
                value={bill.invoiceDate}
                onChange={(e) => setBill({ ...bill, invoiceDate: e.target.value })}
                className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm font-mono-tabular"
              />
            </div>
          </div>

          {/* Customer Information */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              1. Customer Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Kumar"
                  value={bill.customerName}
                  onChange={(e) => setBill({ ...bill, customerName: e.target.value })}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. +91 98765 43210"
                  value={bill.customerMobile}
                  onChange={(e) => setBill({ ...bill, customerMobile: e.target.value })}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  placeholder="customer@example.com"
                  value={bill.customerEmail}
                  onChange={(e) => setBill({ ...bill, customerEmail: e.target.value })}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Customer City / Address
                </label>
                <input
                  type="text"
                  placeholder="Kotturu, Karnataka"
                  value={bill.customerAddress}
                  onChange={(e) => setBill({ ...bill, customerAddress: e.target.value })}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Tour & Package Information */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              2. Tour & Package Selection
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Travel Destination *
                </label>
                <select
                  value={bill.destination}
                  onChange={(e) => handleDestinationChange(e.target.value)}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {destinations.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.region})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Selected Package *
                </label>
                <select
                  value={bill.packageName}
                  onChange={(e) => handlePackageSelect(e.target.value)}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {packages.map((p) => (
                    <option key={p.id} value={p.title}>
                      {p.title} — ₹{p.price.toLocaleString('en-IN')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Duration Label *
                </label>
                <input
                  type="text"
                  required
                  value={bill.duration}
                  onChange={(e) => setBill({ ...bill, duration: e.target.value })}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Travel Date *
                </label>
                <input
                  type="date"
                  required
                  value={bill.travelDate}
                  onChange={(e) => setBill({ ...bill, travelDate: e.target.value })}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm font-mono-tabular"
                />
              </div>
            </div>
          </div>

          {/* Pricing & Payment Details */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              3. Billing & Payment Calculation
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Number of Persons *
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  required
                  value={bill.persons}
                  onChange={(e) =>
                    setBill({
                      ...bill,
                      persons: Math.max(1, parseInt(e.target.value, 10) || 1),
                    })
                  }
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Rate per Person (₹) *
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={bill.pricePerPerson}
                  onChange={(e) =>
                    setBill({
                      ...bill,
                      pricePerPerson: Math.max(0, parseInt(e.target.value, 10) || 0),
                    })
                  }
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Discount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={bill.discount}
                  onChange={(e) =>
                    setBill({
                      ...bill,
                      discount: Math.max(0, parseInt(e.target.value, 10) || 0),
                    })
                  }
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm font-mono-tabular"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Extra Charges (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={bill.extraCharges}
                  onChange={(e) =>
                    setBill({
                      ...bill,
                      extraCharges: Math.max(0, parseInt(e.target.value, 10) || 0),
                    })
                  }
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Advance / Amount Paid (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={bill.advancePaid}
                  onChange={(e) => {
                    const adv = Math.max(0, parseInt(e.target.value, 10) || 0);
                    const newStatus =
                      adv >= totals.totalAmount && totals.totalAmount > 0
                        ? 'Paid in Full'
                        : adv > 0
                        ? 'Advance Paid'
                        : 'Payment Due';
                    setBill({
                      ...bill,
                      advancePaid: adv,
                      paymentStatus: newStatus,
                    });
                  }}
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 text-sm font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Mode
                </label>
                <select
                  value={bill.paymentMode}
                  onChange={(e) =>
                    setBill({
                      ...bill,
                      paymentMode: e.target.value as TourBillData['paymentMode'],
                    })
                  }
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="UPI / GPay / PhonePe">UPI / GPay / PhonePe</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer / NEFT">Bank Transfer / NEFT</option>
                  <option value="Card">Card</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Status
                </label>
                <select
                  value={bill.paymentStatus}
                  onChange={(e) =>
                    setBill({
                      ...bill,
                      paymentStatus: e.target.value as TourBillData['paymentStatus'],
                    })
                  }
                  className="w-full px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-sm"
                >
                  <option value="Paid in Full">Paid in Full</option>
                  <option value="Advance Paid">Advance Paid</option>
                  <option value="Payment Due">Payment Due</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bill Remarks / Pickup Notes (Optional)
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Pickup from Kotturu Main Bus Stand at 6:00 AM. Includes Food, Stay, Travel & Entry Tickets."
                value={bill.notes}
                onChange={(e) => setBill({ ...bill, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
            <button
              type="submit"
              disabled={generatingPdf || savingBill}
              className="flex-1 py-3 px-4 min-h-[46px] rounded-xl bg-slate-950 text-white hover:bg-sky-700 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4 text-amber-400" />
              <span>
                {generatingPdf
                  ? 'Saving & Generating PDF...'
                  : 'Save & Download Bill (PDF)'}
              </span>
            </button>

            <button
              type="button"
              disabled={savingBill}
              onClick={handleSaveBillOnly}
              className="py-3 px-4 min-h-[46px] rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4 text-sky-600" />
              <span>{savingBill ? 'Saving...' : 'Save Bill to Dashboard'}</span>
            </button>

            <a
              href={buildCustomerWhatsAppBillMessage(bill)}
              target="_blank"
              rel="noopener noreferrer"
              className="py-3 px-4 min-h-[46px] rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp Bill</span>
            </a>
          </div>

          {readyPdf && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-emerald-950">
                <div className="font-bold">PDF Ready: {readyPdf.invoiceNumber}</div>
                <div className="text-emerald-800">
                  If download did not start automatically, tap a button below:
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={readyPdf.blobUrl}
                  download={readyPdf.fileName}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>Download PDF</span>
                </a>
                <a
                  href={readyPdf.blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-lg border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open / Print</span>
                </a>
              </div>
            </div>
          )}
        </form>

        {/* RIGHT COLUMN: LIVE INVOICE PREVIEW CARD */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 uppercase tracking-wider">
              <FileText className="w-4 h-4 text-sky-600" />
              <span>Live A4 PDF Bill Preview</span>
            </div>
            <span className="text-xs text-slate-500 font-mono-tabular">{bill.invoiceNumber}</span>
          </div>

          <div className="bg-white border border-slate-300 rounded-2xl overflow-hidden shadow-md">
            {/* Preview Header Banner */}
            <div className="bg-slate-950 text-white p-5 sm:p-6 border-b-4 border-amber-400 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={OFFICIAL_LOGO_URL}
                  alt="NRej Travelling Agency Logo"
                  className="w-12 h-12 rounded-xl object-contain bg-white p-1 shrink-0"
                />
                <div>
                  <div className="text-lg font-bold text-white font-display">
                    {settings.agencyName}
                  </div>
                  <div className="text-xs text-amber-400 italic">“{settings.tagline}”</div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    {settings.location} · {settings.phone}
                  </div>
                </div>
              </div>

              <div className="sm:text-right">
                <div className="text-xs font-bold tracking-wider text-amber-400 uppercase">
                  Official Tour Bill
                </div>
                <div className="text-sm font-bold text-white font-mono-tabular mt-0.5">
                  {bill.invoiceNumber}
                </div>
                <div className="text-xs text-slate-300 font-mono-tabular">
                  Date: {bill.invoiceDate}
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5 text-xs sm:text-sm">
              {/* Customer & Tour Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-sky-700 uppercase">Billed To</div>
                  <div className="font-bold text-slate-950 text-sm">
                    {bill.customerName || 'Customer Name'}
                  </div>
                  <div className="text-xs text-slate-600 font-mono-tabular">
                    Mobile: {bill.customerMobile || 'Not specified'}
                  </div>
                  {bill.customerEmail && (
                    <div className="text-xs text-slate-600">{bill.customerEmail}</div>
                  )}
                  <div className="text-xs text-slate-500">{bill.customerAddress}</div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                  <div className="text-[11px] font-bold text-sky-700 uppercase">
                    Tour Itinerary
                  </div>
                  <div className="font-bold text-slate-950 text-sm">
                    Destination: {bill.destination}
                  </div>
                  <div className="text-xs text-slate-700 font-medium">{bill.packageName}</div>
                  <div className="text-xs text-slate-600">Duration: {bill.duration}</div>
                  <div className="text-xs text-slate-600 font-mono-tabular">
                    Travel Date: {bill.travelDate} · {bill.persons} Person(s)
                  </div>
                </div>
              </div>

              {/* Inclusions Strip */}
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200/80">
                <div className="text-[11px] font-bold text-sky-800 uppercase mb-1.5">
                  All-Inclusive Package Benefits
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-800">
                  {bill.includes.map((inc, index) => (
                    <span key={index} className="inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>{inc}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Itemized Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[11px] uppercase">
                      <th className="py-2.5 px-3 font-semibold">Description</th>
                      <th className="py-2.5 px-2 font-semibold text-center">Persons</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Rate</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    <tr>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">
                          {bill.packageName} — {bill.destination}
                        </div>
                        <div className="text-[11px] text-slate-500">{bill.duration}</div>
                      </td>
                      <td className="py-3 px-2 text-center font-mono-tabular font-semibold">
                        {bill.persons}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular">
                        ₹{bill.pricePerPerson.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900">
                        ₹{totals.baseAmount.toLocaleString('en-IN')}
                      </td>
                    </tr>

                    {totals.extras > 0 && (
                      <tr>
                        <td className="py-2.5 px-3 text-slate-700">{bill.extraChargesLabel}</td>
                        <td className="py-2.5 px-2 text-center font-mono-tabular">1</td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular">
                          ₹{totals.extras.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold">
                          ₹{totals.extras.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    )}

                    {totals.discount > 0 && (
                      <tr className="text-emerald-700 bg-emerald-50/50">
                        <td className="py-2.5 px-3 font-medium">Special Agency Discount</td>
                        <td className="py-2.5 px-2 text-center">-</td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular">
                          - ₹{totals.discount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold">
                          - ₹{totals.discount.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Totals Breakdown */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
                <div className="space-y-1 text-xs text-slate-600">
                  <div>
                    <span className="font-semibold text-slate-800">Payment Mode:</span>{' '}
                    {bill.paymentMode}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Payment Status:</span>{' '}
                    <span className="font-bold text-sky-700">{bill.paymentStatus}</span>
                  </div>
                  {bill.notes && (
                    <div className="pt-1 text-[11px] text-slate-500 max-w-xs">
                      <span className="font-semibold text-slate-700">Notes:</span> {bill.notes}
                    </div>
                  )}
                </div>

                <div className="w-full sm:w-64 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Total Bill Amount:</span>
                    <span className="font-bold text-slate-950 font-mono-tabular text-sm">
                      ₹{totals.totalAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>Advance Paid:</span>
                    <span className="font-semibold font-mono-tabular">
                      ₹{totals.advance.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-slate-900">
                    <span>Balance Due:</span>
                    <span className="font-mono-tabular text-amber-700">
                      ₹{totals.balanceDue.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM SECTION: SAVED BILLS HISTORY IN DASHBOARD */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h3 className="text-lg font-bold text-slate-950">
              Saved Bills & Invoice History ({savedBills.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              All generated bills stored in your dashboard database. Re-download PDFs, edit payment status, or share via WhatsApp anytime.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search bill no, customer, mobile..."
                value={billSearchQuery}
                onChange={(e) => setBillSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-2 min-h-[38px] rounded-lg border border-slate-300 text-xs w-56 sm:w-64"
              />
            </div>

            <button
              type="button"
              onClick={fetchSavedBills}
              className="px-3.5 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Refresh Saved Bills
            </button>
          </div>
        </div>

        {/* Financial Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500 font-medium">Total Saved Bills</div>
            <div className="text-2xl font-bold text-slate-950 font-mono-tabular mt-1">
              {savedBills.length}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500 font-medium">Total Billed Amount</div>
            <div className="text-2xl font-bold text-slate-950 font-mono-tabular mt-1">
              ₹{totalBilledRevenue.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
            <div className="text-xs text-emerald-800 font-medium">Total Advance / Collected</div>
            <div className="text-2xl font-bold text-emerald-800 font-mono-tabular mt-1">
              ₹{totalAdvanceCollected.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200">
            <div className="text-xs text-amber-800 font-medium">Total Balance Pending</div>
            <div className="text-2xl font-bold text-amber-800 font-mono-tabular mt-1">
              ₹{totalBalancePending.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Saved Bills List */}
        {loadingBills ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Loading saved bills from dashboard...
          </div>
        ) : filteredSavedBills.length === 0 ? (
          <div className="p-10 text-center bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <FileText className="w-8 h-8 text-slate-400 mx-auto" />
            <div className="text-sm font-semibold text-slate-900">No Saved Bills Found</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Use the Bill Generator form above and click “Save & Download Bill (PDF)” or “Save Bill to Dashboard” to store customer bills here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSavedBills.map((saved) => (
              <div
                key={saved.id}
                className="p-4 sm:p-5 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono-tabular font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-md">
                      {saved.invoiceNumber}
                    </span>
                    <span className="font-bold text-slate-950 text-sm">{saved.customerName}</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono-tabular text-slate-700">{saved.customerMobile}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 font-mono-tabular">
                      Bill Date: {saved.invoiceDate}
                    </span>
                  </div>

                  <div className="text-xs sm:text-sm text-slate-700">
                    <span className="font-semibold text-slate-900">{saved.packageName}</span> to{' '}
                    <span className="font-semibold text-slate-900">{saved.destination}</span> ·{' '}
                    <span className="font-mono-tabular">{saved.persons}</span> Person(s) · Travel:{' '}
                    <span className="font-mono-tabular">{saved.travelDate}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-tabular pt-0.5">
                    <span className="font-bold text-slate-950">
                      Total: ₹{(saved.totalAmount || 0).toLocaleString('en-IN')}
                    </span>
                    <span className="text-emerald-700 font-semibold">
                      Paid: ₹{(saved.advancePaid || 0).toLocaleString('en-IN')} ({saved.paymentMode})
                    </span>
                    <span
                      className={
                        (saved.balanceDue || 0) > 0
                          ? 'text-amber-700 font-semibold'
                          : 'text-slate-500'
                      }
                    >
                      Balance: ₹{(saved.balanceDue || 0).toLocaleString('en-IN')}
                    </span>
                    <span className="font-sans font-semibold text-sky-800">
                      Status: {saved.paymentStatus}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadSavedBillPdf(saved)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-400" />
                    <span>Download PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLoadSavedBillForEdit(saved)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-sky-600" />
                    <span>Edit Bill</span>
                  </button>

                  <a
                    href={buildCustomerWhatsAppBillMessage(saved)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handleDeleteSavedBill(saved.id, saved.invoiceNumber)}
                    className="p-2 min-h-[38px] rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
                    title="Delete saved bill"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
