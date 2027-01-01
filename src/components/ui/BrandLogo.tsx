import React, { useState } from 'react';

interface BrandLogoProps {
  compact?: boolean;
  className?: string;
  showSubtext?: boolean;
}

export function BrandLogo({ compact = false, className = '', showSubtext = true }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
      {!imgFailed ? (
        <img
          src="/logo.png"
          alt="Legendary One Logo"
          onError={() => setImgFailed(true)}
          className="h-8 w-8 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
        />
      ) : (
        <svg viewBox="0 0 64 64" className="h-8 w-8 shrink-0 rounded-lg" aria-label="LEO PaintMix Logo">
          <rect width="64" height="64" rx="14" fill="#3730a3" />
          <rect x="12" y="14" width="12" height="36" rx="4" fill="#ffffff" transform="rotate(-12 18 32)" />
          <rect x="26" y="14" width="12" height="36" rx="4" fill="#c2593f" />
          <rect x="40" y="14" width="12" height="36" rx="4" fill="#d99126" transform="rotate(12 46 32)" />
        </svg>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="font-bold text-slate-900 dark:text-white text-sm tracking-tight truncate">
            LEO PaintMix
          </div>
          {showSubtext && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Legendary One
            </div>
          )}
        </div>
      )}
    </div>
  );
}
