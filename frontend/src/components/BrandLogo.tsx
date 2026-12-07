import React from 'react';

interface BrandLogoProps {
  variant?: 'full' | 'mark';
  theme?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-7 w-7', text: 'text-[16px]' },
  md: { box: 'h-8 w-8', text: 'text-[18px]' },
  lg: { box: 'h-9 w-9', text: 'text-[22px]' },
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'full',
  theme = 'light',
  size = 'md',
  className = '',
}) => {
  const dims = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={`${dims.box} shrink-0`}
        aria-hidden="true"
      >
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#14532D" />
        <rect x="18" y="16" width="28" height="7" rx="2" fill="#FAF9F6" />
        <rect x="18" y="28" width="21" height="7" rx="2" fill="#FAF9F6" />
        <rect x="18" y="16" width="7.5" height="32" rx="2" fill="#FAF9F6" />
      </svg>

      {variant === 'full' && (
        <span
          className={`font-bold tracking-tight ${dims.text} ${
            theme === 'dark' ? 'text-[#FAF9F6]' : 'text-[#18181B] dark:text-[#FAF9F6]'
          }`}
        >
          FinTrack
        </span>
      )}
    </div>
  );
};
