import React, { useEffect, useRef, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Calendar, CheckCircle2, Copy, MessageCircle, Plus, Send, UserPlus, Users, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildBookingInquiryWhatsAppMessage,
  buildWhatsAppUrl,
} from '../lib/whatsapp';
import {
  isNonKarnatakaDestination,
  isNonKarnatakaPackage,
} from '../data/defaultData';
import { Destination, TravelerDetail, TravelPackage } from '../types';

const MAX_INLINE_TRAVELERS = 25;
const SMOOTH_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface TravelerFormRow {
  id: string;
  name: string;
  age: string;
  mobile: string;
}

interface BookingSectionProps {
  packages: TravelPackage[];
  destinations: Destination[];
  whatsappNumber: string;
  preselectedPackageTitle?: string;
  preselectedDestinationName?: string;
  preselectedDate?: string;
  preselectedPersons?: number;
}

export const BookingSection: React.FC<BookingSectionProps> = ({
  packages,
  destinations,
  whatsappNumber,
  preselectedPackageTitle,
  preselectedDestinationName,
  preselectedDate,
  preselectedPersons,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [destination, setDestination] = useState(
    preselectedDestinationName || (destinations[0]?.name ?? 'Mysuru')
  );
  const [selectedPackage, setSelectedPackage] = useState(
    preselectedPackageTitle || (packages[0]?.title ?? 'ONE DAY TRIP (Karnataka)')
  );
  const [persons, setPersons] = useState<number>(preselectedPersons || 2);
  const [travelDate, setTravelDate] = useState(preselectedDate || '');
  const [requirements, setRequirements] = useState('');

  const prefersReducedMotion = useReducedMotion();
  const nextTravelerIdRef = useRef<number>(2);

  // Multi-traveler details (shown whenever persons > 1)
  const [leadAge, setLeadAge] = useState<string>('');
  const [coTravelers, setCoTravelers] = useState<TravelerFormRow[]>([
    { id: 'traveler-1', name: '', age: '', mobile: '' },
  ]);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedInquiry, setSubmittedInquiry] = useState<{
    customerName: string;
    mobile: string;
    email: string;
    selectedPackage: string;
    destination: string;
    persons: number;
    travelDate: string;
    requirements: string;
    travelers?: TravelerDetail[];
  } | null>(null);

  const isNonKarnatakaDest = isNonKarnatakaDestination(destination, destinations);
  const eligiblePackages = packages.filter((pkg) =>
    isNonKarnatakaDest ? isNonKarnatakaPackage(pkg) : !isNonKarnatakaPackage(pkg)
  );
  const packagesToDisplay = eligiblePackages.length > 0 ? eligiblePackages : packages;

  useEffect(() => {
    if (preselectedDestinationName) {
      setDestination(preselectedDestinationName);
    }
  }, [preselectedDestinationName]);

  useEffect(() => {
    if (preselectedPackageTitle) {
      setSelectedPackage(preselectedPackageTitle);
    }
  }, [preselectedPackageTitle]);

  // Automatically keep selectedPackage valid for the chosen destination (Karnataka vs Non-Karnataka)
  useEffect(() => {
    const isCurrentValid = packagesToDisplay.some((p) => p.title === selectedPackage);
    if (!isCurrentValid && packagesToDisplay.length > 0) {
      setSelectedPackage(packagesToDisplay[0].title);
    }
  }, [destination, packagesToDisplay, selectedPackage]);

  useEffect(() => {
    if (preselectedDate) {
      setTravelDate(preselectedDate);
    }
  }, [preselectedDate]);

  useEffect(() => {
    if (preselectedPersons && preselectedPersons >= 1) {
      setPersons(preselectedPersons);
    }
  }, [preselectedPersons]);

  // Keep coTravelers array length synced with persons (excluding Traveler 1 who is Lead Traveler)
  useEffect(() => {
    const targetCoCount = Math.min(MAX_INLINE_TRAVELERS - 1, Math.max(0, persons - 1));
    setCoTravelers((prev) => {
      if (prev.length === targetCoCount) return prev;
      if (prev.length < targetCoCount) {
        const added = Array.from({ length: targetCoCount - prev.length }, () => ({
          id: `traveler-${nextTravelerIdRef.current++}`,
          name: '',
          age: '',
          mobile: '',
        }));
        return [...prev, ...added];
      }
      return prev.slice(0, targetCoCount);
    });
  }, [persons]);

  const updateCoTraveler = (
    id: string,
    field: keyof Omit<TravelerFormRow, 'id'>,
    value: string
  ) => {
    setCoTravelers((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const removeCoTraveler = (id: string) => {
    setCoTravelers((prev) => prev.filter((row) => row.id !== id));
    setPersons((prev) => Math.max(1, prev - 1));
  };

  const addCoTraveler = () => {
    if (persons >= 200) return;
    setPersons((prev) => Math.min(200, prev + 1));
  };

  const buildSanitizedTravelers = (): TravelerDetail[] => {
    if (persons <= 1) return [];
    const list: TravelerDetail[] = [
      {
        name: customerName.trim().slice(0, 100),
        age: Math.min(120, Math.max(1, parseInt(leadAge, 10) || 1)),
        mobile: mobile.trim().slice(0, 25),
      },
      ...coTravelers.map((t) => ({
        name: t.name.trim().slice(0, 100),
        age: Math.min(120, Math.max(1, parseInt(t.age, 10) || 1)),
        mobile: t.mobile.trim().slice(0, 25),
      })),
    ];
    return list.slice(0, MAX_INLINE_TRAVELERS);
  };

  const validateForm = (): string | null => {
    const cleanName = customerName.trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      return 'Please enter your full name (2 to 100 characters).';
    }
    const cleanMobile = mobile.trim();
    const mobileRegex = /^[0-9+\-()\s]+$/;
    if (cleanMobile.length < 7 || cleanMobile.length > 25 || !mobileRegex.test(cleanMobile)) {
      return 'Please enter a valid mobile number (7 to 25 digits).';
    }
    const cleanEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (cleanEmail.length < 5 || cleanEmail.length > 150 || !emailRegex.test(cleanEmail)) {
      return 'Please enter a valid email address.';
    }
    if (!selectedPackage || selectedPackage.trim().length < 2) {
      return 'Please select a travel package.';
    }
    if (!destination || destination.trim().length < 2) {
      return 'Please select or enter a travel destination.';
    }
    if (!Number.isFinite(persons) || persons < 1 || persons > 200) {
      return 'Number of persons must be between 1 and 200.';
    }
    if (!travelDate || travelDate.trim().length < 8 || travelDate.trim().length > 20) {
      return 'Please choose your preferred travel date.';
    }
    if (persons > 1) {
      const parsedLeadAge = parseInt(leadAge, 10);
      if (!Number.isFinite(parsedLeadAge) || parsedLeadAge < 1 || parsedLeadAge > 120) {
        return 'Please enter a valid age (1–120) for Traveler 1 (Lead Traveler).';
      }
      for (let i = 0; i < coTravelers.length; i++) {
        const travelerNo = i + 2;
        const t = coTravelers[i];
        const tName = t.name.trim();
        const tAge = parseInt(t.age, 10);
        const tMobile = t.mobile.trim();

        if (tName.length < 2 || tName.length > 100) {
          return `Please enter the full name for Traveler ${travelerNo} (2 to 100 characters).`;
        }
        if (!Number.isFinite(tAge) || tAge < 1 || tAge > 120) {
          return `Please enter a valid age (1–120) for Traveler ${travelerNo}.`;
        }
        if (tMobile.length < 7 || tMobile.length > 25 || !mobileRegex.test(tMobile)) {
          return `Please enter a valid mobile number for Traveler ${travelerNo} (or click "Same as Lead").`;
        }
      }
    }
    if (requirements.trim().length > 1000) {
      return 'Additional requirements cannot exceed 1,000 characters.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const errorMsg = validateForm();
    if (errorMsg) {
      setValidationError(errorMsg);
      return;
    }

    const travelersList = buildSanitizedTravelers();

    const payload: {
      customerName: string;
      mobile: string;
      email: string;
      selectedPackage: string;
      destination: string;
      persons: number;
      travelDate: string;
      requirements: string;
      travelers?: TravelerDetail[];
    } = {
      customerName: customerName.trim().slice(0, 100),
      mobile: mobile.trim().slice(0, 25),
      email: email.trim().slice(0, 150),
      selectedPackage: selectedPackage.trim().slice(0, 120),
      destination: destination.trim().slice(0, 120),
      persons: Number(persons),
      travelDate: travelDate.trim().slice(0, 20),
      requirements: requirements.trim().slice(0, 1000),
      ...(travelersList.length > 0 ? { travelers: travelersList } : {}),
    };

    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'bookings'), {
        ...payload,
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmittedInquiry(payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'bookings');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activePackageObj =
    packages.find((p) => p.title === selectedPackage) || packagesToDisplay[0] || packages[0];

  // Preview travelers for direct WhatsApp link before submission
  const draftTravelersPreview: TravelerDetail[] =
    persons > 1
      ? [
          ...(customerName.trim()
            ? [
                {
                  name: customerName.trim(),
                  age: parseInt(leadAge, 10) || 0,
                  mobile: mobile.trim() || 'Not entered',
                },
              ]
            : []),
          ...coTravelers
            .filter((t) => t.name.trim())
            .map((t) => ({
              name: t.name.trim(),
              age: parseInt(t.age, 10) || 0,
              mobile: t.mobile.trim() || mobile.trim() || 'Not entered',
            })),
        ]
      : [];

  return (
    <section id="booking" className="py-20 bg-slate-950 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Left Column: Package Assurance & Direct WhatsApp */}
          <div className="lg:col-span-5 space-y-6">
            <p className="text-xs font-semibold text-amber-400 tracking-wide">
              NRej Booking Inquiry Desk · Kotturu, Karnataka
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
              Plan Your Next Journey with Complete Peace of Mind
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Submit your travel inquiry below to record your preferred dates and group size with
              our tour coordinators. Karnataka destinations offer 1-Day (₹2,099), 2-Days (₹3,299),
              and 3-Days (₹4,499) packages, while Non-Karnataka tours are available exclusively for
              Kerala & Tamil Nadu as a 3-Days package at ₹8,499 per person.
            </p>

            {activePackageObj && (
              <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-baseline justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <p className="text-xs text-sky-400">
                      Selected Package Summary ({isNonKarnatakaDest ? 'Kerala & Tamil Nadu Only' : 'Karnataka Tour'})
                    </p>
                    <h3 className="text-lg font-bold text-white mt-0.5">
                      {activePackageObj.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">{activePackageObj.duration}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-bold text-amber-400 font-mono-tabular">
                      ₹{activePackageObj.price.toLocaleString('en-IN')}
                    </span>
                    <span className="block text-xs text-slate-400">per person</span>
                  </div>
                </div>
                <div className="text-xs text-slate-300 space-y-1.5">
                  <div className="font-semibold text-white">Package Inclusions:</div>
                  <div>{activePackageObj.includes.join(' · ')}</div>
                </div>
                <div className="pt-2 flex items-center justify-between text-xs text-slate-400 border-t border-slate-800/80">
                  <span>Estimated Total ({persons} {persons === 1 ? 'Person' : 'Persons'})</span>
                  <span className="text-sm font-bold text-white font-mono-tabular">
                    ₹{(activePackageObj.price * Math.max(1, persons)).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}

            <div className="p-5 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-300 space-y-2">
              <div className="font-semibold text-white">Package Eligibility Rules</div>
              <p className="leading-relaxed text-slate-400">
                • <span className="text-white font-medium">Karnataka Tour Packages:</span> 1 Day (₹2,099), 2 Days (₹3,299), and 3 Days (₹4,499) for Mysuru, Coorg, Chikkamagaluru, Hampi & Gokarna.
                <br />• <span className="text-amber-300 font-medium">Non-Karnataka (Kerala & Tamil Nadu Only):</span> Available ONLY for Kerala & Tamil Nadu as a 3 Days package at ₹8,499 per person (Ooty, Kanyakumari, Rameshwaram, Madurai & Munnar).
              </p>
            </div>
          </div>

          {/* Right Column: Validated Inquiry Form or Inquiry Recorded + WhatsApp Option */}
          <div className="lg:col-span-7">
            <div className="bg-white text-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-lg">
              {submittedInquiry ? (
                <div className="space-y-6 py-4">
                  <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-sky-700">
                      Inquiry Logged · Pending Coordinator Review
                    </p>
                    <h3 className="text-2xl font-bold text-slate-900 mt-1">
                      Your Travel Inquiry Has Been Recorded
                    </h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                      Thank you, <span className="font-semibold text-slate-900">{submittedInquiry.customerName}</span>.
                      Your inquiry for <span className="font-semibold text-slate-900">{submittedInquiry.selectedPackage}</span> to{' '}
                      <span className="font-semibold text-slate-900">{submittedInquiry.destination}</span> ({submittedInquiry.persons}{' '}
                      {submittedInquiry.persons === 1 ? 'person' : 'persons'} on {submittedInquiry.travelDate}) has been saved to our inquiry desk.
                      Please note this is an inquiry submission—final booking confirmation is provided by our team after verifying date availability.
                    </p>
                  </div>

                  <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs text-slate-700">
                    <div className="font-semibold text-slate-900 text-sm">
                      Recorded Inquiry Summary
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <span className="text-slate-500">Customer Name:</span>{' '}
                        <span className="font-medium text-slate-900">{submittedInquiry.customerName}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Mobile:</span>{' '}
                        <span className="font-medium text-slate-900 font-mono-tabular">{submittedInquiry.mobile}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Package:</span>{' '}
                        <span className="font-medium text-slate-900">{submittedInquiry.selectedPackage}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Destination:</span>{' '}
                        <span className="font-medium text-slate-900">{submittedInquiry.destination}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Travellers:</span>{' '}
                        <span className="font-medium text-slate-900 font-mono-tabular">{submittedInquiry.persons}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Travel Date:</span>{' '}
                        <span className="font-medium text-slate-900 font-mono-tabular">{submittedInquiry.travelDate}</span>
                      </div>
                    </div>

                    {submittedInquiry.travelers && submittedInquiry.travelers.length > 0 && (
                      <div className="pt-3 border-t border-slate-200 space-y-1.5">
                        <div className="font-semibold text-slate-900">
                          Traveler Roster ({submittedInquiry.travelers.length})
                        </div>
                        <div className="divide-y divide-slate-200/80">
                          {submittedInquiry.travelers.map((t, idx) => (
                            <div
                              key={idx}
                              className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-medium text-slate-900">
                                {idx + 1}. {t.name}{' '}
                                <span className="text-slate-500 font-normal">
                                  (Age: {t.age})
                                </span>
                              </span>
                              <span className="font-mono-tabular text-slate-600">{t.mobile}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <a
                      href={buildWhatsAppUrl(
                        whatsappNumber,
                        buildBookingInquiryWhatsAppMessage(submittedInquiry)
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Send Inquiry via WhatsApp Now</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setSubmittedInquiry(null);
                        setRequirements('');
                      }}
                      className="px-4 py-3 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Submit Another Inquiry
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                  <div className="border-b border-slate-200 pb-4">
                    <h3 className="text-xl font-bold text-slate-900">
                      Submit a Booking Inquiry
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      All fields marked with * are required. When travelling with more than 1 person,
                      enter each traveler&apos;s name, age, and mobile number below.
                    </p>
                  </div>

                  {validationError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                    >
                      {validationError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="booking-name"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        {persons > 1 ? 'Lead Traveler Name (Person 1) *' : 'Customer Name *'}
                      </label>
                      <input
                        id="booking-name"
                        type="text"
                        required
                        maxLength={100}
                        placeholder="Enter full name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-300 focus:border-sky-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="booking-mobile"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        {persons > 1 ? 'Lead Mobile Number (Person 1) *' : 'Mobile Number *'}
                      </label>
                      <input
                        id="booking-mobile"
                        type="tel"
                        required
                        maxLength={25}
                        placeholder="+91 90353 07947"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-300 focus:border-sky-600 focus:outline-none font-mono-tabular"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="booking-email"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Email Address *
                      </label>
                      <input
                        id="booking-email"
                        type="email"
                        required
                        maxLength={150}
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-300 focus:border-sky-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="booking-destination"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Travel Destination *
                      </label>
                      <select
                        id="booking-destination"
                        value={destination}
                        onChange={(e) => setDestination(e.target.value)}
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-300 bg-white focus:border-sky-600 focus:outline-none"
                      >
                        {destinations.map((dest) => (
                          <option key={dest.id} value={dest.name}>
                            {dest.name} ({dest.region})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="sm:col-span-2 lg:col-span-1">
                      <label
                        htmlFor="booking-package"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Selected Package *
                      </label>
                      <select
                        id="booking-package"
                        value={selectedPackage}
                        onChange={(e) => setSelectedPackage(e.target.value)}
                        className="w-full px-3.5 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-300 bg-white focus:border-sky-600 focus:outline-none"
                      >
                        {packagesToDisplay.map((pkg) => (
                          <option key={pkg.id} value={pkg.title}>
                            {pkg.title} — ₹{pkg.price.toLocaleString('en-IN')} / person
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {isNonKarnatakaDest
                          ? 'Non-Karnataka tours are available ONLY for Kerala & Tamil Nadu as a 3-Days package (₹8,499).'
                          : 'Karnataka tours are available in 1-Day (₹2,099), 2-Days (₹3,299), and 3-Days (₹4,499).'}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="booking-persons"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Number of Persons *
                      </label>
                      <div className="relative">
                        <Users className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
                        <input
                          id="booking-persons"
                          type="number"
                          min={1}
                          max={200}
                          required
                          value={persons}
                          onChange={(e) =>
                            setPersons(Math.min(200, Math.max(1, parseInt(e.target.value, 10) || 1)))
                          }
                          className="w-full pl-9 pr-3.5 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-300 focus:border-sky-600 focus:outline-none font-mono-tabular"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="booking-date"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Travel Date *
                      </label>
                      <div className="relative">
                        <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
                        <input
                          id="booking-date"
                          type="date"
                          required
                          value={travelDate}
                          onChange={(e) => setTravelDate(e.target.value)}
                          className="w-full pl-9 pr-3.5 py-2.5 min-h-[44px] text-sm rounded-lg border border-slate-300 focus:border-sky-600 focus:outline-none font-mono-tabular"
                        />
                      </div>
                    </div>
                  </div>

                  {/* MULTI-TRAVELER DETAILS SECTION (Smooth entrance & exit when persons > 1) */}
                  <AnimatePresence initial={false}>
                    {persons > 1 && (
                      <motion.div
                        key="multi-traveler-panel"
                        initial={prefersReducedMotion ? false : { opacity: 0, height: 0, y: -6 }}
                        animate={{ opacity: 1, height: 'auto', y: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0, y: -6 }}
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.24,
                          ease: SMOOTH_EASE,
                        }}
                        className="overflow-hidden"
                      >
                        <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                            <div className="flex items-center gap-2">
                              <UserPlus className="w-4 h-4 text-sky-700 shrink-0" />
                              <div>
                                <h4 className="text-sm font-bold text-slate-900">
                                  Traveler Details ({Math.min(persons, MAX_INLINE_TRAVELERS)} of{' '}
                                  {persons} Persons)
                                </h4>
                                <p className="text-[11px] text-slate-500">
                                  Enter Name, Age, and Mobile Number for each traveler in your group.
                                </p>
                              </div>
                            </div>

                            {persons < MAX_INLINE_TRAVELERS && (
                              <button
                                type="button"
                                onClick={addCoTraveler}
                                className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-lg border border-slate-300 bg-white hover:bg-sky-50 hover:border-sky-300 text-xs font-semibold text-slate-800 hover:text-sky-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Traveler</span>
                              </button>
                            )}
                          </div>

                          {/* Traveler 1 (Lead Traveler synced with primary contact + Age input) */}
                          <div className="space-y-2 pb-3 border-b border-slate-200/80">
                            <div className="text-xs font-semibold text-sky-800">
                              Traveler 1 (Lead Contact)
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                              <div className="sm:col-span-5">
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Full Name
                                </label>
                                <input
                                  type="text"
                                  value={customerName}
                                  onChange={(e) => setCustomerName(e.target.value)}
                                  placeholder="Synced with Lead Name"
                                  maxLength={100}
                                  className="w-full px-3 py-2 min-h-[40px] text-xs sm:text-sm rounded-lg border border-slate-300 bg-white focus:border-sky-600 focus:outline-none"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <label
                                  htmlFor="traveler-1-age"
                                  className="block text-[11px] font-medium text-slate-600 mb-1"
                                >
                                  Age *
                                </label>
                                <input
                                  id="traveler-1-age"
                                  type="number"
                                  min={1}
                                  max={120}
                                  required
                                  placeholder="e.g. 32"
                                  value={leadAge}
                                  onChange={(e) => setLeadAge(e.target.value)}
                                  className="w-full px-3 py-2 min-h-[40px] text-xs sm:text-sm rounded-lg border border-slate-300 bg-white focus:border-sky-600 focus:outline-none font-mono-tabular"
                                />
                              </div>
                              <div className="sm:col-span-4">
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Mobile Number
                                </label>
                                <input
                                  type="tel"
                                  value={mobile}
                                  onChange={(e) => setMobile(e.target.value)}
                                  placeholder="Synced with Lead Mobile"
                                  maxLength={25}
                                  className="w-full px-3 py-2 min-h-[40px] text-xs sm:text-sm rounded-lg border border-slate-300 bg-white focus:border-sky-600 focus:outline-none font-mono-tabular"
                                />
                              </div>
                            </div>
                          </div>

                          {/* Co-Travelers (Traveler 2 .. N) with smooth entrance & remove transitions */}
                          <div className="max-h-[400px] overflow-y-auto pr-1">
                            <AnimatePresence initial={false}>
                              {coTravelers.map((traveler, index) => {
                                const travelerNum = index + 2;
                                return (
                                  <motion.div
                                    key={traveler.id}
                                    layout="position"
                                    initial={
                                      prefersReducedMotion
                                        ? false
                                        : { opacity: 0, height: 0, y: -10, scale: 0.985 }
                                    }
                                    animate={{ opacity: 1, height: 'auto', y: 0, scale: 1 }}
                                    exit={
                                      prefersReducedMotion
                                        ? { opacity: 0 }
                                        : { opacity: 0, height: 0, x: -16, scale: 0.97 }
                                    }
                                    transition={{
                                      duration: prefersReducedMotion ? 0 : 0.22,
                                      ease: SMOOTH_EASE,
                                    }}
                                    className="overflow-hidden"
                                  >
                                    <div className="space-y-2 py-3 border-b border-slate-200/70">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold text-slate-800">
                                          Traveler {travelerNum}
                                        </span>
                                        <div className="flex items-center gap-3">
                                          {mobile.trim().length >= 7 && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                updateCoTraveler(
                                                  traveler.id,
                                                  'mobile',
                                                  mobile.trim()
                                                )
                                              }
                                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
                                            >
                                              <Copy className="w-3 h-3" />
                                              <span>Same as Lead Mobile</span>
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => removeCoTraveler(traveler.id)}
                                            aria-label={`Remove Traveler ${travelerNum}`}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                            <span>Remove</span>
                                          </button>
                                        </div>
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                        <div className="sm:col-span-5">
                                          <label
                                            htmlFor={`traveler-${travelerNum}-name`}
                                            className="block text-[11px] font-medium text-slate-600 mb-1"
                                          >
                                            Full Name *
                                          </label>
                                          <input
                                            id={`traveler-${travelerNum}-name`}
                                            type="text"
                                            required
                                            maxLength={100}
                                            placeholder={`Traveler ${travelerNum} name`}
                                            value={traveler.name}
                                            onChange={(e) =>
                                              updateCoTraveler(
                                                traveler.id,
                                                'name',
                                                e.target.value
                                              )
                                            }
                                            className="w-full px-3 py-2 min-h-[40px] text-xs sm:text-sm rounded-lg border border-slate-300 bg-white focus:border-sky-600 focus:outline-none"
                                          />
                                        </div>
                                        <div className="sm:col-span-3">
                                          <label
                                            htmlFor={`traveler-${travelerNum}-age`}
                                            className="block text-[11px] font-medium text-slate-600 mb-1"
                                          >
                                            Age *
                                          </label>
                                          <input
                                            id={`traveler-${travelerNum}-age`}
                                            type="number"
                                            min={1}
                                            max={120}
                                            required
                                            placeholder="Age"
                                            value={traveler.age}
                                            onChange={(e) =>
                                              updateCoTraveler(traveler.id, 'age', e.target.value)
                                            }
                                            className="w-full px-3 py-2 min-h-[40px] text-xs sm:text-sm rounded-lg border border-slate-300 bg-white focus:border-sky-600 focus:outline-none font-mono-tabular"
                                          />
                                        </div>
                                        <div className="sm:col-span-4">
                                          <label
                                            htmlFor={`traveler-${travelerNum}-mobile`}
                                            className="block text-[11px] font-medium text-slate-600 mb-1"
                                          >
                                            Mobile Number *
                                          </label>
                                          <input
                                            id={`traveler-${travelerNum}-mobile`}
                                            type="tel"
                                            required
                                            maxLength={25}
                                            placeholder="+91 98765 43210"
                                            value={traveler.mobile}
                                            onChange={(e) =>
                                              updateCoTraveler(
                                                traveler.id,
                                                'mobile',
                                                e.target.value
                                              )
                                            }
                                            className="w-full px-3 py-2 min-h-[40px] text-xs sm:text-sm rounded-lg border border-slate-300 bg-white focus:border-sky-600 focus:outline-none font-mono-tabular"
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  </motion.div>
                                );
                              })}
                            </AnimatePresence>
                          </div>

                          {persons > MAX_INLINE_TRAVELERS && (
                            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                              Showing individual traveler inputs for the first {MAX_INLINE_TRAVELERS}{' '}
                              persons. For larger group bookings ({persons} persons), you can list
                              extra members in Additional Requirements or share the full list via
                              WhatsApp.
                            </p>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div>
                    <label
                      htmlFor="booking-requirements"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Additional Requirements (Optional)
                    </label>
                    <textarea
                      id="booking-requirements"
                      rows={3}
                      maxLength={1000}
                      placeholder="Dietary preferences, pickup point in Kotturu or nearby towns, elderly accessibility, or custom stops..."
                      value={requirements}
                      onChange={(e) => setRequirements(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-sky-600 focus:outline-none"
                    />
                  </div>

                  <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
                    <a
                      href={buildWhatsAppUrl(
                        whatsappNumber,
                        buildBookingInquiryWhatsAppMessage({
                          customerName: customerName || 'Traveller',
                          mobile: mobile || 'Not entered yet',
                          email: email || 'Not entered yet',
                          selectedPackage,
                          destination,
                          persons,
                          travelDate: travelDate || 'Flexible date',
                          requirements,
                          travelers: draftTravelersPreview,
                        })
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center sm:justify-start gap-2 min-h-[44px] text-xs font-semibold text-emerald-700 hover:text-emerald-800 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Or message directly on WhatsApp</span>
                    </a>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-50 text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>{isSubmitting ? 'Submitting Inquiry...' : 'Submit Booking Inquiry'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
