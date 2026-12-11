import React, { useEffect, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Calendar, CheckCircle2, MessageCircle, Send, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildBookingInquiryWhatsAppMessage,
  buildWhatsAppUrl,
} from '../lib/whatsapp';
import {
  isNonKarnatakaDestination,
  isNonKarnatakaPackage,
} from '../data/defaultData';
import { Destination, TravelPackage } from '../types';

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

    const payload = {
      customerName: customerName.trim().slice(0, 100),
      mobile: mobile.trim().slice(0, 25),
      email: email.trim().slice(0, 150),
      selectedPackage: selectedPackage.trim().slice(0, 120),
      destination: destination.trim().slice(0, 120),
      persons: Number(persons),
      travelDate: travelDate.trim().slice(0, 20),
      requirements: requirements.trim().slice(0, 1000),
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

                  <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
                    <div className="font-semibold text-slate-900 text-sm mb-2">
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
                      All fields marked with * are required. After submitting, you can also send your
                      pre-filled booking message directly on WhatsApp.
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
                        Customer Name *
                      </label>
                      <input
                        id="booking-name"
                        type="text"
                        required
                        maxLength={100}
                        placeholder="Enter your full name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-sky-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="booking-mobile"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Mobile Number *
                      </label>
                      <input
                        id="booking-mobile"
                        type="tel"
                        required
                        maxLength={25}
                        placeholder="+91 90353 07947"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-sky-600 focus:outline-none"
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
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-sky-600 focus:outline-none"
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
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-sky-600 focus:outline-none"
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
                          onChange={(e) => setPersons(Math.max(1, parseInt(e.target.value, 10) || 1))}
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
