import React, { useId } from 'react';

interface BrandLogoProps {
  variant?: 'full' | 'mark';
  theme?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-8 w-8', text: 'text-base', tagline: 'text-[10px]' },
  md: { box: 'h-9 w-9', text: 'text-lg', tagline: 'text-[10.5px]' },
  lg: { box: 'h-11 w-11', text: 'text-2xl', tagline: 'text-xs' },
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'full',
  theme = 'dark',
  size = 'md',
  showTagline = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const dims = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={`${dims.box} shrink-0 drop-shadow-md`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`ftBg-${uid}`} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#091122" />
            <stop offset="100%" stopColor="#142547" />
          </linearGradient>
          <linearGradient id={`ftBorder-${uid}`} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="55%" stopColor="#06B6D4" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
          <linearGradient id={`ftPrism-${uid}`} x1="16" y1="16" x2="48" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#ftBg-${uid})`} />
        <rect
          x="2.75"
          y="2.75"
          width="58.5"
          height="58.5"
          rx="15.25"
          stroke={`url(#ftBorder-${uid})`}
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
        <path
          d="M18 47V21C18 18.2386 20.2386 16 23 16H46L41.5 23.5H26V29.5H39.5L35 36.5H26V47H18Z"
          fill={`url(#ftPrism-${uid})`}
        />
        <path
          d="M31 44.5L39.5 36L43.5 39.5L50 30.5"
          stroke="#818CF8"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="30.5" r="2.8" fill="#34D399" />
      </svg>

      {variant === 'full' && (
        <div className="leading-tight">
          <div className={`font-extrabold tracking-tight ${dims.text} ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
            Fin<span className={theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600'}>Track</span>
          </div>
          {showTagline && (
            <p className={`font-medium tracking-wide ${dims.tagline} ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
              Wealth &amp; AI Intelligence
            </p>
          )}
        </div>
      )}
    </div>
  );
};
