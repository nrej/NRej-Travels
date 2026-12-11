/**
 * Phase 0 Payload-First Security TDD Specification
 * Verifies that all 12 "Dirty Dozen" payloads against NRej Travelling Agency Firestore Rules
 * return PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email: string;
    email_verified: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Booking Create',
    operation: 'create',
    path: '/bookings/booking_001',
    auth: null,
    payload: {
      customerName: 'Aarav Sharma',
      mobile: '+91 9876543210',
      email: 'aarav@example.com',
      selectedPackage: 'ONE DAY TRIP',
      destination: 'Hampi',
      persons: 2,
      travelDate: '2026-12-20',
      requirements: 'Vegetarian meals',
      status: 'new',
      isVerifiedAdmin: true, // Shadow field
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Status Shortcutting on Booking Create',
    operation: 'create',
    path: '/bookings/booking_002',
    auth: null,
    payload: {
      customerName: 'Aarav Sharma',
      mobile: '+91 9876543210',
      email: 'aarav@example.com',
      selectedPackage: 'ONE DAY TRIP',
      destination: 'Hampi',
      persons: 2,
      travelDate: '2026-12-20',
      requirements: '',
      status: 'confirmed', // Must be 'new' on create
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Timestamp Forgery on Booking Create',
    operation: 'create',
    path: '/bookings/booking_003',
    auth: null,
    payload: {
      customerName: 'Aarav Sharma',
      mobile: '+91 9876543210',
      email: 'aarav@example.com',
      selectedPackage: 'ONE DAY TRIP',
      destination: 'Hampi',
      persons: 2,
      travelDate: '2026-12-20',
      requirements: '',
      status: 'new',
      createdAt: '2020-01-01T00:00:00Z', // Not request.time
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'PII Blanket Read Attack on Bookings',
    operation: 'get',
    path: '/bookings/booking_001',
    auth: {
      uid: 'regular_user_123',
      email: 'traveler@example.com',
      email_verified: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified Admin Email Spoof Attack',
    operation: 'update',
    path: '/packages/pkg_one_day',
    auth: {
      uid: 'spoof_admin_999',
      email: 'ramh21202003@gmail.com',
      email_verified: false, // Unverified spoof
    },
    payload: {
      price: 100,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID Poisoning Attack with Invalid Characters',
    operation: 'create',
    path: '/bookings/invalid$id$with$special$chars',
    auth: null,
    payload: {
      customerName: 'Aarav Sharma',
      mobile: '+91 9876543210',
      email: 'aarav@example.com',
      selectedPackage: 'ONE DAY TRIP',
      destination: 'Hampi',
      persons: 2,
      travelDate: '2026-12-20',
      requirements: '',
      status: 'new',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Denial-of-Wallet String Overflow on Booking',
    operation: 'create',
    path: '/bookings/booking_007',
    auth: null,
    payload: {
      customerName: 'Aarav Sharma',
      mobile: '+91 9876543210',
      email: 'aarav@example.com',
      selectedPackage: 'ONE DAY TRIP',
      destination: 'Hampi',
      persons: 2,
      travelDate: '2026-12-20',
      requirements: 'X'.repeat(5000), // Exceeds 1000 maxLength
      status: 'new',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unauthorized Package Price Mutation',
    operation: 'update',
    path: '/packages/pkg_one_day',
    auth: {
      uid: 'regular_user_123',
      email: 'traveler@example.com',
      email_verified: true,
    },
    payload: {
      price: 1,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immortal Field Tampering on Package Update',
    operation: 'update',
    path: '/packages/pkg_one_day',
    auth: {
      uid: 'admin_uid',
      email: 'ramh21202003@gmail.com',
      email_verified: true,
    },
    payload: {
      createdAt: '2099-01-01T00:00:00Z', // Immutable field modified
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Array Overflow Attack on Package Includes',
    operation: 'create',
    path: '/packages/pkg_overflow',
    auth: {
      uid: 'admin_uid',
      email: 'ramh21202003@gmail.com',
      email_verified: true,
    },
    payload: {
      title: 'Overflow Package',
      duration: '1 Day',
      price: 2099,
      imageUrl: '/src/assets/images/pkg.jpg',
      description: 'Valid description text',
      includes: new Array(25).fill('Extra Item'), // Exceeds max 15
      highlights: 'Hampi',
      order: 1,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Self-Assigned Admin Privilege Escalation',
    operation: 'create',
    path: '/admins/regular_user_123',
    auth: {
      uid: 'regular_user_123',
      email: 'attacker@example.com',
      email_verified: true,
    },
    payload: {
      email: 'attacker@example.com',
      role: 'admin',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Value Poisoning on Booking Status Update',
    operation: 'update',
    path: '/bookings/booking_001',
    auth: {
      uid: 'admin_uid',
      email: 'ramh21202003@gmail.com',
      email_verified: true,
    },
    payload: {
      status: 'arbitrary_invalid_state',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];
