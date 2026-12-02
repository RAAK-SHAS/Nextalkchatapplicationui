import React from 'react';
import { motion } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type ButtonProps = Omit<React.ComponentProps<typeof motion.button>, 'ref'> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'icon' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', children, ...props }, ref) => {
    const baseStyles = "inline-flex items-center justify-center rounded-xl font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4B6CB7] disabled:pointer-events-none disabled:opacity-50";
    
    const variants = {
      primary: "bg-[#4B6CB7] text-white hover:brightness-110 shadow-sm",
      secondary: "border border-[#4B6CB7] text-[#4B6CB7] hover:bg-[#4B6CB7]/10",
      outline: "border border-[#3A3A3A] bg-transparent text-[#B0B0B0] hover:bg-[#2A2A2A] hover:text-white",
      icon: "text-[#B0B0B0] hover:text-white hover:bg-[#2A2A2A]",
      danger: "bg-[#E74C3C] text-white hover:brightness-110",
    };

    const sizes = {
      sm: "h-8 px-3 text-xs",
      md: "h-10 px-4 py-2 text-sm",
      lg: "h-12 px-8 text-base",
      icon: "h-10 w-10",
    };

    return (
      <motion.button
        ref={ref}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {children}
      </motion.button>
    );
  }
);
Button.displayName = "Button";
