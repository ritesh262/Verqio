'use client';

import React from 'react';

export interface SkeletonProps {
  variant?: 'text' | 'rect' | 'circle' | 'pill';
  width?: string | number;
  height?: string | number;
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
}

export function Skeleton({
  variant = 'rect',
  width,
  height,
  className = '',
  style,
  'aria-label': ariaLabel,
}: SkeletonProps) {
  const variantClass =
    variant === 'text'
      ? 'ds-skeleton-text'
      : variant === 'circle'
      ? 'ds-skeleton-circle'
      : variant === 'pill'
      ? 'ds-skeleton-pill'
      : 'ds-skeleton-rect';

  const inlineStyles: React.CSSProperties = {
    ...style,
  };

  if (width !== undefined) {
    inlineStyles.width = typeof width === 'number' ? `${width}px` : width;
  }
  if (height !== undefined) {
    inlineStyles.height = typeof height === 'number' ? `${height}px` : height;
  }

  return (
    <span
      className={`ds-skeleton ${variantClass} ${className}`.trim()}
      style={inlineStyles}
      aria-hidden={!ariaLabel}
      aria-label={ariaLabel}
    />
  );
}

export default Skeleton;
