'use client';

import React, { useRef } from 'react';
import { Calendar } from 'lucide-react';
import { getTodayDateString } from '@/lib/date';

export interface DateInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  helperText?: string;
  error?: string;
  allowPastDates?: boolean;
}

/**
 * Universal Dark-Themed Date Input for Verqio.
 * - Enforces dark theme styling with emerald accents.
 * - Opens the native calendar picker on click anywhere on the input container.
 * - Defaults min date to today unless `allowPastDates={true}` is explicitly specified.
 */
export const DateInput = React.forwardRef<HTMLInputElement, DateInputProps>(
  ({ label, helperText, error, allowPastDates = false, id, className = '', disabled, min, onClick, ...props }, forwardedRef) => {
    const internalRef = useRef<HTMLInputElement>(null);
    const inputRef = (forwardedRef as React.RefObject<HTMLInputElement>) || internalRef;
    const inputId = id || (label ? `ds-date-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
    const minDate = min !== undefined ? min : allowPastDates ? undefined : getTodayDateString();

    const handleClick = (e: React.MouseEvent<HTMLInputElement>) => {
      try {
        if (typeof (e.currentTarget as any).showPicker === 'function') {
          (e.currentTarget as any).showPicker();
        }
      } catch {
        // Fallback for browsers that don't allow showPicker or when already open
      }
      if (onClick) {
        onClick(e);
      }
    };

    return (
      <div className={`ds-form-group ${error ? 'ds-form-has-error' : ''} ${disabled ? 'ds-form-disabled' : ''}`}>
        {label && (
          <label htmlFor={inputId} className="ds-form-label">
            {label}
            {props.required && <span className="ds-form-required">*</span>}
          </label>
        )}
        <div
          className="ds-input-wrapper date-input-wrapper"
          style={{ position: 'relative', width: '100%', cursor: disabled ? 'not-allowed' : 'pointer' }}
          onClick={() => {
            if (!disabled && inputRef && 'current' in inputRef && inputRef.current) {
              try {
                if (typeof (inputRef.current as any).showPicker === 'function') {
                  (inputRef.current as any).showPicker();
                }
              } catch {
                // Fallback
              }
            }
          }}
        >
          <input
            ref={inputRef}
            id={inputId}
            type="date"
            min={minDate}
            className={`ds-input ds-date-input ${className}`.trim()}
            disabled={disabled}
            onClick={handleClick}
            style={{
              colorScheme: 'dark',
              cursor: disabled ? 'not-allowed' : 'pointer',
              ...props.style,
            }}
            aria-invalid={!!error}
            aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined}
            {...props}
          />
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

DateInput.displayName = 'DateInput';
