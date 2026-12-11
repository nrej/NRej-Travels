import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Calendar,
  Download,
  FileText,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  BookingInquiry,
  Destination,
  SavedBillRecord,
  Testimonial,
  TravelPackage,
} from '../types';
import { isNonKarnatakaDestination } from '../data/defaultData';

interface AnalyticsDashboardTabProps {
  bookings: BookingInquiry[];
  savedBills: SavedBillRecord[];
  packages: TravelPackage[];
  destinations: Destination[];
  testimonials: Testimonial[];
  loadingData: boolean;
  onRefreshAll: () => Promise<void>;
  onNavigateToTab: (tab: 'bookings' | 'billing' | 'packages' | 'destinations') => void;
  onOpenBillForInquiry: (booking: BookingInquiry) => void;
  onNotice: (msg: string) => void;
}

type TimeRange = 'all' | '30d' | '90d' | 'year';
type RegionFilter = 'all' | 'karnataka' | 'non-karnataka';
type RevenueChartMode = 'trend' | 'payment-mode';
type DestinationMetric = 'revenue' | 'travellers';
type LedgerFilter = 'all' | 'pending';

const STATUS_COLORS: Record<string, string> = {
  new: '#0284C7',
  contacted: '#D97706',
  confirmed: '#059669',
  completed: '#0F172A',
  cancelled: '#DC2626',
};

const STATUS_LABELS: Record<string, string> = {
  new: 'New Inquiry',
  contacted: 'Contacted',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const PAYMENT_MODE_COLORS = ['#0284C7', '#059669', '#D97706', '#475569'];

function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

function formatCompactInr(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return `₹${Math.round(amount)}`;
}

function parseRecordDate(
  dateStr?: string,
  timestamp?: unknown
): Date | null {
  if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const sec = (timestamp as { seconds?: number } | undefined)?.seconds;
  if (typeof sec === 'number' && sec > 0) {
    return new Date(sec * 1000);
  }
  return null;
}

function isWithinRange(date: Date | null, range: TimeRange): boolean {
  if (range === 'all') return true;
  if (!date) return false;
  const now = new Date();
  if (range === 'year') {
    return date.getFullYear() === now.getFullYear();
  }
  const diffDays = (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24);
  if (range === '30d') return diffDays <= 30 && diffDays >= -365;
  if (range === '90d') return diffDays <= 90 && diffDays >= -365;
  return true;
}

function formatMonthKey(date: Date): { key: string; label: string } {
  const year = date.getFullYear();
  const month = date.getMonth();
  const key = `${year}-${String(month + 1).padStart(2, '0')}`;
  const label = date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
  return { key, label };
}

export const AnalyticsDashboardTab: React.FC<AnalyticsDashboardTabProps> = ({
  bookings,
  savedBills,
  packages,
  destinations,
  testimonials,
  loadingData,
  onRefreshAll,
  onNavigateToTab,
  onOpenBillForInquiry,
  onNotice,
}) => {
  const [timeRange, setTimeRange] = useState<TimeRange>('all');
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [revenueChartMode, setRevenueChartMode] = useState<RevenueChartMode>('trend');
  const [destMetric, setDestMetric] = useState<DestinationMetric>('revenue');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');

  const matchesRegion = (destName: string): boolean => {
    if (regionFilter === 'all') return true;
    const isNonKa = isNonKarnatakaDestination(destName || '', destinations);
    return regionFilter === 'non-karnataka' ? isNonKa : !isNonKa;
  };

  // Filtered datasets
  const filteredBills = useMemo(() => {
    return savedBills.filter((b) => {
      const dt = parseRecordDate(b.invoiceDate, b.createdAt);
      return isWithinRange(dt, timeRange) && matchesRegion(b.destination);
    });
  }, [savedBills, timeRange, regionFilter, destinations]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const dt = parseRecordDate(b.travelDate, b.createdAt);
      return isWithinRange(dt, timeRange) && matchesRegion(b.destination);
    });
  }, [bookings, timeRange, regionFilter, destinations]);

  // Core Executive KPIs
  const kpis = useMemo(() => {
    const totalRevenue = filteredBills.reduce((acc, b) => acc + (Number(b.totalAmount) || 0), 0);
    const totalCollected = filteredBills.reduce((acc, b) => acc + (Number(b.advancePaid) || 0), 0);
    const totalPending = filteredBills.reduce((acc, b) => acc + (Number(b.balanceDue) || 0), 0);
    const avgBillValue = filteredBills.length > 0 ? totalRevenue / filteredBills.length : 0;
    const collectionRate = totalRevenue > 0 ? Math.min(100, (totalCollected / totalRevenue) * 100) : 0;

    const totalInquiries = filteredBookings.length;
    const confirmedOrDone = filteredBookings.filter(
      (b) => b.status === 'confirmed' || b.status === 'completed'
    ).length;
    const activeOpenInquiries = filteredBookings.filter(
      (b) => b.status === 'new' || b.status === 'contacted'
    ).length;
    const conversionRate = totalInquiries > 0 ? (confirmedOrDone / totalInquiries) * 100 : 0;

    const billedPersons = filteredBills.reduce((acc, b) => acc + (Number(b.persons) || 0), 0);
    const inquiryPersons = filteredBookings.reduce((acc, b) => acc + (Number(b.persons) || 0), 0);
    const totalTravellers = billedPersons > 0 ? billedPersons : inquiryPersons;
    const avgGroupSize =
      filteredBills.length > 0
        ? billedPersons / filteredBills.length
        : filteredBookings.length > 0
        ? inquiryPersons / filteredBookings.length
        : 0;

    const avgRating =
      testimonials.length > 0
        ? testimonials.reduce((acc, t) => acc + (Number(t.rating) || 5), 0) / testimonials.length
        : 5.0;

    return {
      totalRevenue,
      totalCollected,
      totalPending,
      avgBillValue,
      collectionRate,
      totalInquiries,
      confirmedOrDone,
      activeOpenInquiries,
      conversionRate,
      totalTravellers,
      billedPersons,
      inquiryPersons,
      avgGroupSize,
      avgRating,
    };
  }, [filteredBills, filteredBookings, testimonials]);

  // Monthly Revenue & Cashflow Trend
  const monthlyTrendData = useMemo(() => {
    const map = new Map<
      string,
      { key: string; month: string; revenue: number; collected: number; pending: number; bills: number }
    >();

    for (const bill of filteredBills) {
      const dt = parseRecordDate(bill.invoiceDate, bill.createdAt) || new Date();
      const { key, label } = formatMonthKey(dt);
      const existing = map.get(key) || {
        key,
        month: label,
        revenue: 0,
        collected: 0,
        pending: 0,
        bills: 0,
      };
      existing.revenue += Number(bill.totalAmount) || 0;
      existing.collected += Number(bill.advancePaid) || 0;
      existing.pending += Number(bill.balanceDue) || 0;
      existing.bills += 1;
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [filteredBills]);

  // Payment Mode Breakdown
  const paymentModeData = useMemo(() => {
    const map = new Map<string, { mode: string; collected: number; count: number }>();
    for (const bill of filteredBills) {
      const mode = bill.paymentMode || 'UPI / GPay / PhonePe';
      const existing = map.get(mode) || { mode, collected: 0, count: 0 };
      existing.collected += Number(bill.advancePaid) || 0;
      existing.count += 1;
      map.set(mode, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.collected - a.collected);
  }, [filteredBills]);

  // Booking Status Funnel Data
  const bookingStatusData = useMemo(() => {
    const counts: Record<string, number> = {
      new: 0,
      contacted: 0,
      confirmed: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const b of filteredBookings) {
      const st = b.status || 'new';
      counts[st] = (counts[st] || 0) + 1;
    }
    return Object.entries(counts)
      .map(([status, value]) => ({
        status,
        name: STATUS_LABELS[status] || status,
        value,
        color: STATUS_COLORS[status] || '#64748B',
      }))
      .filter((item) => item.value > 0);
  }, [filteredBookings]);

  // Destination Performance Data
  const destinationChartData = useMemo(() => {
    const map = new Map<
      string,
      { destination: string; revenue: number; travellers: number; inquiries: number; bills: number }
    >();

    for (const bill of filteredBills) {
      const name = (bill.destination || 'Other').trim();
      const entry = map.get(name) || {
        destination: name,
        revenue: 0,
        travellers: 0,
        inquiries: 0,
        bills: 0,
      };
      entry.revenue += Number(bill.totalAmount) || 0;
      entry.travellers += Number(bill.persons) || 0;
      entry.bills += 1;
      map.set(name, entry);
    }

    for (const bk of filteredBookings) {
      const name = (bk.destination || 'Other').trim();
      const entry = map.get(name) || {
        destination: name,
        revenue: 0,
        travellers: 0,
        inquiries: 0,
        bills: 0,
      };
      entry.inquiries += 1;
      if (entry.bills === 0) {
        entry.travellers += Number(bk.persons) || 0;
      }
      map.set(name, entry);
    }

    return Array.from(map.values())
      .sort((a, b) =>
        destMetric === 'revenue' ? b.revenue - a.revenue : b.travellers - a.travellers
      )
      .slice(0, 7);
  }, [filteredBills, filteredBookings, destMetric]);

  // Package Tier & Regional Mix
  const packageBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { packageName: string; revenue: number; travellers: number; bills: number; inquiries: number }
    >();

    for (const pkg of packages) {
      map.set(pkg.title, {
        packageName: pkg.title,
        revenue: 0,
        travellers: 0,
        bills: 0,
        inquiries: 0,
      });
    }

    for (const bill of filteredBills) {
      const key = bill.packageName || 'Custom Package';
      const entry = map.get(key) || {
        packageName: key,
        revenue: 0,
        travellers: 0,
        bills: 0,
        inquiries: 0,
      };
      entry.revenue += Number(bill.totalAmount) || 0;
      entry.travellers += Number(bill.persons) || 0;
      entry.bills += 1;
      map.set(key, entry);
    }

    for (const bk of filteredBookings) {
      const key = bk.selectedPackage || 'Custom Package';
      const entry = map.get(key) || {
        packageName: key,
        revenue: 0,
        travellers: 0,
        bills: 0,
        inquiries: 0,
      };
      entry.inquiries += 1;
      map.set(key, entry);
    }

    const list = Array.from(map.values()).sort(
      (a, b) => b.revenue - a.revenue || b.inquiries - a.inquiries
    );
    const maxRev = Math.max(1, ...list.map((i) => i.revenue));
    const maxInq = Math.max(1, ...list.map((i) => i.inquiries));
    return { list, maxRev, maxInq };
  }, [packages, filteredBills, filteredBookings]);

  // Regional Revenue Split (Karnataka vs Non-Karnataka Kerala & TN)
  const regionSplit = useMemo(() => {
    let kaRev = 0;
    let kaCount = 0;
    let nonKaRev = 0;
    let nonKaCount = 0;

    for (const bill of filteredBills) {
      if (isNonKarnatakaDestination(bill.destination || '', destinations)) {
        nonKaRev += Number(bill.totalAmount) || 0;
        nonKaCount += 1;
      } else {
        kaRev += Number(bill.totalAmount) || 0;
        kaCount += 1;
      }
    }
    const total = kaRev + nonKaRev;
    return {
      kaRev,
      kaCount,
      kaPct: total > 0 ? Math.round((kaRev / total) * 100) : 0,
      nonKaRev,
      nonKaCount,
      nonKaPct: total > 0 ? Math.round((nonKaRev / total) * 100) : 0,
    };
  }, [filteredBills, destinations]);

  // Ledger Rows
  const ledgerRows = useMemo(() => {
    const base =
      ledgerFilter === 'pending'
        ? filteredBills.filter((b) => (Number(b.balanceDue) || 0) > 0)
        : filteredBills;
    return base.slice(0, 10);
  }, [filteredBills, ledgerFilter]);

  const handleExportCsv = () => {
    const headers = [
      'Invoice Number',
      'Bill Date',
      'Customer Name',
      'Mobile',
      'Destination',
      'Package',
      'Travel Date',
      'Persons',
      'Total Amount (INR)',
      'Advance Paid (INR)',
      'Balance Due (INR)',
      'Payment Mode',
      'Payment Status',
    ];

    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };

    const rows = filteredBills.map((b) =>
      [
        b.invoiceNumber,
        b.invoiceDate,
        b.customerName,
        b.customerMobile,
        b.destination,
        b.packageName,
        b.travelDate,
        b.persons,
        b.totalAmount,
        b.advancePaid,
        b.balanceDue,
        b.paymentMode,
        b.paymentStatus,
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `NRej_Analytics_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
      URL.revokeObjectURL(url);
    }, 1000);
    onNotice(`Exported ${filteredBills.length} bill record(s) to CSV.`);
  };

  if (loadingData && savedBills.length === 0 && bookings.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-xl bg-white border border-slate-200 p-5 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
          <div className="lg:col-span-4 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* TOP CONTROL BAR: TITLE + FILTERS + EXPORT */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-950 tracking-tight">
            Agency Performance & Revenue Analytics
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Live financial metrics, booking funnel conversion, destination demand, and collection tracking across Karnataka, Kerala & Tamil Nadu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Time Range Segmented Control */}
          <div
            role="group"
            aria-label="Filter analytics by time range"
            className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg"
          >
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: '30d', label: '30 Days' },
                { id: '90d', label: '90 Days' },
                { id: 'year', label: 'This Year' },
              ] as { id: TimeRange; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id)}
                className={`px-3 py-1.5 min-h-[34px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  timeRange === opt.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Region Filter */}
          <select
            aria-label="Filter analytics by region"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as RegionFilter)}
            className="px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
          >
            <option value="all">All Regions</option>
            <option value="karnataka">Karnataka Only</option>
            <option value="non-karnataka">Kerala & Tamil Nadu</option>
          </select>

          <button
            type="button"
            onClick={onRefreshAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredBills.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* ROW 1: EXECUTIVE 4-COLUMN KPI STRIP (Single-Elevation, Tabular Numerals, Zero Pill Clutter) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Billed Revenue */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Billed Revenue</span>
            <TrendingUp className="w-4 h-4 text-sky-600" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-950 font-mono-tabular tracking-tight">
              {formatInr(kpis.totalRevenue)}
            </div>
            <div className="text-xs text-slate-500 mt-1.5 font-mono-tabular">
              {filteredBills.length} bill{filteredBills.length === 1 ? '' : 's'} · Avg{' '}
              {formatInr(kpis.avgBillValue)}
            </div>
          </div>
        </div>

        {/* KPI 2: Cash Collected & Pending Balance */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Collected Cashflow</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-bold text-emerald-700 font-mono-tabular tracking-tight">
              {formatInr(kpis.totalCollected)}
            </div>
            <div className="mt-2 space-y-1.5">
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                  style={{ width: `${kpis.collectionRate}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs font-mono-tabular">
                <span className="text-slate-600">{Math.round(kpis.collectionRate)}% collected</span>
                <span className={kpis.totalPending > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                  Due: {formatInr(kpis.totalPending)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* KPI 3: Booking Inquiries & Conversion */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Booking Inquiries</span>
            <Calendar className="w-4 h-4 text-sky-600" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-950 font-mono-tabular tracking-tight">
              {kpis.totalInquiries}
            </div>
            <div className="text-xs text-slate-500 mt-1.5 font-mono-tabular">
              {kpis.confirmedOrDone} confirmed ({Math.round(kpis.conversionRate)}%) ·{' '}
              <span className={kpis.activeOpenInquiries > 0 ? 'text-sky-700 font-semibold' : ''}>
                {kpis.activeOpenInquiries} open
              </span>
            </div>
          </div>
        </div>

        {/* KPI 4: Travellers Served & Customer Satisfaction */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Travellers & Rating</span>
            <Users className="w-4 h-4 text-amber-600" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-950 font-mono-tabular tracking-tight">
              {kpis.totalTravellers.toLocaleString('en-IN')}
            </div>
            <div className="text-xs text-slate-500 mt-1.5 font-mono-tabular">
              Avg {kpis.avgGroupSize.toFixed(1)} pax/trip · {kpis.avgRating.toFixed(1)}/5 ({testimonials.length} reviews)
            </div>
          </div>
        </div>
      </div>

      {/* ROW 2: PRIMARY REVENUE CHART (8 COLS) + BOOKING PIPELINE DONUT (4 COLS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Revenue & Cashflow / Payment Modes */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                {revenueChartMode === 'trend'
                  ? 'Monthly Revenue & Collection Trend'
                  : 'Revenue Collected by Payment Mode'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {revenueChartMode === 'trend'
                  ? 'Compare total tour billing against advance and full payments collected each month.'
                  : 'Distribution of collected funds across UPI, Cash, Bank Transfer, and Card.'}
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setRevenueChartMode('trend')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  revenueChartMode === 'trend'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Monthly Trend
              </button>
              <button
                type="button"
                onClick={() => setRevenueChartMode('payment-mode')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  revenueChartMode === 'payment-mode'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Payment Modes
              </button>
            </div>
          </div>

          <div className="h-[290px] w-full pt-5">
            {filteredBills.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-3 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                <FileText className="w-7 h-7 text-slate-400" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    No Billing Data for Selected Filter
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 max-w-sm">
                    Generate and save your first customer tour bill to unlock live monthly revenue and cashflow charts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateToTab('billing')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[38px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Create Customer Bill</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : revenueChartMode === 'trend' ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={monthlyTrendData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="nrejRevFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0284C7" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0284C7" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="nrejColFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#059669" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactInr(Number(v))}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatInr(Number(value) || 0),
                      name === 'revenue'
                        ? 'Total Billed'
                        : name === 'collected'
                        ? 'Collected'
                        : 'Pending Due',
                    ]}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                    itemStyle={{ color: '#F8FAFC' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#0284C7"
                    strokeWidth={2.5}
                    fill="url(#nrejRevFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="collected"
                    stroke="#059669"
                    strokeWidth={2.2}
                    fill="url(#nrejColFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={paymentModeData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="mode"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactInr(Number(v))}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [formatInr(Number(value) || 0), 'Collected']}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="collected" radius={[6, 6, 0, 0]} maxBarSize={56}>
                    {paymentModeData.map((entry, idx) => (
                      <Cell
                        key={entry.mode}
                        fill={PAYMENT_MODE_COLORS[idx % PAYMENT_MODE_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {filteredBills.length > 0 && revenueChartMode === 'trend' && (
            <div className="pt-4 mt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex items-center gap-5">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-0.5 bg-sky-600 inline-block" />
                  <span>Total Billed</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
                  <span>Advance / Collected</span>
                </span>
              </div>
              <div className="font-mono-tabular text-slate-500">
                Karnataka: {regionSplit.kaPct}% ({formatInr(regionSplit.kaRev)}) · Kerala & TN:{' '}
                {regionSplit.nonKaPct}% ({formatInr(regionSplit.nonKaRev)})
              </div>
            </div>
          )}
        </div>

        {/* Right: Booking Inquiry Pipeline Donut */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-950">Booking Funnel Status</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Live breakdown of customer inquiries
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateToTab('bookings')}
              className="text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>

          {bookingStatusData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 space-y-2">
              <Calendar className="w-7 h-7 text-slate-400" />
              <div className="text-sm font-semibold text-slate-900">No Inquiries Yet</div>
              <p className="text-xs text-slate-500 max-w-xs">
                Customer booking submissions from the website will automatically populate this funnel.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between pt-3">
              <div className="h-[195px] w-full relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={bookingStatusData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {bookingStatusData.map((item) => (
                        <Cell key={item.status} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown, name: unknown) => [
                        `${val} inquiry${Number(val) === 1 ? '' : 'ies'}`,
                        String(name),
                      ]}
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: 'none',
                        borderRadius: '10px',
                        color: '#F8FAFC',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-bold text-slate-950 font-mono-tabular">
                    {filteredBookings.length}
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">Inquiries</span>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-slate-100">
                {bookingStatusData.map((item) => {
                  const pct =
                    filteredBookings.length > 0
                      ? Math.round((item.value / filteredBookings.length) * 100)
                      : 0;
                  return (
                    <div
                      key={item.status}
                      className="flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2 text-slate-700">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-medium">{item.name}</span>
                      </div>
                      <div className="font-mono-tabular text-slate-900 font-semibold">
                        {item.value}{' '}
                        <span className="text-slate-400 font-normal">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ROW 3: TOP DESTINATIONS (6 COLS) + PACKAGE PERFORMANCE BREAKDOWN (6 COLS) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Destination Demand & Revenue */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-950">Top Destinations Performance</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Highest-demand Karnataka, Kerala & Tamil Nadu spots
              </p>
            </div>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setDestMetric('revenue')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  destMetric === 'revenue'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Revenue (₹)
              </button>
              <button
                type="button"
                onClick={() => setDestMetric('travellers')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  destMetric === 'travellers'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Travellers
              </button>
            </div>
          </div>

          <div className="h-[260px] w-full pt-4">
            {destinationChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500 bg-slate-50/70 rounded-lg border border-dashed border-slate-200">
                Destination rankings will appear as bookings or bills are recorded.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={destinationChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) =>
                      destMetric === 'revenue' ? formatCompactInr(Number(v)) : String(v)
                    }
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="destination"
                    width={96}
                    tick={{ fontSize: 11, fill: '#0F172A', fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [
                      destMetric === 'revenue'
                        ? formatInr(Number(value) || 0)
                        : `${Number(value) || 0} travellers`,
                      destMetric === 'revenue' ? 'Billed Revenue' : 'Travellers',
                    ]}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey={destMetric}
                    fill={destMetric === 'revenue' ? '#0F172A' : '#0284C7'}
                    radius={[0, 6, 6, 0]}
                    barSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Right: Package Tier Performance Breakdown */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-950">Package Tier Analytics</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Revenue, bills, and inquiry volume per tour package
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateToTab('packages')}
              className="text-xs font-semibold text-sky-700 hover:text-sky-900 hover:underline cursor-pointer"
            >
              Edit Pricing
            </button>
          </div>

          <div className="divide-y divide-slate-100 flex-1 flex flex-col justify-center pt-2">
            {packageBreakdown.list.map((pkg) => {
              const barPct =
                pkg.revenue > 0
                  ? Math.max(6, Math.round((pkg.revenue / packageBreakdown.maxRev) * 100))
                  : pkg.inquiries > 0
                  ? Math.max(6, Math.round((pkg.inquiries / packageBreakdown.maxInq) * 100))
                  : 0;
              return (
                <div key={pkg.packageName} className="py-3.5 space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                      {pkg.packageName}
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-slate-950 font-mono-tabular shrink-0">
                      {formatInr(pkg.revenue)}
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-600 rounded-full transition-all duration-300"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono-tabular">
                    <span>
                      {pkg.bills} bill{pkg.bills === 1 ? '' : 's'} · {pkg.travellers} pax
                    </span>
                    <span>
                      {pkg.inquiries} inquir{pkg.inquiries === 1 ? 'y' : 'ies'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ROW 4: HIGH-DENSITY BILLING LEDGER & ACTIONABLE INQUIRIES */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-slate-950">
              Recent Financial Ledger & Balance Watchlist
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Track paid invoices and follow up on pending customer balances directly.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setLedgerFilter('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  ledgerFilter === 'all'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Recent Bills ({filteredBills.length})
              </button>
              <button
                type="button"
                onClick={() => setLedgerFilter('pending')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  ledgerFilter === 'pending'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                Pending Due ({filteredBills.filter((b) => (Number(b.balanceDue) || 0) > 0).length})
              </button>
            </div>
          </div>
        </div>

        {ledgerRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-sm font-semibold text-slate-900">
              {ledgerFilter === 'pending'
                ? 'All Customer Balances Are Settled'
                : 'No Bills Recorded Yet'}
            </div>
            <p className="text-xs text-slate-500">
              {ledgerFilter === 'pending'
                ? 'Zero pending balances in the current filter range.'
                : 'Head to the Generate Bill (PDF) tab to issue and track customer tour bills.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-5">Bill No / Date</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Destination & Package</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {ledgerRows.map((row) => {
                  const due = Number(row.balanceDue) || 0;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-5 font-mono-tabular">
                        <div className="font-semibold text-slate-950">{row.invoiceNumber}</div>
                        <div className="text-[11px] text-slate-500">{row.invoiceDate}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{row.customerName}</div>
                        <div className="text-[11px] text-slate-500 font-mono-tabular">
                          {row.customerMobile}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900">{row.destination}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.packageName} · {row.persons} pax
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-slate-950">
                        {formatInr(row.totalAmount)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-tabular text-emerald-700 font-medium">
                        {formatInr(row.advancePaid)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono-tabular font-semibold ${
                          due > 0 ? 'text-amber-700' : 'text-slate-400'
                        }`}
                      >
                        {formatInr(due)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <span
                          className={`font-semibold ${
                            row.paymentStatus === 'Paid in Full'
                              ? 'text-emerald-700'
                              : row.paymentStatus === 'Advance Paid'
                              ? 'text-amber-700'
                              : 'text-red-600'
                          }`}
                        >
                          {row.paymentStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* UNBILLED OPEN INQUIRIES QUICK ACTION STRIP */}
      {filteredBookings.filter((b) => b.status === 'new' || b.status === 'contacted').length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-950">
                Open Inquiries Ready for Follow-Up & Billing
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Convert open customer inquiries directly into official tour bills.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateToTab('bookings')}
              className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
            >
              View All Inquiries
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {filteredBookings
              .filter((b) => b.status === 'new' || b.status === 'contacted')
              .slice(0, 4)
              .map((inq) => (
                <div
                  key={inq.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-semibold text-slate-950">
                      {inq.customerName}{' '}
                      <span className="text-slate-400 font-normal">·</span>{' '}
                      <span className="font-mono-tabular text-slate-600 font-normal">
                        {inq.mobile}
                      </span>
                    </div>
                    <div className="text-slate-600">
                      {inq.destination} · {inq.selectedPackage} · {inq.persons} pax · Travel:{' '}
                      <span className="font-mono-tabular">{inq.travelDate}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenBillForInquiry(inq)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-400" />
                    <span>Generate Bill</span>
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
