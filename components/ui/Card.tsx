'use client';

import React from 'react';

export type CardSurface = 'surface' | 'elevated' | 'inner';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: CardSurface;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  bordered?: boolean;
  interactive?: boolean;
  children: React.ReactNode;
}

export function Card({
  surface = 'surface',
  padding = 'md',
  bordered = true,
  interactive = false,
  className = '',
  children,
  ...props
}: CardProps) {
  const surfaceClass = `ds-card-${surface}`;
  const paddingClass = `ds-card-p-${padding}`;
  const borderClass = bordered ? 'ds-card-bordered' : '';
  const interactiveClass = interactive ? 'ds-card-interactive' : '';

  return (
    <div
      className={`ds-card ${surfaceClass} ${paddingClass} ${borderClass} ${interactiveClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className = '',
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`ds-card-header ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function CardBody({
  className = '',
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`ds-card-body ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className = '',
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`ds-card-footer ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}
