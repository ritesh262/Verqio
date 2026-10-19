'use client';

import React, { useState } from 'react';

export interface ProductVideoProps {
  src: string;
  poster?: string;
  preload?: 'auto' | 'metadata' | 'none';
  isComingSoon?: boolean;
}

/**
 * Reusable Product Video Component
 * Renders an autoplaying, looping, muted product workflow video embedded
 * in a premium SaaS frame with a minimal "Product preview" fallback.
 */
export default function ProductVideo({
  src,
  poster,
  preload = 'metadata',
  isComingSoon = false,
}: ProductVideoProps) {
  const [hasError, setHasError] = useState(false);

  return (
    <div className="product-video-wrapper">
      <div className="product-video-frame">
        {!hasError && src ? (
          <video
            autoPlay
            muted
            loop
            playsInline
            preload={preload}
            poster={poster}
            onError={() => setHasError(true)}
            className="product-video-element"
            aria-label={isComingSoon ? 'Verqio Files Preview' : 'Verqio Product Preview'}
          >
            <source src={src} type="video/mp4" onError={() => setHasError(true)} />
          </video>
        ) : (
          <div className="product-video-fallback">
            <span className={`product-video-fallback-label ${isComingSoon ? 'coming-soon' : ''}`}>
              {isComingSoon ? 'COMING SOON' : 'Product preview'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
