import React from 'react';
import { Check, Calendar, MapPin, MessageCircle, ShieldCheck, Utensils, X } from 'lucide-react';
import { TravelPackage } from '../types';
import { ResilientImage } from './ResilientImage';
import { buildPackageWhatsAppMessage, buildWhatsAppUrl } from '../lib/whatsapp';

interface PackageDetailModalProps {
  pkg: TravelPackage | null;
  whatsappNumber: string;
  onClose: () => void;
  onSelectForBooking: (pkg: TravelPackage) => void;
}

export const PackageDetailModal: React.FC<PackageDetailModalProps> = ({
  pkg,
  whatsappNumber,
  onClose,
  onSelectForBooking,
}) => {
  if (!pkg) return null;

  const whatsappUrl = buildWhatsAppUrl(whatsappNumber, buildPackageWhatsAppMessage(pkg));

  const isPosterImage = pkg.imageUrl.includes('Nammura_Pravasa');

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-package-title"
    >
      <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-2xl max-w-2xl w-full overflow-hidden shadow-xl max-h-[92vh] sm:max-h-none overflow-y-auto sm:my-8">
        <div
          className={`relative w-full ${
            isPosterImage ? 'h-80 sm:h-96 bg-slate-900' : 'h-56 sm:h-72'
          }`}
        >
          <ResilientImage
            src={pkg.imageUrl}
            alt={pkg.title}
            fallbackTitle={pkg.title}
            fallbackSubtitle={pkg.duration}
            className={`w-full h-full ${isPosterImage ? 'object-contain' : 'object-cover'}`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close package details"
            className="absolute top-4 right-4 w-11 h-11 rounded-lg bg-slate-950/75 text-white hover:bg-slate-950 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-6 sm:right-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-amber-300 tracking-wide">
                {pkg.duration} · All-Inclusive Tour Package
              </p>
              <h3
                id="modal-package-title"
                className="text-xl sm:text-3xl font-bold text-white mt-1"
              >
                {pkg.title}
              </h3>
            </div>
            <div className="bg-slate-950/85 border border-white/15 rounded-xl px-3.5 py-2 sm:px-4 sm:py-2.5 text-right">
              <div className="text-xl sm:text-2xl font-bold text-amber-400 font-mono-tabular">
                ₹{pkg.price.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] sm:text-xs text-slate-300">per person</div>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-8 space-y-6">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 mb-2">Package Overview</h4>
            <p className="text-sm text-slate-600 leading-relaxed">{pkg.description}</p>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h4 className="text-sm font-semibold text-slate-900 mb-3">
              What’s Included in ₹{pkg.price.toLocaleString('en-IN')} per person
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {pkg.includes.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5"
                >
                  <Check className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <span className="text-sm font-medium text-slate-800">{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-600">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-900 block">Featured Circuits</span>
                <span>{pkg.highlights}</span>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Utensils className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-900 block">
                  Departure & Care from Kotturu
                </span>
                <span>
                  Coordinated group & family departures with hygienic food, travel, and verified stays.
                </span>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-lg border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Book via WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => {
                onSelectForBooking(pkg);
                onClose();
              }}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-lg bg-slate-950 text-white hover:bg-sky-700 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>Complete Booking Inquiry</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
