'use client';

import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, helperText, error, leftIcon, rightIcon, id, className = '', disabled, ...props }, ref) => {
    const inputId = id || (label ? `ds-input-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

    return (
      <div className={`ds-form-group ${error ? 'ds-form-has-error' : ''} ${disabled ? 'ds-form-disabled' : ''}`}>
        {label && (
          <label htmlFor={inputId} className="ds-form-label">
            {label}
            {props.required && <span className="ds-form-required">*</span>}
          </label>
        )}
        <div className="ds-input-wrapper">
          {leftIcon && <span className="ds-input-icon ds-input-icon-left">{leftIcon}</span>}
          <input
            ref={ref}
            id={inputId}
            className={`ds-input ${leftIcon ? 'ds-input-with-left-icon' : ''} ${rightIcon ? 'ds-input-with-right-icon' : ''} ${className}`.trim()}
            disabled={disabled}
            aria-invalid={!!error}
            aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined}
            {...props}
          />
          {rightIcon && <span className="ds-input-icon ds-input-icon-right">{rightIcon}</span>}
        </div>
        {error && (
          <p id={`${inputId}-error`} className="ds-form-error" role="alert">
            {error}
          </p>
        )}
        {!error && helperText && (
          <p id={`${inputId}-helper`} className="ds-form-helper">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
