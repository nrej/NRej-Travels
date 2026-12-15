import {
  AgencySettings,
  Destination,
  GalleryPhoto,
  Testimonial,
  TravelPackage,
} from '../types';

export const OFFICIAL_LOGO_URL = '/assets/aistudio/NRej_Colour_Logo_9f1b710b.jpg';
export const NAMMURA_PRAVASA_POSTER_URL = '/assets/aistudio/Nammura_Pravasa_5a44c191.jpg';
export const NAMMURA_PRAVASA_PACKAGE_ID = 'pkg-nammura-pravasa';

export const GENERATED_IMAGES = {
  heroSouthIndia: '/src/assets/images/hero_south_india_landscape_1796901789336.jpg',
  mysuruPalace: '/src/assets/images/pkg_mysuru_palace_1796901788962.jpg',
  hampiHeritage: '/src/assets/images/pkg_hampi_heritage_1796901790709.jpg',
  gokarnaCoast: '/src/assets/images/pkg_gokarna_coast_1796901807771.jpg',
  chikkamagaluruHills: '/src/assets/images/dest_chikkamagaluru_hills_1796901792314.jpg',
  maduraiRameshwaram: '/src/assets/images/dest_madurai_rameshwaram_1796901792657.jpg',
};

export const AGENCY_GOOGLE_MAPS_URL = 'https://maps.app.goo.gl/PxzrWvVP1CYuCkBS9';

export const DEFAULT_SETTINGS: AgencySettings = {
  agencyName: 'NRej Travelling Agency',
  tagline: 'Your Journey, Our Responsibility!',
  location: 'Kotturu, Vijayanagara District, Karnataka, India',
  phone: '+91 90353 07947',
  whatsapp: '919035307947',
  email: 'nrejtravels@gmail.com',
  instagram: 'https://instagram.com/nrej_travels',
  facebook: 'https://facebook.com/nrejtravellingagency',
  mapQuery: '14.811372,76.1789969 (NRej Travelling Agency)',
};

export const DEFAULT_PACKAGES: TravelPackage[] = [
  {
    id: NAMMURA_PRAVASA_PACKAGE_ID,
    title: 'NAMMURA PRAVASA — ನಮ್ಮೂರ ಪ್ರವಾಸ (Special Package)',
    duration: '2 Days / 1 Night · Special Pilgrimage',
    price: 2599,
    imageUrl: NAMMURA_PRAVASA_POSTER_URL,
    description:
      'Special package crafted for village communities, senior citizens, and families. Enjoy peaceful darshan and safe travel across Dharmasthala, Kukke Subrahmanya, Southadka, Sringeri, and 10+ major sacred temples with a dedicated Kannada Tours Manager and zero hidden charges.',
    includes: [
      'Food (2 Breakfasts, 2 Lunches & 1 Dinner — Home-Style)',
      'Accommodation / Stay (1 Night Clean & Safe)',
      'Travel / Transportation (Safety & Comfortable Bus)',
      'Kannada Tours Manager & Senior Citizen Special Care',
      'Complete All-Inclusive Package · Zero Hidden Charges',
    ],
    highlights:
      'Dharmasthala · Kukke Subrahmanya · Southadka · Sringeri & 10+ Sacred Temples',
    order: 0,
  },
  {
    id: 'pkg-one-day-trip',
    title: 'ONE DAY TRIP (Karnataka)',
    duration: '1 Day Trip · Karnataka Only',
    price: 2099,
    imageUrl: GENERATED_IMAGES.hampiHeritage,
    description:
      'Available exclusively for Karnataka destinations. Experience an expertly coordinated full-day excursion from Kotturu across iconic Karnataka heritage and nature landmarks with Food, Accommodation / Stay, Travel / Transportation, and Entry Tickets all included.',
    includes: [
      'Food',
      'Accommodation / Stay',
      'Travel / Transportation',
      'Entry Tickets',
    ],
    highlights: 'Hampi · Mysuru · Chikkamagaluru · Coorg · Gokarna (Karnataka Only)',
    order: 1,
  },
  {
    id: 'pkg-two-days-trip',
    title: 'TWO DAYS TRIP (Karnataka)',
    duration: '2 Days / 1 Night · Karnataka Only',
    price: 3299,
    imageUrl: GENERATED_IMAGES.mysuruPalace,
    description:
      'Available exclusively for Karnataka destinations. Immerse yourself in a relaxed two-day getaway through Karnataka’s premier hill stations, royal palaces, or coastal retreats with Food, Accommodation / Stay, Travel / Transportation, and Entry Tickets included.',
    includes: [
      'Food',
      'Accommodation / Stay',
      'Travel / Transportation',
      'Entry Tickets',
    ],
    highlights: 'Mysuru & Coorg · Chikkamagaluru Coffee Trails · Hampi & Gokarna (Karnataka Only)',
    order: 2,
  },
  {
    id: 'pkg-three-days-trip',
    title: 'THREE DAYS TRIP (Karnataka)',
    duration: '3 Days / 2 Nights · Karnataka Only',
    price: 4499,
    imageUrl: GENERATED_IMAGES.gokarnaCoast,
    description:
      'Available exclusively for Karnataka destinations. Enjoy a three-day grand Karnataka expedition covering royal heritage, coffee highlands, and golden Arabian Sea beaches with Food, Accommodation / Stay, Travel / Transportation, and Entry Tickets included.',
    includes: [
      'Food',
      'Accommodation / Stay',
      'Travel / Transportation',
      'Entry Tickets',
    ],
    highlights: 'Mysuru, Coorg & Chikkamagaluru · Hampi & Gokarna Grand Circuit (Karnataka Only)',
    order: 3,
  },
  {
    id: 'pkg-three-days-non-karnataka',
    title: 'THREE DAYS TRIP (Kerala & Tamil Nadu)',
    duration: '3 Days / 2 Nights · Kerala & Tamil Nadu Only',
    price: 8499,
    imageUrl: GENERATED_IMAGES.maduraiRameshwaram,
    description:
      'Non-Karnataka tours are available exclusively for Kerala and Tamil Nadu destinations as a 3-Days package at ₹8,499 per person. Includes Food, Accommodation / Stay, Travel / Transportation, and all Entry Tickets.',
    includes: [
      'Food',
      'Accommodation / Stay',
      'Travel / Transportation',
      'Entry Tickets',
    ],
    highlights: 'Kerala & Tamil Nadu Only · Ooty · Kanyakumari · Rameshwaram · Madurai · Munnar',
    order: 4,
  },
];

export function isNonKarnatakaDestination(
  destName: string,
  destinations: Destination[]
): boolean {
  const found = destinations.find(
    (d) => d.name.trim().toLowerCase() === destName.trim().toLowerCase()
  );
  if (found) {
    return found.region.trim().toLowerCase() !== 'karnataka';
  }
  const nonKarnatakaNames = ['ooty', 'kanyakumari', 'rameshwaram', 'madurai', 'munnar'];
  return nonKarnatakaNames.some((n) => destName.toLowerCase().includes(n));
}

export function isNonKarnatakaPackage(pkg: TravelPackage): boolean {
  const titleLower = pkg.title.toLowerCase();
  return (
    pkg.price === 8499 ||
    pkg.id === 'pkg-three-days-non-karnataka' ||
    titleLower.includes('non-karnataka') ||
    titleLower.includes('kerala') ||
    titleLower.includes('tamil nadu')
  );
}

export const DEFAULT_DESTINATIONS: Destination[] = [
  {
    id: 'dest-mysuru',
    name: 'Mysuru',
    region: 'Karnataka',
    tagline: 'Illuminated royal palaces, Chamundi Hills, and timeless Wodeyar heritage.',
    imageUrl: GENERATED_IMAGES.mysuruPalace,
    order: 1,
  },
  {
    id: 'dest-coorg',
    name: 'Coorg',
    region: 'Karnataka',
    tagline: 'Misty Kodagu highlands, aromatic spice plantations, and Abbey Falls.',
    imageUrl: GENERATED_IMAGES.heroSouthIndia,
    order: 2,
  },
  {
    id: 'dest-chikkamagaluru',
    name: 'Chikkamagaluru',
    region: 'Karnataka',
    tagline: 'Mullayanagiri ridge lines and emerald Arabica coffee estates.',
    imageUrl: GENERATED_IMAGES.chikkamagaluruHills,
    order: 3,
  },
  {
    id: 'dest-ooty',
    name: 'Ooty',
    region: 'Tamil Nadu',
    tagline: 'Nilgiri mountain railways, botanical gardens, and pine-fringed lakes.',
    imageUrl: GENERATED_IMAGES.chikkamagaluruHills,
    order: 4,
  },
  {
    id: 'dest-kanyakumari',
    name: 'Kanyakumari',
    region: 'Tamil Nadu',
    tagline: 'Triveni Sangam ocean confluence and Vivekananda Rock Memorial at sunrise.',
    imageUrl: GENERATED_IMAGES.gokarnaCoast,
    order: 5,
  },
  {
    id: 'dest-rameshwaram',
    name: 'Rameshwaram',
    region: 'Tamil Nadu',
    tagline: 'Pamban sea bridge, sacred Ramanathaswamy corridors, and Dhanushkodi coast.',
    imageUrl: GENERATED_IMAGES.maduraiRameshwaram,
    order: 6,
  },
  {
    id: 'dest-madurai',
    name: 'Madurai',
    region: 'Tamil Nadu',
    tagline: 'Towering Meenakshi Amman gopurams and classical Dravidian temple architecture.',
    imageUrl: GENERATED_IMAGES.maduraiRameshwaram,
    order: 7,
  },
  {
    id: 'dest-munnar',
    name: 'Munnar',
    region: 'Kerala',
    tagline: 'Rolling Western Ghats tea valleys, Eravikulam peaks, and cool mountain air.',
    imageUrl: GENERATED_IMAGES.heroSouthIndia,
    order: 8,
  },
  {
    id: 'dest-hampi',
    name: 'Hampi',
    region: 'Karnataka',
    tagline: 'UNESCO Vijayanagara stone chariot, boulder landscapes, and riverside temples.',
    imageUrl: GENERATED_IMAGES.hampiHeritage,
    order: 9,
  },
  {
    id: 'dest-gokarna',
    name: 'Gokarna',
    region: 'Karnataka',
    tagline: 'Golden Arabian Sea coves, Om Beach cliff trails, and serene coastal sunsets.',
    imageUrl: GENERATED_IMAGES.gokarnaCoast,
    order: 10,
  },
  {
    id: 'dest-dharmasthala-sringeri',
    name: 'Dharmasthala & Sringeri',
    region: 'Karnataka',
    tagline: 'Dharmasthala, Kukke Subrahmanya, Southadka, Sringeri, and sacred Malnad temple circuit.',
    imageUrl: GENERATED_IMAGES.maduraiRameshwaram,
    order: 11,
  },
];

export const DEFAULT_GALLERY: GalleryPhoto[] = [
  {
    id: 'gal-1',
    title: 'Golden Hour Over Munnar & Coorg Tea Valleys',
    category: 'Tourist destinations',
    location: 'Munnar & Coorg',
    imageUrl: GENERATED_IMAGES.heroSouthIndia,
    order: 1,
  },
  {
    id: 'gal-2',
    title: 'Evening Illumination at Mysuru Royal Palace',
    category: 'Tour memories',
    location: 'Mysuru, Karnataka',
    imageUrl: GENERATED_IMAGES.mysuruPalace,
    order: 2,
  },
  {
    id: 'gal-3',
    title: 'Hampi Stone Chariot Morning Heritage Walk',
    category: 'Group travel',
    location: 'Hampi, Karnataka',
    imageUrl: GENERATED_IMAGES.hampiHeritage,
    order: 3,
  },
  {
    id: 'gal-4',
    title: 'Premium SUV & Coach Convoy Through Coffee Estates',
    category: 'Transportation',
    location: 'Chikkamagaluru Ghat Road',
    imageUrl: GENERATED_IMAGES.chikkamagaluruHills,
    order: 4,
  },
  {
    id: 'gal-5',
    title: 'Sunrise Coastal Trail Along Gokarna Cliffs',
    category: 'Customer experiences',
    location: 'Gokarna, Karnataka',
    imageUrl: GENERATED_IMAGES.gokarnaCoast,
    order: 5,
  },
  {
    id: 'gal-6',
    title: 'Rameshwaram Pamban Bridge & Temple Corridor View',
    category: 'Tourist destinations',
    location: 'Rameshwaram & Madurai',
    imageUrl: GENERATED_IMAGES.maduraiRameshwaram,
    order: 6,
  },
];

export const DEFAULT_TESTIMONIALS: Testimonial[] = [
  {
    id: 'sample-review-1',
    customerName: 'Rajeshwari Kulkarni',
    location: 'Kotturu, Karnataka',
    tripPackage: 'ONE DAY TRIP — Hampi Heritage Circuit',
    rating: 5,
    comment:
      'We booked a family one-day Hampi trip from Kotturu with NRej Travelling Agency. Pickup was right on time, the vehicle was spotless, tasty food and entry tickets were arranged smoothly, and our elders travelled without any stress.',
    isSample: false,
  },
  {
    id: 'sample-review-2',
    customerName: 'Basavaraj Patil',
    location: 'Hosapete, Vijayanagara',
    tripPackage: 'TWO DAYS TRIP — Mysuru & Coorg',
    rating: 5,
    comment:
      'Fantastic two-day weekend getaway to Mysuru and Coorg with our group of friends. Clean stay, punctual driver, well-planned sightseeing stops, and transparent all-inclusive pricing with zero hidden charges.',
    isSample: false,
  },
  {
    id: 'sample-review-3',
    customerName: 'Manjunath Gowda',
    location: 'Davanagere, Karnataka',
    tripPackage: 'THREE DAYS TRIP — Madurai, Rameshwaram & Kanyakumari',
    rating: 5,
    comment:
      'Our three-day Tamil Nadu temple tour was coordinated wonderfully from start to finish. Comfortable travel, hygienic food, good accommodation, and helpful guidance at every temple stop. Truly lives up to their tagline.',
    isSample: false,
  },
];
