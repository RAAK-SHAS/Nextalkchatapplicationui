import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { AnimatedAvatarFallback } from './AnimatedAvatarFallback';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface AvatarProps {
  src?: string;
  name?: string;
  alt?: string;
  fallback?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  status?: 'online' | 'offline';
  className?: string;
}

export const Avatar: React.FC<AvatarProps> = ({ 
  src, 
  name,
  alt = "User", 
  fallback = "U", 
  size = 'md', 
  status,
  className 
}) => {
  const sizeClasses = {
    sm: "h-6 w-6 text-[10px]",   // 24px
    md: "h-8 w-8 text-xs",       // 32px
    lg: "h-10 w-10 text-sm",     // 40px
    xl: "h-12 w-12 text-base",   // 48px
  };

  const statusSizeClasses = {
    sm: "h-1.5 w-1.5",
    md: "h-2 w-2",
    lg: "h-2.5 w-2.5",
    xl: "h-3 w-3",
  };

  const statusColor = status === 'online' ? "bg-[#2ECC71]" : "bg-[#7F8C8D]";

  return (
    <div className={cn("relative inline-block", className)}>
      <div className={cn(
        "relative flex shrink-0 overflow-hidden rounded-full bg-[#2A2A2A] items-center justify-center text-[#B0B0B0] font-medium", 
        sizeClasses[size]
      )}>
        {src ? (
          <img className="aspect-square h-full w-full object-cover" src={src} alt={alt} />
        ) : name ? (
          <AnimatedAvatarFallback name={name} size={size} />
        ) : (
          <span>{fallback}</span>
        )}
      </div>
      {status && (
        <span className={cn(
          "absolute bottom-0 right-0 rounded-full ring-2 ring-[#121212] transition-colors duration-300",
          statusSizeClasses[size],
          statusColor
        )} />
      )}
    </div>
  );
};
