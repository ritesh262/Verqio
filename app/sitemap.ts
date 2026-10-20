import type { MetadataRoute } from 'next';
import { getBaseUrlFromRequest } from '@/lib/url';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getBaseUrlFromRequest();
  const lastModified = new Date();

  return [
    {
      url: baseUrl,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/support`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
  ];
}
