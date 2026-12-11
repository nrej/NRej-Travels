import React, { useState } from 'react';
import { Compass } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
  fallbackSubtitle,
}) => {
  const [hasError, setHasError] = useState(false);

  if (hasError || !src) {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-slate-950 via-sky-950 to-slate-900 flex flex-col items-center justify-center p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <svg
          className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
          viewBox="0 0 400 300"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M0 240L95 145L170 210L275 100L400 230V300H0V240Z"
            fill="url(#paint0_linear)"
          />
          <circle cx="310" cy="70" r="28" fill="#F59E0B" fillOpacity="0.5" />
          <defs>
            <linearGradient
              id="paint0_linear"
              x1="200"
              y1="100"
              x2="200"
              y2="300"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#0F172A" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
        <Compass className="w-8 h-8 text-amber-400 mb-2 relative z-10" />
        <span className="text-sm font-semibold text-white relative z-10">
          {fallbackTitle || alt}
        </span>
        {fallbackSubtitle && (
          <span className="text-xs text-sky-200/80 mt-1 relative z-10">
            {fallbackSubtitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setHasError(true)}
      className={className}
    />
  );
};
