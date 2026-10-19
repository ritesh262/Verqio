'use client';

import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'outline-danger' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
  children: React.ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  className = '',
  disabled,
  children,
  ...props
}: ButtonProps) {
  const variantClass = `ds-btn-${variant}`;
  const sizeClass = `ds-btn-${size}`;
  const widthClass = fullWidth ? 'ds-btn-full' : '';
  const loadingClass = isLoading ? 'ds-btn-loading' : '';

  return (
    <button
      type="button"
      className={`ds-btn ${variantClass} ${sizeClass} ${widthClass} ${loadingClass} ${className}`.trim()}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <svg
          className="ds-btn-spinner"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
        </svg>
      )}
      {!isLoading && leftIcon && <span className="ds-btn-icon ds-btn-icon-left">{leftIcon}</span>}
      <span className="ds-btn-label">{children}</span>
      {!isLoading && rightIcon && <span className="ds-btn-icon ds-btn-icon-right">{rightIcon}</span>}
    </button>
  );
}
