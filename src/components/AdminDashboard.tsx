import React, { useEffect, useState } from 'react';
import {
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  ArrowLeft,
  Calendar,
  Check,
  Database,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  RefreshCw,
  Save,
  Settings,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  auth,
  AUTHORIZED_ADMIN_EMAILS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  storage,
} from '../lib/firebase';
import {
  DEFAULT_DESTINATIONS,
  DEFAULT_GALLERY,
  DEFAULT_PACKAGES,
  DEFAULT_SETTINGS,
  DEFAULT_TESTIMONIALS,
  GENERATED_IMAGES,
  OFFICIAL_LOGO_URL,
} from '../data/defaultData';
import {
  AgencySettings,
  BookingInquiry,
  BookingStatus,
  Destination,
  GalleryCategory,
  GalleryPhoto,
  Testimonial,
  TravelPackage,
} from '../types';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { ResilientImage } from './ResilientImage';
import { BillGeneratorTab } from './BillGeneratorTab';

interface AdminDashboardProps {
  user: User | null;
  isAdmin: boolean;
  packages: TravelPackage[];
  destinations: Destination[];
  gallery: GalleryPhoto[];
  testimonials: Testimonial[];
  settings: AgencySettings;
  onCloseAdmin: () => void;
  onRefreshPublicData: () => Promise<void>;
  onRefreshAuth: () => Promise<void>;
}

type AdminTab =
  | 'bookings'
  | 'billing'
  | 'packages'
  | 'destinations'
  | 'gallery'
  | 'testimonials'
  | 'settings';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  isAdmin,
  packages,
  destinations,
  gallery,
  testimonials,
  settings,
  onCloseAdmin,
  onRefreshPublicData,
  onRefreshAuth,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('bookings');
  const [bookings, setBookings] = useState<BookingInquiry[]>([]);
  const [preselectedBillBooking, setPreselectedBillBooking] = useState<BookingInquiry | null>(null);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Admin Login Form State
  const [loginEmail, setLoginEmail] = useState(BOOTSTRAPPED_ADMIN_EMAIL);
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Package Form State
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgDuration, setPkgDuration] = useState('');
  const [pkgPrice, setPkgPrice] = useState<number>(2099);
  const [pkgImageUrl, setPkgImageUrl] = useState(GENERATED_IMAGES.hampiHeritage);
  const [pkgDescription, setPkgDescription] = useState('');
  const [pkgIncludesText, setPkgIncludesText] = useState(
    'Food, Accommodation / Stay, Travel / Transportation, Entry Tickets'
  );
  const [pkgHighlights, setPkgHighlights] = useState('');
  const [pkgOrder, setPkgOrder] = useState<number>(1);

  // Destination Form State
  const [destName, setDestName] = useState('');
  const [destRegion, setDestRegion] = useState('Karnataka');
  const [destTagline, setDestTagline] = useState('');
  const [destImageUrl, setDestImageUrl] = useState(GENERATED_IMAGES.mysuruPalace);
  const [destOrder, setDestOrder] = useState<number>(destinations.length + 1);

  // Gallery Form State
  const [galTitle, setGalTitle] = useState('');
  const [galCategory, setGalCategory] = useState<GalleryCategory>('Tour memories');
  const [galLocation, setGalLocation] = useState('Kotturu / South India');
  const [galImageUrl, setGalImageUrl] = useState(GENERATED_IMAGES.heroSouthIndia);
  const [galOrder, setGalOrder] = useState<number>(gallery.length + 1);

  // Testimonial Form State
  const [testName, setTestName] = useState('');
  const [testLocation, setTestLocation] = useState('Kotturu, Karnataka');
  const [testPackage, setTestPackage] = useState('ONE DAY TRIP');
  const [testRating, setTestRating] = useState<number>(5);
  const [testComment, setTestComment] = useState('');
  const [testIsSample, setTestIsSample] = useState<boolean>(false);

  // Contact & Agency Settings State
  const [settingsForm, setSettingsForm] = useState<AgencySettings>(settings);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const fetchBookings = async () => {
    if (!user || !isAdmin) return;
    setLoadingBookings(true);
    try {
      const q = query(collection(db, 'bookings'), where('persons', '>=', 1), limit(50));
      const snap = await getDocs(q);
      const list: BookingInquiry[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<BookingInquiry, 'id'>),
      }));
      list.sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return bSec - aSec;
      });
      setBookings(list);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'bookings');
    } finally {
      setLoadingBookings(false);
    }
  };

  useEffect(() => {
    if (user && isAdmin) {
      fetchBookings();
    }
  }, [user, isAdmin]);

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Google Sign-In failed:', error);
      setAuthError('Google Sign-In was cancelled or blocked by the browser.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleEmailPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmedEmail = loginEmail.trim();
    if (!trimmedEmail || !loginPassword) {
      setAuthError('Please enter both your administrator email and password.');
      return;
    }

    setAuthSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, trimmedEmail, loginPassword);
      setLoginPassword('');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Email/Password sign-in is not yet enabled in your Firebase Console. Enable Email/Password under Firebase Console → Authentication → Sign-in method and add your admin user, or sign in with Google below.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setAuthError(
          'Invalid email or password. Make sure this admin account has been created under Firebase Console → Authentication → Users.'
        );
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Too many sign-in attempts. Please wait a moment and try again.');
      } else {
        setAuthError('Unable to sign in right now. Please verify your credentials and try again.');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setAuthError(null);
    const trimmedEmail = loginEmail.trim();
    if (!trimmedEmail) {
      setAuthError('Enter your admin email address first to receive a password reset link.');
      return;
    }
    setAuthSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      showNotice(`Password reset email sent to ${trimmedEmail}.`);
    } catch {
      setAuthError(
        'Could not send password reset email. Verify Email/Password auth is enabled and the account exists in Firebase Console.'
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    setAuthSubmitting(true);
    try {
      await sendEmailVerification(auth.currentUser);
      showNotice(
        `Verification link sent to ${auth.currentUser.email}. Open your inbox, click the link, then click "Refresh Admin Access".`
      );
    } catch {
      showNotice('Could not send verification email right now. Please wait a minute and try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleCheckEmailVerification = async () => {
    setAuthSubmitting(true);
    try {
      await onRefreshAuth();
      if (auth.currentUser?.emailVerified) {
        showNotice('Email verified. Welcome to the NRej Travelling Agency Admin Dashboard.');
      } else {
        showNotice('Email is not verified yet. Please click the verification link in your inbox.');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleImageFileUpload = async (
    file: File,
    folder: string,
    onSuccessUrl: (url: string) => void
  ) => {
    setUploadingImage(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageRef = ref(storage, `nrej_${folder}/${Date.now()}_${safeName}`);
      await uploadBytes(storageRef, file);
      const downloadUrl = await getDownloadURL(storageRef);
      onSuccessUrl(downloadUrl);
      showNotice('Image uploaded to Firebase Storage.');
    } catch (error) {
      console.error('Storage upload fallback:', error);
      showNotice(
        'Direct Firebase Storage upload is restricted on this tier; please select a curated asset or paste an image URL.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSeedDefaultCatalog = async () => {
    if (!isAdmin) return;
    try {
      for (const pkg of DEFAULT_PACKAGES) {
        await setDoc(doc(db, 'packages', pkg.id), {
          title: pkg.title,
          duration: pkg.duration,
          price: pkg.price,
          imageUrl: pkg.imageUrl,
          description: pkg.description,
          includes: pkg.includes,
          highlights: pkg.highlights,
          order: pkg.order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const dest of DEFAULT_DESTINATIONS) {
        await setDoc(doc(db, 'destinations', dest.id), {
          name: dest.name,
          region: dest.region,
          tagline: dest.tagline,
          imageUrl: dest.imageUrl,
          order: dest.order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const photo of DEFAULT_GALLERY) {
        await setDoc(doc(db, 'gallery', photo.id), {
          title: photo.title,
          category: photo.category,
          location: photo.location,
          imageUrl: photo.imageUrl,
          order: photo.order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const rev of DEFAULT_TESTIMONIALS) {
        await setDoc(doc(db, 'testimonials', rev.id), {
          customerName: rev.customerName,
          location: rev.location,
          tripPackage: rev.tripPackage,
          rating: rev.rating,
          comment: rev.comment,
          isSample: rev.isSample,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await setDoc(doc(db, 'settings', 'main'), {
        ...DEFAULT_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      await onRefreshPublicData();
      showNotice('Default catalog synced to Firestore.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'packages/destinations/settings');
    }
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    const includesArray = pkgIncludesText
      .split(',')
      .map((s) => s.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 15);

    if (includesArray.length === 0) {
      includesArray.push(
        'Food',
        'Accommodation / Stay',
        'Travel / Transportation',
        'Entry Tickets'
      );
    }

    const payload = {
      title: pkgTitle.trim().slice(0, 120),
      duration: pkgDuration.trim().slice(0, 60),
      price: Number(pkgPrice),
      imageUrl: pkgImageUrl.trim().slice(0, 1500),
      description: pkgDescription.trim().slice(0, 1200),
      includes: includesArray,
      highlights: pkgHighlights.trim().slice(0, 400),
      order: Number(pkgOrder),
      updatedAt: serverTimestamp(),
    };

    try {
      if (editingPackageId) {
        const refDoc = doc(db, 'packages', editingPackageId);
        const existingDocSnap = await getDoc(refDoc);
        if (existingDocSnap.exists()) {
          await updateDoc(refDoc, payload);
        } else {
          await setDoc(refDoc, { ...payload, createdAt: serverTimestamp() });
        }
        showNotice(`Updated package "${payload.title}".`);
      } else {
        await addDoc(collection(db, 'packages'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        showNotice(`Added new package "${payload.title}".`);
      }
      setEditingPackageId(null);
      setPkgTitle('');
      setPkgDuration('');
      setPkgPrice(2099);
      setPkgDescription('');
      setPkgHighlights('');
      await onRefreshPublicData();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'packages');
    }
  };

  const startEditingPackage = (pkg: TravelPackage) => {
    setEditingPackageId(pkg.id);
    setPkgTitle(pkg.title);
    setPkgDuration(pkg.duration);
    setPkgPrice(pkg.price);
    setPkgImageUrl(pkg.imageUrl);
    setPkgDescription(pkg.description);
    setPkgIncludesText(pkg.includes.join(', '));
    setPkgHighlights(pkg.highlights);
    setPkgOrder(pkg.order);
  };

  const handleDeletePackage = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'packages', id));
      await onRefreshPublicData();
      showNotice('Package removed from Firestore.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `packages/${id}`);
    }
  };

  const handleAddDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'destinations'), {
        name: destName.trim().slice(0, 100),
        region: destRegion.trim().slice(0, 100),
        tagline: destTagline.trim().slice(0, 300),
        imageUrl: destImageUrl.trim().slice(0, 1500),
        order: Number(destOrder),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setDestName('');
      setDestTagline('');
      await onRefreshPublicData();
      showNotice('Destination added.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'destinations');
    }
  };

  const handleDeleteDestination = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'destinations', id));
      await onRefreshPublicData();
      showNotice('Destination removed.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `destinations/${id}`);
    }
  };

  const handleAddGalleryPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'gallery'), {
        title: galTitle.trim().slice(0, 140),
        category: galCategory,
        location: galLocation.trim().slice(0, 100),
        imageUrl: galImageUrl.trim().slice(0, 1500),
        order: Number(galOrder),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setGalTitle('');
      await onRefreshPublicData();
      showNotice('Gallery photo added.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'gallery');
    }
  };

  const handleDeleteGalleryPhoto = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'gallery', id));
      await onRefreshPublicData();
      showNotice('Gallery photo deleted.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `gallery/${id}`);
    }
  };

  const handleAddTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'testimonials'), {
        customerName: testName.trim().slice(0, 100),
        location: testLocation.trim().slice(0, 100),
        tripPackage: testPackage.trim().slice(0, 120),
        rating: Math.min(5, Math.max(1, Number(testRating))),
        comment: testComment.trim().slice(0, 800),
        isSample: Boolean(testIsSample),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTestName('');
      setTestComment('');
      await onRefreshPublicData();
      showNotice('Customer review published.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'testimonials');
    }
  };

  const handleDeleteTestimonial = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'testimonials', id));
      await onRefreshPublicData();
      showNotice('Review deleted.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `testimonials/${id}`);
    }
  };

  const handleUpdateBookingStatus = async (bookingId: string, newStatus: BookingStatus) => {
    try {
      await updateDoc(doc(db, 'bookings', bookingId), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      await fetchBookings();
      showNotice(`Inquiry status updated to "${newStatus}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    try {
      await deleteDoc(doc(db, 'bookings', bookingId));
      await fetchBookings();
      showNotice('Booking inquiry deleted.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `bookings/${bookingId}`);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      agencyName: settingsForm.agencyName.trim().slice(0, 100),
      tagline: settingsForm.tagline.trim().slice(0, 160),
      location: settingsForm.location.trim().slice(0, 200),
      phone: settingsForm.phone.trim().slice(0, 30),
      whatsapp: settingsForm.whatsapp.trim().replace(/[^0-9+\-\s]/g, '').slice(0, 30),
      email: settingsForm.email.trim().slice(0, 150),
      instagram: settingsForm.instagram.trim().slice(0, 300),
      facebook: settingsForm.facebook.trim().slice(0, 300),
      mapQuery: settingsForm.mapQuery.trim().slice(0, 200),
      updatedAt: serverTimestamp(),
    };

    try {
      const mainDocRef = doc(db, 'settings', 'main');
      const mainSnap = await getDoc(mainDocRef);
      if (mainSnap.exists()) {
        await updateDoc(mainDocRef, payload);
      } else {
        await setDoc(mainDocRef, payload);
      }
      await onRefreshPublicData();
      showNotice('Contact & WhatsApp settings updated.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/main');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Admin Header */}
      <header className="bg-slate-950 text-white border-b border-slate-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onCloseAdmin}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Website</span>
            </button>
            <img
              src={OFFICIAL_LOGO_URL}
              alt="NRej Travelling Agency Official Logo"
              className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            <div>
              <h1 className="text-lg font-bold text-white">
                NRej Travelling Agency — Admin Portal
              </h1>
              <p className="text-xs text-slate-400">
                Manage packages, exact pricing, destinations, booking inquiries, gallery, reviews, and WhatsApp settings
              </p>
            </div>
          </div>

          {user && (
            <div className="flex items-center gap-4">
              <div className="text-right text-xs">
                <div className="font-semibold text-white">{user.displayName || user.email}</div>
                <div className="text-slate-400">
                  {isAdmin ? 'Verified Administrator' : 'Viewer Account'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {statusNotice && (
          <div className="mb-6 p-4 rounded-xl bg-sky-950 text-white text-sm font-medium flex items-center justify-between shadow-md">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-xs text-sky-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {!user ? (
          <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 my-8 sm:my-12">
            <div className="text-center space-y-3">
              <img
                src={OFFICIAL_LOGO_URL}
                alt="NRej Travelling Agency Official Logo"
                className="w-16 h-16 rounded-2xl object-contain bg-white border border-slate-200 p-1 mx-auto shadow-xs"
              />
              <div>
                <h2 className="text-xl font-bold text-slate-900">Administrator Sign In</h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Sign in with your authorized NRej Travelling Agency administrator account to manage
                  bookings, PDF bills, packages, and settings.
                </p>
              </div>
            </div>

            {authError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed">
                {authError}
              </div>
            )}

            <form onSubmit={handleEmailPasswordLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-login-email"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="ramh21202003@gmail.com"
                    className="w-full pl-9 pr-3.5 py-2.5 min-h-[44px] rounded-lg border border-slate-300 text-sm focus:border-sky-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="admin-login-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    disabled={authSubmitting}
                    className="text-xs font-medium text-sky-700 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your admin password"
                    className="w-full pl-9 pr-10 py-2.5 min-h-[44px] rounded-lg border border-slate-300 text-sm focus:border-sky-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 px-5 min-h-[46px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {authSubmitting ? 'Signing in...' : 'Sign In with Email & Password'}
              </button>
            </form>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-slate-200 w-full" />
              <span className="bg-white px-3 text-[11px] font-medium text-slate-400 uppercase whitespace-nowrap">
                or continue with
              </span>
              <div className="border-t border-slate-200 w-full" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={authSubmitting}
              className="w-full py-2.5 px-5 min-h-[44px] rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              Sign in with Google ({BOOTSTRAPPED_ADMIN_EMAIL})
            </button>
          </div>
        ) : !user.emailVerified &&
          user.email &&
          AUTHORIZED_ADMIN_EMAILS.includes(user.email.toLowerCase()) ? (
          <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5 my-12">
            <h2 className="text-xl font-bold text-slate-900">Verify Your Administrator Email</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              You are signed in as <span className="font-mono font-semibold">{user.email}</span>.
              To protect customer bookings and billing records, Firebase Security Rules require your
              email address to be verified before granting write access.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleSendVerificationEmail}
                disabled={authSubmitting}
                className="flex-1 py-2.5 px-4 min-h-[44px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                Send Verification Link
              </button>
              <button
                type="button"
                onClick={handleCheckEmailVerification}
                disabled={authSubmitting}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 min-h-[44px] rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className="w-4 h-4 text-sky-600" />
                <span>Refresh Admin Access</span>
              </button>
            </div>
          </div>
        ) : !isAdmin ? (
          <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-4 my-12">
            <h2 className="text-xl font-bold text-slate-900">Administrator Access Required</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              You are currently signed in as <span className="font-mono font-semibold">{user.email}</span>.
              Only authorized administrators (<span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span> or UIDs registered in <span className="font-mono">/admins</span>) have write and inquiry management permissions.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Top Bar: Tabs + One-Click Seed Default Catalog */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl overflow-x-auto no-scrollbar max-w-full">
                {(
                  [
                    { id: 'bookings', label: `Booking Inquiries (${bookings.length})` },
                    { id: 'billing', label: 'Generate Bill (PDF)' },
                    { id: 'packages', label: `Packages (${packages.length})` },
                    { id: 'destinations', label: `Destinations (${destinations.length})` },
                    { id: 'gallery', label: `Gallery (${gallery.length})` },
                    { id: 'testimonials', label: `Reviews (${testimonials.length})` },
                    { id: 'settings', label: 'Contact & WhatsApp' },
                  ] as { id: AdminTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-slate-950 text-white shadow-xs'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleSeedDefaultCatalog}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <Database className="w-3.5 h-3.5 text-sky-600" />
                <span>Sync Default Catalog to Firestore</span>
              </button>
            </div>

            {/* TAB 1: BOOKING INQUIRIES */}
            {activeTab === 'bookings' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Customer Booking Inquiries</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Real customer inquiries submitted from the booking form. Update status or reply directly via WhatsApp.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={fetchBookings}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Refresh Inquiries
                  </button>
                </div>

                {loadingBookings ? (
                  <div className="p-12 text-center text-sm text-slate-500 bg-white rounded-2xl border border-slate-200">
                    Loading customer inquiries...
                  </div>
                ) : bookings.length === 0 ? (
                  <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
                    <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
                    <h3 className="text-base font-semibold text-slate-900">
                      No Booking Inquiries Yet
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      When customers submit the booking inquiry form on the website, their trip details and contact information will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4">
                    {bookings.map((b) => (
                      <div
                        key={b.id}
                        className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-bold text-slate-900 text-base">
                              {b.customerName}
                            </span>
                            <span>·</span>
                            <span className="font-mono-tabular text-slate-700">{b.mobile}</span>
                            <span>·</span>
                            <span>{b.email}</span>
                          </div>
                          <div className="text-sm font-medium text-slate-800">
                            Package: <span className="text-sky-700 font-semibold">{b.selectedPackage}</span> · Destination:{' '}
                            <span className="font-semibold">{b.destination}</span> ·{' '}
                            <span className="font-mono-tabular">{b.persons}</span> Persons · Travel Date:{' '}
                            <span className="font-mono-tabular font-semibold">{b.travelDate}</span>
                          </div>
                          {b.requirements && (
                            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200/80">
                              <span className="font-semibold text-slate-800">Notes:</span> {b.requirements}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                          <select
                            aria-label="Update booking status"
                            value={b.status}
                            onChange={(e) =>
                              handleUpdateBookingStatus(b.id, e.target.value as BookingStatus)
                            }
                            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                          >
                            <option value="new">Status: New</option>
                            <option value="contacted">Status: Contacted</option>
                            <option value="confirmed">Status: Confirmed</option>
                            <option value="completed">Status: Completed</option>
                            <option value="cancelled">Status: Cancelled</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => {
                              setPreselectedBillBooking(b);
                              setActiveTab('billing');
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-amber-400" />
                            <span>Generate PDF Bill</span>
                          </button>

                          <a
                            href={buildWhatsAppUrl(
                              b.mobile,
                              `Hello ${b.customerName}, this is NRej Travelling Agency (Kotturu) regarding your inquiry for ${b.selectedPackage} to ${b.destination} on ${b.travelDate} for ${b.persons} persons.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp Customer</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => handleDeleteBooking(b.id)}
                            className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
                            title="Delete inquiry"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 1B: GENERATE PDF BILL */}
            {activeTab === 'billing' && (
              <BillGeneratorTab
                bookings={bookings}
                packages={packages}
                destinations={destinations}
                settings={settings}
                preselectedBooking={preselectedBillBooking}
                onNotice={showNotice}
              />
            )}

            {/* TAB 2: TRAVEL PACKAGES */}
            {activeTab === 'packages' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <form
                  onSubmit={handleSavePackage}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <h3 className="text-base font-bold text-slate-900">
                      {editingPackageId ? 'Edit Travel Package' : 'Add New Travel Package'}
                    </h3>
                    {editingPackageId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPackageId(null);
                          setPkgTitle('');
                          setPkgDuration('');
                          setPkgPrice(2099);
                          setPkgDescription('');
                          setPkgHighlights('');
                        }}
                        className="text-xs text-sky-600 hover:underline"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Package Title *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="e.g. ONE DAY TRIP"
                      value={pkgTitle}
                      onChange={(e) => setPkgTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Duration *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        placeholder="e.g. 1 Day Trip"
                        value={pkgDuration}
                        onChange={(e) => setPkgDuration(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Price per Person (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={1000000}
                        value={pkgPrice}
                        onChange={(e) => setPkgPrice(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono-tabular"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Included Items (comma-separated) *
                    </label>
                    <input
                      type="text"
                      required
                      value={pkgIncludesText}
                      onChange={(e) => setPkgIncludesText(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Highlights / Destinations *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={400}
                      placeholder="Hampi · Mysuru · Coorg"
                      value={pkgHighlights}
                      onChange={(e) => setPkgHighlights(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Package Image (Select Preset, Upload, or Paste URL) *
                    </label>
                    <select
                      value={pkgImageUrl}
                      onChange={(e) => setPkgImageUrl(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white mb-2"
                    >
                      <option value={GENERATED_IMAGES.hampiHeritage}>Preset: Hampi Stone Chariot</option>
                      <option value={GENERATED_IMAGES.mysuruPalace}>Preset: Mysuru Royal Palace</option>
                      <option value={GENERATED_IMAGES.gokarnaCoast}>Preset: Gokarna & Kanyakumari Coast</option>
                      <option value={GENERATED_IMAGES.heroSouthIndia}>Preset: Munnar & Coorg Tea Hills</option>
                      <option value={GENERATED_IMAGES.chikkamagaluruHills}>Preset: Chikkamagaluru & Ooty</option>
                      <option value={GENERATED_IMAGES.maduraiRameshwaram}>Preset: Madurai & Rameshwaram</option>
                    </select>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={pkgImageUrl}
                        onChange={(e) => setPkgImageUrl(e.target.value)}
                        placeholder="Image URL or path"
                        className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                      <label className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-200">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingImage ? '...' : 'Upload'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleImageFileUpload(f, 'packages', setPkgImageUrl);
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Description *
                    </label>
                    <textarea
                      rows={3}
                      required
                      maxLength={1200}
                      placeholder="Detailed itinerary overview..."
                      value={pkgDescription}
                      onChange={(e) => setPkgDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {editingPackageId ? 'Save Package Changes' : 'Create Travel Package'}
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-4">
                  {packages.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4">
                        <ResilientImage
                          src={pkg.imageUrl}
                          alt={pkg.title}
                          className="w-20 h-16 rounded-lg object-cover shrink-0"
                        />
                        <div>
                          <div className="text-xs text-slate-500">{pkg.duration}</div>
                          <h4 className="text-base font-bold text-slate-900">{pkg.title}</h4>
                          <div className="text-sm font-bold text-sky-700 font-mono-tabular">
                            ₹{pkg.price.toLocaleString('en-IN')} per person
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Includes: {pkg.includes.join(' · ')}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditingPackage(pkg)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit / Price</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePackage(pkg.id)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 cursor-pointer"
                          title="Delete package"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: DESTINATIONS */}
            {activeTab === 'destinations' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <form
                  onSubmit={handleAddDestination}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
                >
                  <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
                    Add Popular Destination
                  </h3>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Destination Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      placeholder="e.g. Mysuru"
                      value={destName}
                      onChange={(e) => setDestName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      State / Region * (Non-Karnataka: Kerala & Tamil Nadu Only)
                    </label>
                    <select
                      required
                      value={destRegion}
                      onChange={(e) => setDestRegion(e.target.value)}
                      className="w-full px-3 py-2 min-h-[40px] text-sm rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="Karnataka">Karnataka (1, 2 & 3 Days Packages)</option>
                      <option value="Kerala">Kerala (Non-Karnataka · 3 Days Only · ₹8,499)</option>
                      <option value="Tamil Nadu">Tamil Nadu (Non-Karnataka · 3 Days Only · ₹8,499)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tagline / Description *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={300}
                      placeholder="Royal heritage palaces and gardens..."
                      value={destTagline}
                      onChange={(e) => setDestTagline(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Destination Image *
                    </label>
                    <select
                      value={destImageUrl}
                      onChange={(e) => setDestImageUrl(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white mb-2"
                    >
                      <option value={GENERATED_IMAGES.mysuruPalace}>Preset: Mysuru Royal Palace</option>
                      <option value={GENERATED_IMAGES.heroSouthIndia}>Preset: Coorg & Munnar Tea Hills</option>
                      <option value={GENERATED_IMAGES.chikkamagaluruHills}>Preset: Chikkamagaluru & Ooty</option>
                      <option value={GENERATED_IMAGES.gokarnaCoast}>Preset: Gokarna & Kanyakumari Coast</option>
                      <option value={GENERATED_IMAGES.maduraiRameshwaram}>Preset: Madurai & Rameshwaram</option>
                      <option value={GENERATED_IMAGES.hampiHeritage}>Preset: Hampi Heritage Chariot</option>
                    </select>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={destImageUrl}
                        onChange={(e) => setDestImageUrl(e.target.value)}
                        className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                      <label className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleImageFileUpload(f, 'destinations', setDestImageUrl);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Add Destination
                  </button>
                </form>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {destinations.map((d) => (
                    <div
                      key={d.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <ResilientImage
                          src={d.imageUrl}
                          alt={d.name}
                          className="w-14 h-14 rounded-lg object-cover shrink-0"
                        />
                        <div>
                          <div className="text-xs text-slate-500">{d.region}</div>
                          <h4 className="text-sm font-bold text-slate-900">{d.name}</h4>
                          <p className="text-xs text-slate-500 line-clamp-1">{d.tagline}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDestination(d.id)}
                        className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Remove destination"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: GALLERY */}
            {activeTab === 'gallery' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <form
                  onSubmit={handleAddGalleryPhoto}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
                >
                  <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
                    Add Gallery Photo
                  </h3>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Photo Caption / Title *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={140}
                      placeholder="Group tour memory at Hampi..."
                      value={galTitle}
                      onChange={(e) => setGalTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category *
                    </label>
                    <select
                      value={galCategory}
                      onChange={(e) => setGalCategory(e.target.value as GalleryCategory)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="Tour memories">Tour memories</option>
                      <option value="Group travel">Group travel</option>
                      <option value="Tourist destinations">Tourist destinations</option>
                      <option value="Transportation">Transportation</option>
                      <option value="Customer experiences">Customer experiences</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Location *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={galLocation}
                      onChange={(e) => setGalLocation(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Image Source *
                    </label>
                    <select
                      value={galImageUrl}
                      onChange={(e) => setGalImageUrl(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white mb-2"
                    >
                      <option value={GENERATED_IMAGES.heroSouthIndia}>Preset: Munnar & Coorg Hills</option>
                      <option value={GENERATED_IMAGES.mysuruPalace}>Preset: Mysuru Royal Palace</option>
                      <option value={GENERATED_IMAGES.hampiHeritage}>Preset: Hampi Stone Chariot</option>
                      <option value={GENERATED_IMAGES.chikkamagaluruHills}>Preset: Chikkamagaluru Tour Transport</option>
                      <option value={GENERATED_IMAGES.gokarnaCoast}>Preset: Gokarna Beach Coast</option>
                      <option value={GENERATED_IMAGES.maduraiRameshwaram}>Preset: Madurai & Rameshwaram</option>
                    </select>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={galImageUrl}
                        onChange={(e) => setGalImageUrl(e.target.value)}
                        className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                      <label className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleImageFileUpload(f, 'gallery', setGalImageUrl);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Add Photo to Gallery
                  </button>
                </form>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {gallery.map((g) => (
                    <div
                      key={g.id}
                      className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <ResilientImage
                          src={g.imageUrl}
                          alt={g.title}
                          className="w-16 h-14 rounded-lg object-cover shrink-0"
                        />
                        <div>
                          <div className="text-xs text-sky-700 font-medium">{g.category}</div>
                          <h4 className="text-sm font-bold text-slate-900 line-clamp-1">{g.title}</h4>
                          <div className="text-xs text-slate-500">{g.location}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteGalleryPhoto(g.id)}
                        className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 5: TESTIMONIALS */}
            {activeTab === 'testimonials' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <form
                  onSubmit={handleAddTestimonial}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
                >
                  <h3 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-3">
                    Add Customer Testimonial
                  </h3>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      placeholder="Verified Customer Name"
                      value={testName}
                      onChange={(e) => setTestName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        City / Location *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={testLocation}
                        onChange={(e) => setTestLocation(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Star Rating (1–5) *
                      </label>
                      <select
                        value={testRating}
                        onChange={(e) => setTestRating(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                      >
                        <option value={5}>5 Stars</option>
                        <option value={4}>4 Stars</option>
                        <option value={3}>3 Stars</option>
                        <option value={2}>2 Stars</option>
                        <option value={1}>1 Star</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Package / Trip Taken *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={testPackage}
                      onChange={(e) => setTestPackage(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Customer Review *
                    </label>
                    <textarea
                      rows={3}
                      required
                      maxLength={800}
                      placeholder="Enter authentic feedback from the customer..."
                      value={testComment}
                      onChange={(e) => setTestComment(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={testIsSample}
                      onChange={(e) => setTestIsSample(e.target.checked)}
                    />
                    <span>Mark as Sample Preview Content (uncheck for real verified reviews)</span>
                  </label>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Publish Testimonial
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-4">
                  {testimonials.map((t) => (
                    <div
                      key={t.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-bold text-slate-900 text-sm">{t.customerName}</span>
                          <span>·</span>
                          <span>{t.location}</span>
                          <span>·</span>
                          <span className="text-amber-600 font-semibold">{t.rating} / 5 Stars</span>
                          {t.isSample && (
                            <>
                              <span>·</span>
                              <span className="text-sky-700 font-medium">Sample Content</span>
                            </>
                          )}
                        </div>
                        <div className="text-xs font-medium text-slate-600">{t.tripPackage}</div>
                        <p className="text-sm text-slate-700 leading-relaxed">{t.comment}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteTestimonial(t.id)}
                        className="p-2 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 6: CONTACT & WHATSAPP SETTINGS */}
            {activeTab === 'settings' && (
              <form
                onSubmit={handleSaveSettings}
                className="max-w-3xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
              >
                <div className="border-b border-slate-200 pb-4">
                  <h3 className="text-lg font-bold text-slate-900">
                    Agency Contact & WhatsApp Configuration
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Updates made here immediately reflect across the Contact section, Footer, and all
                    WhatsApp booking links.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Agency Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={settingsForm.agencyName}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, agencyName: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tagline *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={settingsForm.tagline}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, tagline: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      WhatsApp Booking Number (with country code, e.g. 919035307947) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={30}
                      value={settingsForm.whatsapp}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, whatsapp: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Display Contact Number *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={30}
                      value={settingsForm.phone}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, phone: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 font-mono-tabular"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      maxLength={150}
                      value={settingsForm.email}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, email: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Office Address / Location *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={settingsForm.location}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, location: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Google Maps Location Query *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={settingsForm.mapQuery}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, mapQuery: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Instagram URL *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={300}
                      value={settingsForm.instagram}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, instagram: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Facebook URL *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={300}
                      value={settingsForm.facebook}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, facebook: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Contact & WhatsApp Settings</span>
                </button>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
