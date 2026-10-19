'use client';

import React from 'react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
  maxCharacters?: number;
  maxChars?: number;
  showCharCount?: boolean;
  currentLength?: number;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, helperText, error, maxCharacters, maxChars, showCharCount, currentLength, id, className = '', disabled, value, ...props }, ref) => {
    const textareaId = id || (label ? `ds-textarea-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
    const limit = maxCharacters || maxChars;
    const count = currentLength !== undefined ? currentLength : typeof value === 'string' ? value.length : 0;
    const isOverLimit = limit ? count > limit : false;

    return (
      <div className={`ds-form-group ${error || isOverLimit ? 'ds-form-has-error' : ''} ${disabled ? 'ds-form-disabled' : ''}`}>
        <div className="ds-form-label-row">
          {label && (
            <label htmlFor={textareaId} className="ds-form-label">
              {label}
              {props.required && <span className="ds-form-required">*</span>}
            </label>
          )}
          {limit && (
            <div className="ds-char-counter-group">
              <span className="ds-char-counter-divider" aria-hidden="true" />
              <span className={`ds-form-counter ${isOverLimit ? 'ds-form-counter-overflow' : ''}`}>
                {count} / {limit}
              </span>
            </div>
          )}
        </div>
        <textarea
          ref={ref}
          id={textareaId}
          className={`ds-textarea ${className}`.trim()}
          disabled={disabled}
          value={value}
          aria-invalid={!!error || isOverLimit}
          aria-describedby={error ? `${textareaId}-error` : helperText ? `${textareaId}-helper` : undefined}
          {...props}
        />
        {error && (
          <p id={`${textareaId}-error`} className="ds-form-error" role="alert">
            {error}
          </p>
        )}
        {!error && helperText && (
          <p id={`${textareaId}-helper`} className="ds-form-helper">
            {helperText}
          </p>
        )}
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
