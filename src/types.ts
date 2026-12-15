export interface TravelPackage {
  id: string;
  title: string;
  duration: string;
  price: number;
  imageUrl: string;
  description: string;
  includes: string[];
  highlights: string;
  order: number;
}

export interface Destination {
  id: string;
  name: string;
  region: string;
  tagline: string;
  imageUrl: string;
  order: number;
}

export type GalleryCategory =
  | 'Tour memories'
  | 'Group travel'
  | 'Tourist destinations'
  | 'Transportation'
  | 'Customer experiences';

export interface GalleryPhoto {
  id: string;
  title: string;
  category: GalleryCategory;
  location: string;
  imageUrl: string;
  order: number;
}

export interface Testimonial {
  id: string;
  customerName: string;
  location: string;
  tripPackage: string;
  rating: number;
  comment: string;
  isSample: boolean;
}

export type BookingStatus = 'new' | 'contacted' | 'confirmed' | 'completed' | 'cancelled';

export interface TravelerDetail {
  name: string;
  age: number;
  mobile: string;
}

export interface BookingInquiry {
  id: string;
  customerName: string;
  mobile: string;
  email: string;
  selectedPackage: string;
  destination: string;
  persons: number;
  travelDate: string;
  requirements: string;
  travelers?: TravelerDetail[];
  status: BookingStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AgencySettings {
  agencyName: string;
  tagline: string;
  location: string;
  phone: string;
  whatsapp: string;
  email: string;
  instagram: string;
  facebook: string;
  mapQuery: string;
}

export interface SavedBillRecord {
  id: string;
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
  totalAmount: number;
  advancePaid: number;
  balanceDue: number;
  paymentMode: 'UPI / GPay / PhonePe' | 'Cash' | 'Bank Transfer / NEFT' | 'Card';
  paymentStatus: 'Paid in Full' | 'Advance Paid' | 'Payment Due';
  includes: string[];
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

