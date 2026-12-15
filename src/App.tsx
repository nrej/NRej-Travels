/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowRight,
  Calendar,
  Check,
  Compass,
  ExternalLink,
  Instagram,
  Lock,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Star,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  AUTHORIZED_ADMIN_EMAILS,
  db,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  AGENCY_GOOGLE_MAPS_URL,
  DEFAULT_DESTINATIONS,
  DEFAULT_GALLERY,
  DEFAULT_PACKAGES,
  DEFAULT_SETTINGS,
  DEFAULT_TESTIMONIALS,
  GENERATED_IMAGES,
  isNonKarnatakaDestination,
  isNonKarnatakaPackage,
  NAMMURA_PRAVASA_PACKAGE_ID,
  NAMMURA_PRAVASA_POSTER_URL,
  OFFICIAL_LOGO_URL,
} from './data/defaultData';
import {
  AgencySettings,
  Destination,
  GalleryCategory,
  GalleryPhoto,
  Testimonial,
  TravelPackage,
} from './types';
import {
  buildPackageWhatsAppMessage,
  buildWhatsAppUrl,
} from './lib/whatsapp';
import { ResilientImage } from './components/ResilientImage';
import { PackageDetailModal } from './components/PackageDetailModal';
import { BookingSection } from './components/BookingSection';
import { AdminDashboard } from './components/AdminDashboard';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [showAdminPortal, setShowAdminPortal] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#admin'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Public Catalog State (Firestore merged with Default Catalog)
  const [packages, setPackages] = useState<TravelPackage[]>(DEFAULT_PACKAGES);
  const [destinations, setDestinations] = useState<Destination[]>(DEFAULT_DESTINATIONS);
  const [gallery, setGallery] = useState<GalleryPhoto[]>(DEFAULT_GALLERY);
  const [testimonials, setTestimonials] = useState<Testimonial[]>(DEFAULT_TESTIMONIALS);
  const [settings, setSettings] = useState<AgencySettings>(DEFAULT_SETTINGS);

  // Interactive UI State
  const [selectedModalPackage, setSelectedModalPackage] = useState<TravelPackage | null>(null);
  const [selectedLightboxPhoto, setSelectedLightboxPhoto] = useState<GalleryPhoto | null>(null);
  const [activeDestRegion, setActiveDestRegion] = useState<string>('All');
  const [activeGalleryCategory, setActiveGalleryCategory] = useState<string>('All');

  // Hero Search & Pre-filled Booking State
  const [searchDestination, setSearchDestination] = useState<string>('Mysuru');
  const [searchPackageTitle, setSearchPackageTitle] = useState<string>(
    'ONE DAY TRIP (Karnataka)'
  );
  const [searchDate, setSearchDate] = useState<string>('');
  const [searchPersons, setSearchPersons] = useState<number>(2);

  const [bookingPackageTitle, setBookingPackageTitle] = useState<string>(
    'ONE DAY TRIP (Karnataka)'
  );
  const [bookingDestinationName, setBookingDestinationName] = useState<string>('Mysuru');
  const [bookingDate, setBookingDate] = useState<string>('');
  const [bookingPersons, setBookingPersons] = useState<number>(2);

  const evaluateAdminStatus = useCallback(async (currentUser: User | null) => {
    setUser(currentUser);
    if (!currentUser || !currentUser.emailVerified) {
      setIsAdmin(false);
      return;
    }
    if (
      currentUser.email &&
      AUTHORIZED_ADMIN_EMAILS.includes(currentUser.email.toLowerCase())
    ) {
      setIsAdmin(true);
      return;
    }
    try {
      const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
      setIsAdmin(adminSnap.exists());
    } catch {
      setIsAdmin(false);
    } finally {
      setAuthReady(true);
    }
  }, []);

  // Subscribe to Firebase Auth state & check Admin permission
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      await evaluateAdminStatus(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, [evaluateAdminStatus]);

  const handleRefreshAuth = useCallback(
    async (signedInUser?: User | null) => {
      const targetUser = signedInUser ?? auth.currentUser;
      if (!targetUser) return;
      await evaluateAdminStatus(targetUser);
    },
    [evaluateAdminStatus]
  );

  // Load public catalog from Firestore (bounded one-time reads for quota efficiency)
  const loadPublicCatalog = useCallback(async () => {
    try {
      const pkgSnap = await getDocs(
        query(collection(db, 'packages'), where('price', '>=', 0), limit(20))
      );
      if (!pkgSnap.empty) {
        const loadedPkgs: TravelPackage[] = pkgSnap.docs.map((d) => {
          const raw = d.data() as Omit<TravelPackage, 'id'>;
          const inc = Array.isArray(raw.includes)
            ? raw.includes.map((item) =>
                item.replace(/3-\s*time\s+food/gi, 'Food').replace(/3\s*time\s+food/gi, 'Food')
              )
            : [];
          const hasTravel = inc.some((item) =>
            item.toLowerCase().includes('travel') || item.toLowerCase().includes('transport')
          );
          if (!hasTravel) {
            inc.splice(2, 0, 'Travel / Transportation');
          }
          return {
            id: d.id,
            ...raw,
            description:
              typeof raw.description === 'string'
                ? raw.description.replace(/3-\s*time\s+food/gi, 'Food')
                : raw.description,
            includes: inc,
          };
        });
        const hasNonKarnatakaPkg = loadedPkgs.some((p) => isNonKarnatakaPackage(p));
        const defaultNonKarnataka = DEFAULT_PACKAGES.find(
          (p) => p.id === 'pkg-three-days-non-karnataka'
        );
        if (!hasNonKarnatakaPkg && defaultNonKarnataka) {
          loadedPkgs.push(defaultNonKarnataka);
        }
        const hasNammuraPkg = loadedPkgs.some(
          (p) =>
            p.id === NAMMURA_PRAVASA_PACKAGE_ID ||
            p.title.toLowerCase().includes('nammura pravasa')
        );
        const defaultNammura = DEFAULT_PACKAGES.find(
          (p) => p.id === NAMMURA_PRAVASA_PACKAGE_ID
        );
        if (!hasNammuraPkg && defaultNammura) {
          loadedPkgs.push(defaultNammura);
        }
        loadedPkgs.sort((a, b) => a.order - b.order);
        setPackages(loadedPkgs);
      } else {
        setPackages(DEFAULT_PACKAGES);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'packages');
    }

    try {
      const destSnap = await getDocs(
        query(collection(db, 'destinations'), where('order', '>=', 0), limit(30))
      );
      if (!destSnap.empty) {
        const loadedDests = destSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Destination, 'id'>),
        }));
        const hasDharmasthala = loadedDests.some(
          (d) =>
            d.id === 'dest-dharmasthala-sringeri' ||
            d.name.toLowerCase().includes('dharmasthala')
        );
        const defaultDharmasthala = DEFAULT_DESTINATIONS.find(
          (d) => d.id === 'dest-dharmasthala-sringeri'
        );
        if (!hasDharmasthala && defaultDharmasthala) {
          loadedDests.push(defaultDharmasthala);
        }
        loadedDests.sort((a, b) => a.order - b.order);
        setDestinations(loadedDests);
      } else {
        setDestinations(DEFAULT_DESTINATIONS);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'destinations');
    }

    try {
      const galSnap = await getDocs(
        query(collection(db, 'gallery'), where('order', '>=', 0), limit(30))
      );
      if (!galSnap.empty) {
        const loadedGallery = galSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GalleryPhoto, 'id'>),
        }));
        loadedGallery.sort((a, b) => a.order - b.order);
        setGallery(loadedGallery);
      } else {
        setGallery(DEFAULT_GALLERY);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'gallery');
    }

    try {
      const revSnap = await getDocs(
        query(collection(db, 'testimonials'), where('rating', '>=', 1), limit(20))
      );
      if (!revSnap.empty) {
        const defaultById = new Map(DEFAULT_TESTIMONIALS.map((item) => [item.id, item]));
        const loadedReviews = revSnap.docs.map((d) => {
          const item: Testimonial = {
            id: d.id,
            ...(d.data() as Omit<Testimonial, 'id'>),
          };
          const isLegacyPlaceholder =
            item.customerName.startsWith('Sample Traveller Preview') ||
            item.comment.startsWith('[Sample Content');
          if (isLegacyPlaceholder && defaultById.has(item.id)) {
            return defaultById.get(item.id)!;
          }
          return item;
        });
        loadedReviews.sort((a, b) => b.rating - a.rating);
        setTestimonials(loadedReviews);
      } else {
        setTestimonials(DEFAULT_TESTIMONIALS);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'testimonials');
    }

    try {
      const setSnap = await getDoc(doc(db, 'settings', 'main'));
      if (setSnap.exists()) {
        const loadedSettings = setSnap.data() as AgencySettings;
        const upgradedMapQuery =
          !loadedSettings.mapQuery ||
          loadedSettings.mapQuery.trim().toLowerCase() === 'kotturu, karnataka, india'
            ? DEFAULT_SETTINGS.mapQuery
            : loadedSettings.mapQuery;
        setSettings({
          ...loadedSettings,
          mapQuery: upgradedMapQuery,
        });
      } else {
        setSettings(DEFAULT_SETTINGS);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'settings/main');
    }
  }, []);

  useEffect(() => {
    loadPublicCatalog();
  }, [loadPublicCatalog]);

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSelectPackageForBooking = (pkg: TravelPackage, customDest?: string) => {
    setBookingPackageTitle(pkg.title);
    if (customDest) {
      setBookingDestinationName(customDest);
    } else if (
      pkg.id === NAMMURA_PRAVASA_PACKAGE_ID ||
      pkg.title.toLowerCase().includes('nammura pravasa')
    ) {
      const pilgrimageDest = destinations.find(
        (d) =>
          d.id === 'dest-dharmasthala-sringeri' ||
          d.name.toLowerCase().includes('dharmasthala')
      );
      setBookingDestinationName(pilgrimageDest?.name || 'Dharmasthala & Sringeri');
    } else if (isNonKarnatakaPackage(pkg)) {
      if (!isNonKarnatakaDestination(bookingDestinationName, destinations)) {
        const firstNonKa = destinations.find(
          (d) => d.region.trim().toLowerCase() !== 'karnataka'
        );
        setBookingDestinationName(firstNonKa?.name || 'Ooty');
      }
    } else {
      if (isNonKarnatakaDestination(bookingDestinationName, destinations)) {
        const firstKa = destinations.find(
          (d) => d.region.trim().toLowerCase() === 'karnataka'
        );
        setBookingDestinationName(firstKa?.name || 'Mysuru');
      }
    }
    scrollToSection('booking');
  };

  const isHeroDestNonKarnataka = isNonKarnatakaDestination(searchDestination, destinations);
  const heroEligiblePackages = packages.filter((p) =>
    isHeroDestNonKarnataka ? isNonKarnatakaPackage(p) : !isNonKarnatakaPackage(p)
  );
  const heroPackagesList = heroEligiblePackages.length > 0 ? heroEligiblePackages : packages;

  useEffect(() => {
    const valid = heroPackagesList.some((p) => p.title === searchPackageTitle);
    if (!valid && heroPackagesList.length > 0) {
      setSearchPackageTitle(heroPackagesList[0].title);
    }
  }, [searchDestination, heroPackagesList, searchPackageTitle]);

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBookingDestinationName(searchDestination);
    setBookingPackageTitle(searchPackageTitle);
    if (searchDate) setBookingDate(searchDate);
    if (searchPersons >= 1) setBookingPersons(searchPersons);
    scrollToSection('booking');
  };

  if (showAdminPortal) {
    return (
      <AdminDashboard
        user={user}
        isAdmin={isAdmin}
        authReady={authReady}
        packages={packages}
        destinations={destinations}
        gallery={gallery}
        testimonials={testimonials}
        settings={settings}
        onCloseAdmin={() => {
          setShowAdminPortal(false);
          if (typeof window !== 'undefined' && window.location.hash === '#admin') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }}
        onRefreshPublicData={loadPublicCatalog}
        onRefreshAuth={handleRefreshAuth}
      />
    );
  }

  const filteredDestinations =
    activeDestRegion === 'All'
      ? destinations
      : destinations.filter((d) => d.region.toLowerCase() === activeDestRegion.toLowerCase());

  const filteredGallery =
    activeGalleryCategory === 'All'
      ? gallery
      : gallery.filter((g) => g.category === activeGalleryCategory);

  const generalWhatsAppUrl = buildWhatsAppUrl(
    settings.whatsapp,
    `Hello ${settings.agencyName} (${settings.location}), I would like to inquire about your travel packages and upcoming tour dates.`
  );

  const callPhoneHref = `tel:${(settings.phone || '+91 90353 07947').replace(/[^0-9+]/g, '')}`;

  const whyChooseItems = [
    {
      number: '01.',
      title: 'Affordable Travel Packages',
      description:
        'Karnataka tours available in 1-Day (₹2,099), 2-Days (₹3,299), and 3-Days (₹4,499) packages, and Non-Karnataka tours (Kerala & Tamil Nadu only) as a 3-Days package at ₹8,499 per person.',
    },
    {
      number: '02.',
      title: 'Comfortable Transportation',
      description:
        'Well-maintained, air-conditioned tour coaches, mini-buses, and SUVs operated by experienced South India highway and ghat-road drivers.',
    },
    {
      number: '03.',
      title: 'Delicious Food',
      description:
        'Hygienic, freshly prepared food included in every package so your group travels worry-free.',
    },
    {
      number: '04.',
      title: 'Safe and Comfortable Accommodation',
      description:
        'Verified family-friendly hotels and clean rest stays near major heritage and hill-station hubs across Karnataka, Tamil Nadu, and Kerala.',
    },
    {
      number: '05.',
      title: 'Experienced Tour Management',
      description:
        'Dedicated Kotturu-based tour coordinators managing monument entry tickets, daily schedules, and group safety from departure to return.',
    },
    {
      number: '06.',
      title: 'Memorable Travel Experiences',
      description:
        'Thoughtfully paced itineraries covering palaces, misty tea estates, sacred temple corridors, and golden beaches for families, students, and groups.',
    },
  ];

  const galleryCategories: ('All' | GalleryCategory)[] = [
    'All',
    'Tour memories',
    'Group travel',
    'Tourist destinations',
    'Transportation',
    'Customer experiences',
  ];

  return (
    <div id="home" className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* =====================================================================
          TOP BAR CONTRACT (Strict 3-Zone Header: Brand | 5 Nav Links | 1 CTA)
         ===================================================================== */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-6 lg:gap-8 px-3 sm:px-6 lg:px-8 py-3 sm:py-4">
          {/* Zone 1: Brand lockup with official logo and single-line wordmark */}
          <a
            href="#home"
            className="inline-flex items-center gap-2.5 sm:gap-3 text-base sm:text-xl font-bold tracking-tight text-slate-950 font-display whitespace-nowrap shrink-0 min-w-0"
          >
            <img
              src={OFFICIAL_LOGO_URL}
              alt="NRej Travelling Agency Official Logo"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg object-contain bg-white border border-slate-200/80 p-0.5 shrink-0"
            />
            <span className="truncate max-w-[165px] sm:max-w-none">{settings.agencyName}</span>
          </a>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#packages"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Packages
            </a>
            <a
              href="#destinations"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Destinations
            </a>
            <a
              href="#gallery"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Gallery
            </a>
            <a
              href="#about"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
            <a
              href="#contact"
              className="hover:text-slate-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          {/* Zone 3: 1 primary action (plus mobile menu trigger on small screens) */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <a
              href="#booking"
              className="px-3.5 sm:px-4 py-2 min-h-[40px] sm:min-h-[42px] inline-flex items-center justify-center text-xs sm:text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Book Your Trip
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="md:hidden w-11 h-11 inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1.5 shadow-lg">
            {[
              { label: 'Packages', id: 'packages' },
              { label: 'Destinations', id: 'destinations' },
              { label: 'Gallery', id: 'gallery' },
              { label: 'Customer Reviews', id: 'reviews' },
              { label: 'About Us', id: 'about' },
              { label: 'Contact Us', id: 'contact' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="flex items-center w-full text-left px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setShowAdminPortal(true);
              }}
              className="flex items-center w-full text-left px-3.5 py-2.5 min-h-[44px] text-xs font-semibold text-sky-700 hover:bg-sky-50 rounded-lg"
            >
              Admin Dashboard
            </button>
          </div>
        )}
      </header>

      {/* =====================================================================
          2. HOMEPAGE / FULL-SCREEN HERO SECTION + TRAVEL BOOKING SEARCH
         ===================================================================== */}
      <section className="relative min-h-[88vh] flex items-center bg-slate-950 text-white overflow-hidden">
        <div className="absolute inset-0">
          <ResilientImage
            src={GENERATED_IMAGES.heroSouthIndia}
            alt="Explore South India with NRej Travelling Agency"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/65 to-slate-950/50" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24 w-full">
          <div className="max-w-3xl space-y-5 sm:space-y-6">
            <p className="text-xs sm:text-sm font-medium text-amber-300 tracking-wide">
              {settings.agencyName} · Kotturu, Karnataka, India · “{settings.tagline}”
            </p>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
              EXPLORE THE WORLD WITH NREJ
            </h1>

            <p className="text-sm sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
              Discover beautiful destinations, create unforgettable memories and travel with
              complete peace of mind.
            </p>

            {/* Hero CTA Buttons */}
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => scrollToSection('packages')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] rounded-lg bg-amber-400 text-slate-950 hover:bg-amber-300 text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Explore Packages</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('booking')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] rounded-lg bg-sky-600 text-white hover:bg-sky-500 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
                <span>Book Your Trip</span>
              </button>

              <a
                href={callPhoneHref}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Phone className="w-4 h-4" />
                <span>Call Now</span>
              </a>

              <a
                href={generalWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4 text-amber-300" />
                <span>Contact Us</span>
              </a>
            </div>
          </div>

          {/* Interactive Travel Booking Search Section */}
          <div className="mt-10 sm:mt-12 lg:mt-16 bg-white text-slate-900 rounded-2xl p-4 sm:p-6 shadow-2xl border border-slate-200">
            <form
              onSubmit={handleHeroSearchSubmit}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4 items-end"
            >
              <div>
                <label
                  htmlFor="hero-search-dest"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Destination
                </label>
                <select
                  id="hero-search-dest"
                  value={searchDestination}
                  onChange={(e) => setSearchDestination(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-sm font-medium rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-sky-600 focus:outline-none"
                >
                  {destinations.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}, {d.region}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="hero-search-pkg"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  {isHeroDestNonKarnataka
                    ? 'Kerala & Tamil Nadu Package (3 Days Only)'
                    : 'Karnataka Travel Package'}
                </label>
                <select
                  id="hero-search-pkg"
                  value={searchPackageTitle}
                  onChange={(e) => setSearchPackageTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-sm font-medium rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-sky-600 focus:outline-none"
                >
                  {heroPackagesList.map((p) => (
                    <option key={p.id} value={p.title}>
                      {p.title} (₹{p.price.toLocaleString('en-IN')})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="hero-search-date"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Preferred Travel Date
                </label>
                <input
                  id="hero-search-date"
                  type="date"
                  value={searchDate}
                  onChange={(e) => setSearchDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-sm font-medium rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-sky-600 focus:outline-none font-mono-tabular"
                />
              </div>

              <div>
                <label
                  htmlFor="hero-search-persons"
                  className="block text-xs font-semibold text-slate-600 mb-1.5"
                >
                  Travellers
                </label>
                <input
                  id="hero-search-persons"
                  type="number"
                  min={1}
                  max={200}
                  value={searchPersons}
                  onChange={(e) =>
                    setSearchPersons(Math.max(1, parseInt(e.target.value, 10) || 1))
                  }
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-sm font-medium rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-sky-600 focus:outline-none font-mono-tabular"
                />
              </div>

              <button
                type="submit"
                className="w-full sm:col-span-2 lg:col-span-1 py-2.5 px-5 min-h-[44px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4 text-amber-400" />
                <span>Plan & Book Trip</span>
              </button>
            </form>
            <p className="text-xs text-slate-500 mt-3 pt-3 border-t border-slate-100 leading-relaxed">
              <span className="font-semibold text-slate-800">Tour Eligibility Policy:</span>{' '}
              Karnataka destinations are available in 1-Day (₹2,099), 2-Days (₹3,299), and 3-Days
              (₹4,499) packages. Non-Karnataka tours are available ONLY for Kerala & Tamil Nadu
              destinations (Ooty, Kanyakumari, Rameshwaram, Madurai, Munnar) as a 3-Days package at
              ₹8,499 per person.
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================================
          3. TRAVEL PACKAGES SECTION (Special Package + Standard Packages)
         ===================================================================== */}
      <section id="packages" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-semibold text-sky-700 tracking-wide">
                Special Pilgrimage Offer · Karnataka (1, 2 &amp; 3 Days) · Kerala &amp; Tamil Nadu (3 Days)
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold text-slate-950 mt-1 [text-wrap:balance]">
                Curated Travel Packages
              </h2>
            </div>
            <p className="text-sm text-slate-600 max-w-lg">
              Karnataka tour packages are available for 1 Day (₹2,099), 2 Days (₹3,299), and 3 Days
              (₹4,499), alongside our special Nammura Pravasa pilgrimage package (₹2,599).
              Non-Karnataka tours are available ONLY for Kerala &amp; Tamil Nadu as a 3-Days package
              at ₹8,499 per person.
            </p>
          </div>

          {/* SPECIAL NEW PACKAGE SPOTLIGHT: NAMMURA PRAVASA */}
          {(() => {
            const specialPkg = packages.find(
              (p) =>
                p.id === NAMMURA_PRAVASA_PACKAGE_ID ||
                p.title.toLowerCase().includes('nammura pravasa')
            );
            if (!specialPkg) return null;
            const specialWhatsAppUrl = buildWhatsAppUrl(
              settings.whatsapp,
              buildPackageWhatsAppMessage(specialPkg)
            );
            return (
              <div className="mb-12 rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-sky-50/50 overflow-hidden shadow-sm">
                <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                  {/* Official Brochure Poster */}
                  <div className="lg:col-span-5 bg-slate-100/80 p-4 sm:p-6 flex items-center justify-center border-b lg:border-b-0 lg:border-r border-amber-200/70">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedLightboxPhoto({
                          id: 'poster-nammura-pravasa',
                          title: 'ನಮ್ಮೂರ ಪ್ರವಾಸ — Nammura Pravasa Special Package (₹2,599)',
                          category: 'Tourist destinations',
                          location: 'Dharmasthala · Kukke Subrahmanya · Southadka · Sringeri',
                          imageUrl: specialPkg.imageUrl || NAMMURA_PRAVASA_POSTER_URL,
                          order: 0,
                        })
                      }
                      className="group relative w-full max-w-sm rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500"
                      title="Click to enlarge official poster"
                    >
                      <ResilientImage
                        src={specialPkg.imageUrl || NAMMURA_PRAVASA_POSTER_URL}
                        alt="ನಮ್ಮೂರ ಪ್ರವಾಸ — Nammura Pravasa Special Package Poster"
                        fallbackTitle={specialPkg.title}
                        fallbackSubtitle={specialPkg.duration}
                        className="w-full h-auto object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-slate-950/80 text-white text-[11px] font-semibold">
                        Tap to Zoom Poster
                      </span>
                    </button>
                  </div>

                  {/* Structured Package Details */}
                  <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-red-600 text-white text-xs font-bold tracking-wide uppercase">
                          Special New Package · Limited Seats
                        </span>
                        <span className="text-xs font-semibold text-slate-600">
                          {specialPkg.duration} · ಎರಡು ದಿನ / ಒಂದು ರಾತ್ರಿ
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
                        <div>
                          <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
                            ನಮ್ಮೂರ ಪ್ರವಾಸ{' '}
                            <span className="text-sky-700 font-bold block sm:inline text-xl sm:text-2xl">
                              (Nammura Pravasa)
                            </span>
                          </h3>
                          <p className="text-sm font-semibold text-red-700 mt-1">
                            ಹಳ್ಳಿ ಜನರಿಗಾಗಿ, ಹಿರಿಯರಿಗಾಗಿ ಹಾಗೂ ಕುಟುಂಬ ಸಮೇತ ಆನಂದಿಸಲು ವಿಶೇಷ ಪ್ಯಾಕೇಜ್
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Specially designed for village communities, senior citizens &amp; families
                          </p>
                        </div>
                        <div className="sm:text-right shrink-0 bg-white border border-red-200 rounded-xl px-4 py-2.5 shadow-2xs">
                          <div className="text-[11px] font-semibold text-red-600 uppercase tracking-wide">
                            Starting From
                          </div>
                          <div className="text-3xl font-extrabold text-red-600 font-mono-tabular leading-tight">
                            ₹{specialPkg.price.toLocaleString('en-IN')}/-
                          </div>
                          <div className="text-[11px] text-slate-500">per person · ಒಬ್ಬರಿಗೆ ಮಾತ್ರ</div>
                        </div>
                      </div>

                      {/* Places Covered */}
                      <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
                        <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-red-600 shrink-0" />
                          <span>Sacred Places Covered (ಪ್ರವಾಸದ ಸ್ಥಳಗಳು):</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-800">
                          {specialPkg.highlights}
                        </p>
                        <p className="text-xs text-slate-600">
                          ಧರ್ಮಸ್ಥಳ – ಕುಕ್ಕೆ ಸುಬ್ರಹ್ಮಣ್ಯ – ಸೌತಡ್ಕ – ಶೃಂಗೇರಿ ಮತ್ತು ಹತ್ತಕ್ಕೂ ಹೆಚ್ಚು ಪ್ರಮುಖ ಧಾರ್ಮಿಕ ಸ್ಥಳಗಳ ದರ್ಶನ!
                        </p>
                      </div>

                      {/* Inclusions */}
                      <div>
                        <div className="text-xs font-bold text-slate-900 mb-2.5">
                          Package Highlights (ಪ್ಯಾಕೇಜ್ ವಿಶೇಷತೆಗಳು):
                        </div>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {specialPkg.includes.map((item, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-xs sm:text-sm font-medium text-slate-700"
                            >
                              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Quote strip */}
                      <div className="px-4 py-2.5 rounded-xl bg-teal-800 text-white text-xs sm:text-sm font-semibold text-center">
                        &ldquo;ಕಡಿಮೆ ಸಮಯದಲ್ಲಿ ನೆಮ್ಮದಿಯ ದರ್ಶನ ಮತ್ತು ಸುರಕ್ಷಿತ ಪ್ರಯಾಣ!&rdquo; — Peaceful Darshan &amp; Safe Journey
                      </div>
                    </div>

                    {/* Actions & Direct Numbers */}
                    <div className="space-y-3 pt-2 border-t border-slate-200">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleSelectPackageForBooking(specialPkg)}
                          className="py-3 px-4 min-h-[46px] rounded-xl bg-slate-950 text-white hover:bg-sky-700 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Book Now · ₹{specialPkg.price.toLocaleString('en-IN')}
                        </button>
                        <a
                          href={specialWhatsAppUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-3 px-4 min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>Book on WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setSelectedModalPackage(specialPkg)}
                          className="py-3 px-4 min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          View Details
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">
                          ಸೀಟುಗಳು ಸೀಮಿತವಾಗಿವೆ — Register by Phone:
                        </span>
                        <div className="flex flex-wrap items-center gap-3">
                          <a
                            href="tel:+919035307947"
                            className="inline-flex items-center gap-1 font-bold text-sky-700 hover:text-sky-900 font-mono-tabular"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>9035307947</span>
                          </a>
                          <span className="text-slate-300">|</span>
                          <a
                            href="tel:+916360061950"
                            className="inline-flex items-center gap-1 font-bold text-sky-700 hover:text-sky-900 font-mono-tabular"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>6360061950</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
            {packages
              .filter(
                (p) =>
                  p.id !== NAMMURA_PRAVASA_PACKAGE_ID &&
                  !p.title.toLowerCase().includes('nammura pravasa')
              )
              .map((pkg, index) => {
              const pkgWhatsAppUrl = buildWhatsAppUrl(
                settings.whatsapp,
                buildPackageWhatsAppMessage(pkg)
              );

              return (
                <article
                  key={pkg.id}
                  className="group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1 shadow-xs"
                >
                  <div>
                    <div className="relative h-56 overflow-hidden">
                      <ResilientImage
                        src={pkg.imageUrl}
                        alt={pkg.title}
                        fallbackTitle={pkg.title}
                        fallbackSubtitle={pkg.duration}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                      <div className="absolute bottom-4 left-5 right-5 flex items-baseline justify-between text-white">
                        <span className="text-xs font-medium text-amber-300">
                          Package {index + 1} · {pkg.duration}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 sm:p-6 space-y-5">
                      <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 pb-4">
                        <div className="min-w-0">
                          <h3 className="text-lg sm:text-xl font-bold text-slate-950 leading-snug">
                            {pkg.title}
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">{pkg.duration}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-2xl font-bold text-slate-950 font-mono-tabular">
                            ₹{pkg.price.toLocaleString('en-IN')}
                          </div>
                          <div className="text-xs text-slate-500">per person</div>
                        </div>
                      </div>

                      <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                        {pkg.description}
                      </p>

                      {/* What's Included Section */}
                      <div className="space-y-2.5 pt-1">
                        <div className="text-xs font-semibold text-slate-900">
                          What’s Included:
                        </div>
                        <ul className="space-y-2">
                          {pkg.includes.map((item, idx) => (
                            <li
                              key={idx}
                              className="flex items-center gap-2.5 text-sm font-medium text-slate-700"
                            >
                              <Check className="w-4 h-4 text-sky-600 shrink-0" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 sm:p-6 pt-0 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSelectedModalPackage(pkg)}
                        className="py-2.5 px-4 min-h-[44px] rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-100 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        View Details
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectPackageForBooking(pkg)}
                        className="py-2.5 px-4 min-h-[44px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Book Now
                      </button>
                    </div>

                    <a
                      href={pkgWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 min-h-[42px] rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Book on WhatsApp (₹{pkg.price.toLocaleString('en-IN')})</span>
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          4. POPULAR DESTINATIONS SECTION (10 Karnataka & South India Gems)
         ===================================================================== */}
      <section id="destinations" className="py-16 sm:py-20 bg-slate-50 border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-10">
            <div>
              <p className="text-xs font-semibold text-sky-700 tracking-wide">
                Karnataka & South India Circuits
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold text-slate-950 mt-1 [text-wrap:balance]">
                Popular Destinations
              </h2>
            </div>

            {/* Interactive Region Filter Tabs */}
            <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg overflow-x-auto no-scrollbar max-w-full">
              {['All', 'Karnataka', 'Tamil Nadu', 'Kerala'].map((region) => (
                <button
                  key={region}
                  type="button"
                  onClick={() => setActiveDestRegion(region)}
                  className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeDestRegion === region
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {region === 'All' ? 'All Destinations (10)' : region}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
            {filteredDestinations.map((dest) => (
              <div
                key={dest.id}
                className="group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="relative h-48 overflow-hidden">
                  <ResilientImage
                    src={dest.imageUrl}
                    alt={dest.name}
                    fallbackTitle={dest.name}
                    fallbackSubtitle={dest.region}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
                  <div className="absolute bottom-3.5 left-4 right-4 text-white">
                    <div className="text-xs text-amber-300">{dest.region}</div>
                    <h3 className="text-lg font-bold text-white">{dest.name}</h3>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                  <p className="text-xs text-slate-600 leading-relaxed">{dest.tagline}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setBookingDestinationName(dest.name);
                      const currentPkgObj = packages.find(
                        (p) => p.title === bookingPackageTitle
                      );
                      if (dest.region.toLowerCase() !== 'karnataka') {
                        const nonKaPkg = packages.find((p) => isNonKarnatakaPackage(p));
                        if (nonKaPkg) setBookingPackageTitle(nonKaPkg.title);
                      } else if (
                        (currentPkgObj && isNonKarnatakaPackage(currentPkgObj)) ||
                        bookingPackageTitle.toLowerCase().includes('non-karnataka') ||
                        bookingPackageTitle.toLowerCase().includes('kerala') ||
                        bookingPackageTitle.toLowerCase().includes('tamil nadu')
                      ) {
                        const kaPkg = packages.find((p) => !isNonKarnatakaPackage(p));
                        if (kaPkg) setBookingPackageTitle(kaPkg.title);
                      }
                      scrollToSection('booking');
                    }}
                    className="w-full py-2.5 px-3 min-h-[42px] rounded-lg bg-slate-100 hover:bg-slate-950 hover:text-white text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Book Trip to {dest.name}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          5. WHY CHOOSE NREJ? & 8. ABOUT US SECTION
         ===================================================================== */}
      <section id="about" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20">
          {/* About NRej Travelling Agency */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="flex items-center gap-3.5">
                <img
                  src={OFFICIAL_LOGO_URL}
                  alt="NRej Travelling Agency Official Logo"
                  className="w-14 h-14 rounded-xl object-contain bg-white border border-slate-200 p-1 shadow-xs shrink-0"
                />
                <div>
                  <p className="text-xs font-semibold text-sky-700 tracking-wide">
                    Official Brand · Established in Kotturu, Karnataka
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">“{settings.tagline}”</p>
                </div>
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold text-slate-950 leading-tight [text-wrap:balance]">
                About NRej Travelling Agency
              </h2>
              <p className="text-base sm:text-lg text-slate-700 leading-relaxed font-medium">
                “NRej Travelling Agency is dedicated to providing affordable, comfortable and
                memorable travel experiences. We believe every journey should be special. Our goal
                is to make travelling easy, enjoyable and unforgettable for every customer.”
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                Headquartered in Kotturu, Karnataka, we specialize in end-to-end family excursions,
                college & school educational tours, temple pilgrimages, and corporate weekend
                getaways across Karnataka, Tamil Nadu, and Kerala. From hygienic food to
                verified stay arrangements and monument entry tickets, we take complete
                responsibility for your journey.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => scrollToSection('packages')}
                  className="px-5 py-2.5 rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-sm font-semibold transition-colors cursor-pointer"
                >
                  View All-Inclusive Packages
                </button>
                <a
                  href={generalWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 text-sm font-semibold transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600" />
                  <span>Talk to Our Kotturu Desk</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-4">
                <div className="h-52 rounded-2xl overflow-hidden border border-slate-200">
                  <ResilientImage
                    src={GENERATED_IMAGES.mysuruPalace}
                    alt="Mysuru Heritage Circuit"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 rounded-2xl bg-slate-950 text-white">
                  <div className="text-2xl font-bold text-amber-400 font-mono-tabular">10+</div>
                  <div className="text-sm font-semibold mt-1">Iconic South India Destinations</div>
                  <div className="text-xs text-slate-400 mt-1">
                    Mysuru, Coorg, Hampi, Ooty, Munnar, Gokarna, Rameshwaram & more
                  </div>
                </div>
              </div>
              <div className="space-y-4 sm:pt-6">
                <div className="p-5 rounded-2xl bg-sky-50 border border-sky-200/80 text-slate-900">
                  <div className="text-2xl font-bold text-sky-800 font-mono-tabular">100%</div>
                  <div className="text-sm font-semibold mt-1">All-Inclusive Care</div>
                  <div className="text-xs text-slate-600 mt-1">
                    Food · Accommodation / Stay · Travel · Entry Tickets included
                  </div>
                </div>
                <div className="h-52 rounded-2xl overflow-hidden border border-slate-200">
                  <ResilientImage
                    src={GENERATED_IMAGES.chikkamagaluruHills}
                    alt="Chikkamagaluru & Ooty Hill Expeditions"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Why Choose NRej? */}
          <div className="pt-12 border-t border-slate-200">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-semibold text-sky-700 tracking-wide">
                The NRej Commitment
              </p>
              <h2 className="text-3xl font-bold text-slate-950 mt-1">Why Choose NRej?</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {whyChooseItems.map((item) => (
                <div
                  key={item.number}
                  className="p-6 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5"
                >
                  <div className="text-xs font-bold text-amber-600 font-mono-tabular">
                    {item.number}
                  </div>
                  <h3 className="text-lg font-bold text-slate-950">{item.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          6. PHOTO GALLERY SECTION
         ===================================================================== */}
      <section id="gallery" className="py-16 sm:py-20 bg-slate-50 border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-10">
            <div>
              <p className="text-xs font-semibold text-sky-700 tracking-wide">
                Visual Journey Across South India
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold text-slate-950 mt-1">
                Travel Moments & Gallery
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg overflow-x-auto no-scrollbar max-w-full">
              {galleryCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveGalleryCategory(cat)}
                  className={`px-3 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeGalleryCategory === cat
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredGallery.map((photo) => (
              <div
                key={photo.id}
                onClick={() => setSelectedLightboxPhoto(photo)}
                className="group relative h-64 rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 cursor-pointer"
              >
                <ResilientImage
                  src={photo.imageUrl}
                  alt={photo.title}
                  fallbackTitle={photo.title}
                  fallbackSubtitle={photo.category}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 text-white">
                  <div className="text-xs text-amber-300">
                    {photo.category} · {photo.location}
                  </div>
                  <h3 className="text-base font-bold text-white mt-0.5">{photo.title}</h3>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          7. CUSTOMER REVIEWS SECTION
         ===================================================================== */}
      <section id="reviews" className="py-20 bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-semibold text-sky-700 tracking-wide">
                Traveller Feedback & Experiences
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold text-slate-950 mt-1">
                Customer Reviews
              </h2>
            </div>
            <p className="text-sm text-slate-600 max-w-md">
              Real experiences shared by families, friends, and pilgrimage groups who explored
              Karnataka, Kerala &amp; Tamil Nadu with NRej Travelling Agency.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {testimonials.map((review) => {
              const initials = review.customerName
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0]?.toUpperCase() || '')
                .join('');
              return (
                <article
                  key={review.id}
                  className="p-6 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <div
                        className="flex items-center gap-1 text-amber-500"
                        aria-label={`${review.rating} out of 5 stars`}
                      >
                        {Array.from({ length: review.rating }).map((_, i) => (
                          <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />
                        ))}
                      </div>
                      <span className="font-medium text-emerald-700">
                        {review.isSample ? 'Featured Experience' : 'Verified Traveller'}
                      </span>
                    </div>

                    <p className="text-sm text-slate-700 leading-relaxed">&ldquo;{review.comment}&rdquo;</p>
                  </div>

                  <div className="pt-4 border-t border-slate-200/80 flex items-center gap-3">
                    <div
                      className="w-9 h-9 rounded-full bg-sky-100 text-sky-800 font-bold text-xs flex items-center justify-center shrink-0 border border-sky-200"
                      aria-hidden="true"
                    >
                      {initials || 'TR'}
                    </div>
                    <div className="text-xs min-w-0">
                      <div className="font-bold text-slate-950 text-sm truncate">
                        {review.customerName}
                      </div>
                      <div className="text-slate-500 mt-0.5 truncate">
                        {review.location} · {review.tripPackage}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          9. FUNCTIONAL BOOKING INQUIRY SYSTEM
         ===================================================================== */}
      <BookingSection
        packages={packages}
        destinations={destinations}
        whatsappNumber={settings.whatsapp}
        preselectedPackageTitle={bookingPackageTitle}
        preselectedDestinationName={bookingDestinationName}
        preselectedDate={bookingDate}
        preselectedPersons={bookingPersons}
      />

      {/* =====================================================================
          12. CONTACT SECTION + EMBEDDED GOOGLE MAPS
         ===================================================================== */}
      <section id="contact" className="py-20 bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div>
                <p className="text-xs font-semibold text-sky-700 tracking-wide">
                  Get in Touch · Kotturu Office
                </p>
                <h2 className="text-3xl font-bold text-slate-950 mt-1">
                  Contact {settings.agencyName}
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Visit our Kotturu office or connect with us via phone, WhatsApp, or email to
                  customize your family, student, or group travel itinerary.
                </p>
              </div>

              <div className="space-y-4 text-sm">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3.5">
                  <MapPin className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-slate-950">{settings.agencyName}</div>
                    <div className="text-slate-600 mt-0.5">{settings.location}</div>
                    <a
                      href={AGENCY_GOOGLE_MAPS_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline mt-1.5"
                    >
                      <span>Open Exact Office Location on Google Maps</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3.5">
                  <div className="flex items-start gap-3.5">
                    <Phone className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-950">Contact Number</div>
                      <a
                        href={callPhoneHref}
                        className="text-slate-600 hover:text-sky-700 font-mono-tabular mt-0.5 block"
                      >
                        {settings.phone}
                      </a>
                    </div>
                  </div>
                  <a
                    href={callPhoneHref}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-sky-600 text-white hover:bg-sky-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call Now</span>
                  </a>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3.5">
                  <MessageCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-slate-950">WhatsApp Booking Desk</div>
                    <a
                      href={generalWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 hover:underline font-mono-tabular mt-0.5 block"
                    >
                      +{settings.whatsapp} (Click to chat on WhatsApp)
                    </a>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3.5">
                  <Mail className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-slate-950">Email Address</div>
                    <a
                      href={`mailto:${settings.email}`}
                      className="text-slate-600 hover:text-sky-700 mt-0.5 block"
                    >
                      {settings.email}
                    </a>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={
                    settings.instagram.startsWith('http')
                      ? settings.instagram
                      : `https://instagram.com/${settings.instagram.replace(/^@/, '')}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <Instagram className="w-4 h-4 text-pink-600" />
                  <span>Instagram (@nrej_travels)</span>
                </a>
                <a
                  href={settings.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <ExternalLink className="w-4 h-4 text-sky-700" />
                  <span>Facebook</span>
                </a>
              </div>
            </div>

            {/* Google Maps Location Embed */}
            <div className="lg:col-span-7 space-y-3">
              <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 h-[300px] sm:h-[380px] lg:h-[420px] shadow-xs">
                <iframe
                  title="NRej Travelling Agency Kotturu Karnataka Map"
                  src={`https://www.google.com/maps?q=${encodeURIComponent(
                    settings.mapQuery || DEFAULT_SETTINGS.mapQuery
                  )}&z=17&output=embed`}
                  className="w-full h-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">NRej Travelling Agency</span> ·
                  14.811372° N, 76.178997° E (Kotturu, Karnataka)
                </div>
                <a
                  href={AGENCY_GOOGLE_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  <span>Get Directions on Google Maps</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          13. FOOTER
         ===================================================================== */}
      <footer className="bg-slate-950 text-slate-400 border-t border-slate-800 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-slate-800">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src={OFFICIAL_LOGO_URL}
                  alt="NRej Travelling Agency Official Logo"
                  className="w-12 h-12 rounded-xl object-contain bg-white p-1 shrink-0"
                />
                <div>
                  <div className="text-xl font-bold text-white font-display">
                    {settings.agencyName}
                  </div>
                  <p className="text-xs text-amber-400 font-medium">“{settings.tagline}”</p>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
                {settings.location}. Curated 1, 2, and 3-day travel packages across Karnataka and
                South India including Food, Accommodation / Stay, Travel / Transportation,
                and Entry Tickets.
              </p>
            </div>

            <div className="md:col-span-4 space-y-3">
              <div className="text-xs font-semibold text-white tracking-wide">Quick Links</div>
              <ul className="grid grid-cols-2 gap-2 text-xs">
                <li>
                  <a href="#home" className="hover:text-white transition-colors">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#about" className="hover:text-white transition-colors">
                    About Us
                  </a>
                </li>
                <li>
                  <a href="#packages" className="hover:text-white transition-colors">
                    Packages
                  </a>
                </li>
                <li>
                  <a href="#destinations" className="hover:text-white transition-colors">
                    Destinations
                  </a>
                </li>
                <li>
                  <a href="#gallery" className="hover:text-white transition-colors">
                    Gallery
                  </a>
                </li>
                <li>
                  <a href="#contact" className="hover:text-white transition-colors">
                    Contact Us
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <div className="text-xs font-semibold text-white tracking-wide">
                Connect & Administration
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={settings.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition-colors"
                >
                  <Instagram className="w-4 h-4" />
                </a>
                <a
                  href={settings.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <a
                  href={callPhoneHref}
                  aria-label="Call NRej Travelling Agency"
                  className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-sky-400 hover:text-sky-300 transition-colors"
                >
                  <Phone className="w-4 h-4" />
                </a>
                <a
                  href={generalWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp"
                  className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-emerald-400 hover:text-emerald-300 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                </a>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdminPortal(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300 hover:text-white hover:border-slate-700 transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Admin Dashboard</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <div>
              © {new Date().getFullYear()} {settings.agencyName}, Kotturu, Karnataka. All rights
              reserved.
            </div>
            <div>“{settings.tagline}”</div>
          </div>
        </div>
      </footer>

      {/* =====================================================================
          10. FLOATING CALL & WHATSAPP BUTTONS ON EVERY PAGE
         ===================================================================== */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
        <a
          href={callPhoneHref}
          aria-label={`Call NRej Travelling Agency at ${settings.phone}`}
          className="inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-sky-600 text-white hover:bg-sky-700 shadow-lg transition-transform duration-200 hover:scale-105"
        >
          <Phone className="w-5 h-5" />
          <span className="text-xs font-bold hidden sm:inline whitespace-nowrap">
            Call Now
          </span>
        </a>

        <a
          href={generalWhatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp with NRej Travelling Agency"
          className="inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 shadow-lg transition-transform duration-200 hover:scale-105"
        >
          <MessageCircle className="w-5 h-5" />
          <span className="text-xs font-bold hidden sm:inline whitespace-nowrap">
            WhatsApp Booking
          </span>
        </a>
      </div>

      {/* Package Detail Modal */}
      <PackageDetailModal
        pkg={selectedModalPackage}
        whatsappNumber={settings.whatsapp}
        onClose={() => setSelectedModalPackage(null)}
        onSelectForBooking={(pkg) => handleSelectPackageForBooking(pkg)}
      />

      {/* Gallery Lightbox Modal */}
      {selectedLightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="max-w-3xl w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`relative ${
                selectedLightboxPhoto.imageUrl.includes('Nammura_Pravasa')
                  ? 'h-[72vh] max-h-[760px] bg-slate-950 p-3 flex items-center justify-center'
                  : 'h-80 sm:h-[420px]'
              }`}
            >
              <ResilientImage
                src={selectedLightboxPhoto.imageUrl}
                alt={selectedLightboxPhoto.title}
                className={`w-full h-full ${
                  selectedLightboxPhoto.imageUrl.includes('Nammura_Pravasa')
                    ? 'object-contain'
                    : 'object-cover'
                }`}
              />
              <button
                type="button"
                onClick={() => setSelectedLightboxPhoto(null)}
                className="absolute top-4 right-4 w-9 h-9 rounded-lg bg-slate-950/80 text-white flex items-center justify-center hover:bg-slate-950 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 flex items-center justify-between text-white">
              <div>
                <div className="text-xs text-amber-400">
                  {selectedLightboxPhoto.category} · {selectedLightboxPhoto.location}
                </div>
                <h3 className="text-lg font-bold mt-0.5">{selectedLightboxPhoto.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLightboxPhoto(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-semibold hover:bg-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
