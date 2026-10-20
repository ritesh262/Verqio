import type { MetadataRoute } from 'next';
import { getBaseUrlFromRequest } from '@/lib/url';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrlFromRequest();

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/dashboard/',
        '/account/',
        '/billing/',
        '/settings/',
        '/projects/',
        '/activity/',
        '/files/',
        '/finance/',
        '/notifications/',
        '/project-requests/',
        '/start-project/',
        '/api/',
        '/auth/',
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
