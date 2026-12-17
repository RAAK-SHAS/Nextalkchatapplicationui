import React from 'react';

interface LogoProps {
  size?: 'sm' | 'lg';
  tagline?: boolean;
}

/** Animated NexTalk emblem + wordmark. */
export const Logo: React.FC<LogoProps> = ({ size = 'sm', tagline = false }) => {
  const big = size === 'lg';
  return (
    <div className={`flex items-center ${big ? 'gap-3' : 'gap-2 sm:gap-3'}`} aria-label="NexTalk">
      <div className={`shrink-0 ${big ? 'h-[60px] w-[60px]' : 'h-10 w-10 sm:h-[46px] sm:w-[46px]'}`}>
        <div className={`nt-mark ${big ? '' : 'origin-top-left scale-[.67] sm:scale-[.77]'}`}>
          <div className="nt-aura" />
          <div className="nt-ring" />
          <div className="nt-core">
            <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id={`nt-pg-${size}`} x1="6" y1="5" x2="20" y2="21" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#22d3ee" />
                  <stop offset=".55" stopColor="#818cf8" />
                  <stop offset="1" stopColor="#ec4899" />
                </linearGradient>
              </defs>
              <path d="M6.5 20.5V5.5L19.5 20.5V5.5" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <path className="nt-pulse" d="M6.5 5.5L19.5 20.5" stroke={`url(#nt-pg-${size})`} strokeWidth="3.2" strokeLinecap="round" />
            </svg>
          </div>
          <div className="nt-tail" />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className={`flex items-center font-extrabold leading-none tracking-[-0.04em] ${big ? 'text-[31px]' : 'text-[20px] sm:text-[24px]'}`}>
          <span>Nex</span>
          <span className="nt-talk">Talk</span>
          {big && (
            <span className="ml-2 inline-flex h-[15px] items-end gap-[3px]" aria-hidden="true">
              <span className="nt-bar" style={{ height: 7, background: '#22d3ee' }} />
              <span className="nt-bar" style={{ height: 14, background: '#6366f1', animationDelay: '.2s' }} />
              <span className="nt-bar" style={{ height: 9, background: '#a855f7', animationDelay: '.4s' }} />
            </span>
          )}
        </div>
        {tagline && (
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#A0A0AD]">
            <span className="nt-dot" />
            Anonymous Live
          </div>
        )}
      </div>
    </div>
  );
};
