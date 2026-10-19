import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { copyToClipboard } from '../lib/clipboard';

describe('copyToClipboard', () => {
  let mockTextArea: any;
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    mockTextArea = {
      value: '',
      setAttribute: vi.fn(),
      style: {},
      focus: vi.fn(),
      select: vi.fn(),
    };

    (globalThis as any).window = {};
    (globalThis as any).document = {
      createElement: vi.fn().mockImplementation((tag: string) => {
        if (tag === 'textarea') return mockTextArea;
        return {};
      }),
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      },
      execCommand: vi.fn().mockReturnValue(true),
    };
  });

  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).document;
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
  });

  it('uses navigator.clipboard.writeText when available', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        clipboard: {
          writeText: writeTextMock,
        },
      },
      configurable: true,
      writable: true,
    });

    const result = await copyToClipboard('https://example.com/scope/123');
    expect(result).toBe(true);
    expect(writeTextMock).toHaveBeenCalledWith('https://example.com/scope/123');
  });

  it('falls back to document.execCommand when navigator.clipboard is undefined', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      configurable: true,
      writable: true,
    });

    const result = await copyToClipboard('https://example.com/scope/456');
    expect(result).toBe(true);
    expect((globalThis as any).document.execCommand).toHaveBeenCalledWith('copy');
    expect((globalThis as any).document.body.appendChild).toHaveBeenCalled();
    expect((globalThis as any).document.body.removeChild).toHaveBeenCalled();
  });

  it('handles writeText rejection gracefully and attempts fallback', async () => {
    const writeTextMock = vi.fn().mockRejectedValue(new Error('Permission denied'));
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        clipboard: {
          writeText: writeTextMock,
        },
      },
      configurable: true,
      writable: true,
    });

    const result = await copyToClipboard('https://example.com/scope/789');
    expect(result).toBe(true);
    expect((globalThis as any).document.execCommand).toHaveBeenCalledWith('copy');
  });

  it('never throws an uncaught error even if both methods fail', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      configurable: true,
      writable: true,
    });
    (globalThis as any).document.execCommand = vi.fn().mockImplementation(() => {
      throw new Error('execCommand disabled');
    });

    const result = await copyToClipboard('https://example.com');
    expect(result).toBe(false);
  });
});
