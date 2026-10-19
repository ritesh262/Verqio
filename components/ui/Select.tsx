'use client';

import React from 'react';

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helperText?: string;
  error?: string;
  options?: SelectOption[];
  children?: React.ReactNode;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, helperText, error, options, children, id, className = '', disabled, ...props }, ref) => {
    const selectId = id || (label ? `ds-select-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

    return (
      <div className={`ds-form-group ${error ? 'ds-form-has-error' : ''} ${disabled ? 'ds-form-disabled' : ''}`}>
        {label && (
          <label htmlFor={selectId} className="ds-form-label">
            {label}
            {props.required && <span className="ds-form-required">*</span>}
          </label>
        )}
        <div className="ds-select-wrapper">
          <select
            ref={ref}
            id={selectId}
            className={`ds-select ${className}`.trim()}
            disabled={disabled}
            aria-invalid={!!error}
            aria-describedby={error ? `${selectId}-error` : helperText ? `${selectId}-helper` : undefined}
            {...props}
          >
            {options
              ? options.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label}
                  </option>
                ))
              : children}
          </select>
          <span className="ds-select-arrow" aria-hidden="true">
            ▾
          </span>
        </div>
        {error && (
          <p id={`${selectId}-error`} className="ds-form-error" role="alert">
            {error}
          </p>
        )}
        {!error && helperText && (
          <p id={`${selectId}-helper`} className="ds-form-helper">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Select.displayName = 'Select';
