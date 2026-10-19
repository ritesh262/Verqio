import React from 'react';
import Image from 'next/image';

interface WordmarkProps {
  className?: string;
  style?: React.CSSProperties;
  height?: number;
}

export function VerqioWordmark({ className = '', style, height = 24 }: WordmarkProps) {
  // Master asset aspect ratio: 742w x 240h (ratio: 3.0917)
  const width = Math.round(height * (742 / 240));

  return (
    <Image
      src="/verqio-logo.png"
      alt="Verqio"
      width={width}
      height={height}
      className={`verqio-wordmark-img ${className}`}
      style={{
        height: `${height}px`,
        width: 'auto',
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
        ...style,
      }}
      priority
    />
  );
}

interface LogoProps {
  size?: number;
  className?: string;
  showWordmark?: boolean;
  style?: React.CSSProperties;
}

export function Logo({
  size = 24,
  className = '',
  style,
}: LogoProps) {
  // Master wordmark asset aspect ratio: 742w x 240h (ratio: 3.0917)
  const height = size;
  const width = Math.round(size * (742 / 240));

  return (
    <span
      className={`verqio-logo-container ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        userSelect: 'none',
        ...style,
      }}
    >
      <Image
        src="/verqio-logo.png"
        alt="Verqio"
        width={width}
        height={height}
        style={{
          height: `${height}px`,
          width: 'auto',
          objectFit: 'contain',
          display: 'block',
          flexShrink: 0,
        }}
        priority
      />
    </span>
  );
}

interface IconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

export function VerqioIcon({ size = 36, className = '', style }: IconProps) {
  return (
    <Image
      src="/verqio-icon.png"
      alt="Verqio"
      width={size}
      height={size}
      className={`verqio-icon-img ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
        borderRadius: '6px',
        ...style,
      }}
      priority
    />
  );
}
