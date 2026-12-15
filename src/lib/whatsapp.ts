import { TravelPackage } from '../types';

export function cleanWhatsAppNumber(rawPhone: string): string {
  const digitsOnly = rawPhone.replace(/[^0-9]/g, '');
  if (!digitsOnly) return '919035307947';
  if (digitsOnly.length === 10) {
    return `91${digitsOnly}`;
  }
  return digitsOnly;
}

export function buildWhatsAppUrl(whatsappNumber: string, message: string): string {
  const cleanPhone = cleanWhatsAppNumber(whatsappNumber);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function buildPackageWhatsAppMessage(pkg: TravelPackage, destination?: string): string {
  const lines = [
    'Hello NRej Travelling Agency (Kotturu, Karnataka),',
    '',
    'I would like to inquire about booking the following travel package:',
    `• Package: ${pkg.title} (${pkg.duration})`,
    `• Price: ₹${pkg.price.toLocaleString('en-IN')} per person`,
    `• Includes: ${pkg.includes.join(', ')}`,
  ];
  if (destination) {
    lines.push(`• Preferred Destination: ${destination}`);
  }
  lines.push('', 'Please share available dates and itinerary details.');
  return lines.join('\n');
}

export function buildBookingInquiryWhatsAppMessage(inquiry: {
  customerName: string;
  mobile: string;
  email: string;
  selectedPackage: string;
  destination: string;
  persons: number;
  travelDate: string;
  requirements: string;
  travelers?: { name: string; age: number; mobile: string }[];
}): string {
  const lines = [
    'Hello NRej Travelling Agency,',
    '',
    'I have submitted a booking inquiry on your website. Here are my trip details:',
    `• Name: ${inquiry.customerName}`,
    `• Mobile: ${inquiry.mobile}`,
    `• Email: ${inquiry.email}`,
    `• Selected Package: ${inquiry.selectedPackage}`,
    `• Travel Destination: ${inquiry.destination}`,
    `• Number of Persons: ${inquiry.persons}`,
    `• Travel Date: ${inquiry.travelDate}`,
  ];
  if (Array.isArray(inquiry.travelers) && inquiry.travelers.length > 0) {
    lines.push('• Traveler Details:');
    inquiry.travelers.forEach((t, idx) => {
      lines.push(`  ${idx + 1}. ${t.name} (Age: ${t.age}) - ${t.mobile}`);
    });
  }
  if (inquiry.requirements.trim()) {
    lines.push(`• Additional Requirements: ${inquiry.requirements.trim()}`);
  }
  lines.push('', 'Please review my inquiry and let me know the next steps.');
  return lines.join('\n');
}
