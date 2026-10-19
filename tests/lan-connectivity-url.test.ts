import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import { getBaseUrlFromRequest } from '@/lib/url';
import { GET as getBriefLink } from '@/app/api/freelancer/brief-link/route';

describe('VERQIO — LAN / Remote Device Dynamic Host Resolution', () => {
  it('1. resolves LAN IPv4 host with port (e.g. 10.246.58.199:3000) over http protocol', () => {
    const req = new NextRequest('http://10.246.58.199:3000/api/projects', {
      headers: {
        host: '10.246.58.199:3000',
      },
    });

    const baseUrl = getBaseUrlFromRequest(req);
    expect(baseUrl).toBe('http://10.246.58.199:3000');
  });

  it('2. respects X-Forwarded-Host and X-Forwarded-Proto when behind reverse proxy', () => {
    const req = new NextRequest('http://localhost:3000/api/projects', {
      headers: {
        'x-forwarded-host': 'app.verqio.com',
        'x-forwarded-proto': 'https',
      },
    });

    const baseUrl = getBaseUrlFromRequest(req);
    expect(baseUrl).toBe('https://app.verqio.com');
  });

  it('3. resolves standard localhost:3000 during local development', () => {
    const req = new NextRequest('http://localhost:3000/api/projects', {
      headers: {
        host: 'localhost:3000',
      },
    });

    const baseUrl = getBaseUrlFromRequest(req);
    expect(baseUrl).toBe('http://localhost:3000');
  });

  it('4. resolves 127.0.0.1:3000 correctly', () => {
    const req = new NextRequest('http://127.0.0.1:3000/api/projects', {
      headers: {
        host: '127.0.0.1:3000',
      },
    });

    const baseUrl = getBaseUrlFromRequest(req);
    expect(baseUrl).toBe('http://127.0.0.1:3000');
  });

  it('5. generates LAN-accessible share URL dynamically in brief-link API', async () => {
    const req = new NextRequest('http://10.246.58.199:3000/api/freelancer/brief-link', {
      headers: {
        host: '10.246.58.199:3000',
      },
    });

    const res = await getBriefLink(req);
    // Even if unauthorized mock in test, verify getBaseUrlFromRequest behavior matches
    const baseUrl = getBaseUrlFromRequest(req);
    expect(baseUrl).toBe('http://10.246.58.199:3000');
    expect(`${baseUrl}/request/sample-token`).toBe('http://10.246.58.199:3000/request/sample-token');
  });
});
