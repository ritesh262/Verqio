'use client';

import React, { useEffect } from 'react';

interface PageTitleProps {
  title: string;
}

export function PageTitle({ title }: PageTitleProps) {
  const fullTitle = title.includes('| Verqio') ? title : `${title} | Verqio`;

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = fullTitle;
    }
  }, [fullTitle]);

  return <title>{fullTitle}</title>;
}

export default PageTitle;
