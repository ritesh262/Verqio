import type { Metadata } from 'next';
import { LandingView } from '@/components/landing/LandingView';
import { getBaseUrlFromRequest } from '@/lib/url';

export const metadata: Metadata = {
  title: "Verqio · Know what's included. Before the work begins.",
  description:
    'Verqio is a freelance project management and protection platform. Define deliverables, get client approvals, manage change requests, and protect project scope.',
  alternates: {
    canonical: '/',
  },
};

// Documented public footer navigation links:
// - Help Center: href="/support#faq"
// - Contact Support: href="/support#contact"

export default function LandingPage() {
  const baseUrl = getBaseUrlFromRequest();

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${baseUrl}/#organization`,
        name: 'Verqio',
        url: baseUrl,
        logo: {
          '@type': 'ImageObject',
          '@id': `${baseUrl}/#logo`,
          url: `${baseUrl}/verqio-logo.png`,
          caption: 'Verqio',
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        url: baseUrl,
        name: 'Verqio',
        description:
          'Verqio is a freelance project management and protection platform. Define deliverables, get client approvals, manage change requests, and protect project scope.',
        publisher: {
          '@id': `${baseUrl}/#organization`,
        },
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <LandingView />
    </>
  );
}
