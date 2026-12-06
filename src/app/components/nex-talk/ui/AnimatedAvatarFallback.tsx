import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

interface AnimatedAvatarFallbackProps {
  name: string;
  size: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const AnimatedAvatarFallback: React.FC<AnimatedAvatarFallbackProps> = ({
  name,
  size,
  className,
}) => {
  const trimmedName = name.trim();
  const initial = trimmedName ? Array.from(trimmedName.normalize())[0] : '?';

  // Determine border width based on size
  const borderWidthClass = {
    sm: 'inset-[2px]',
    md: 'inset-[2px]',
    lg: 'inset-[3px]',
    xl: 'inset-[3px]',
  };
  
  // Font sizes for the letter
  const fontSizeClass = {
    sm: 'text-[10px]',
    md: 'text-xs',
    lg: 'text-sm',
    xl: 'text-xl', // Made xl a bit bigger for better visibility
  };

  return (
    <div className={cn("relative overflow-hidden rounded-full flex items-center justify-center w-full h-full bg-[#111]", className)}>
      {/* Spinning Gradient Background */}
      <div 
        className="absolute inset-[-50%] w-[200%] h-[200%] animate-spin bg-[conic-gradient(#22d3ee,#6366f1,#ec4899,#f97316,#eab308,#22c55e,#22d3ee)]" 
        style={{ animationDuration: '1.5s' }}
      />
      
      {/* Inner Mask (The "hole" that creates the border effect) */}
      <div className={cn(
        "absolute rounded-full bg-[#2A2A2A] z-10 flex items-center justify-center text-white font-bold",
        borderWidthClass[size],
        fontSizeClass[size]
      )}>
        <span className="drop-shadow-[0_0_10px_rgba(255,255,255,0.8)]">
            {initial}
        </span>
      </div>
    </div>
  );
};
