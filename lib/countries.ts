/**
 * Comprehensive international country dial codes list for WhatsApp and phone inputs.
 * Supports all major international jurisdictions with search keywords, dial codes, and ISO codes.
 */

export interface CountryCallingCode {
  name: string;
  code: string; // ISO 2-letter
  dialCode: string; // E.164 dial code with '+'
  flag: string; // Unicode flag emoji
  placeholder: string;
}

export const COUNTRIES_CALLING_CODES: CountryCallingCode[] = [
  { name: 'United States', code: 'US', dialCode: '+1', flag: '🇺🇸', placeholder: '(555) 123-4567' },
  { name: 'United Kingdom', code: 'GB', dialCode: '+44', flag: '🇬🇧', placeholder: '7911 123456' },
  { name: 'India', code: 'IN', dialCode: '+91', flag: '🇮🇳', placeholder: '98765 43210' },
  { name: 'Canada', code: 'CA', dialCode: '+1', flag: '🇨🇦', placeholder: '(555) 123-4567' },
  { name: 'Australia', code: 'AU', dialCode: '+61', flag: '🇦🇺', placeholder: '412 345 678' },
  { name: 'Germany', code: 'DE', dialCode: '+49', flag: '🇩🇪', placeholder: '151 12345678' },
  { name: 'France', code: 'FR', dialCode: '+33', flag: '🇫🇷', placeholder: '6 12 34 56 78' },
  { name: 'United Arab Emirates', code: 'AE', dialCode: '+971', flag: '🇦🇪', placeholder: '50 123 4567' },
  { name: 'Singapore', code: 'SG', dialCode: '+65', flag: '🇸🇬', placeholder: '8123 4567' },
  { name: 'Netherlands', code: 'NL', dialCode: '+31', flag: '🇳🇱', placeholder: '6 12345678' },
  { name: 'Switzerland', code: 'CH', dialCode: '+41', flag: '🇨🇭', placeholder: '79 123 45 67' },
  { name: 'Spain', code: 'ES', dialCode: '+34', flag: '🇪🇸', placeholder: '612 34 56 78' },
  { name: 'Italy', code: 'IT', dialCode: '+39', flag: '🇮🇹', placeholder: '312 345 6789' },
  { name: 'Brazil', code: 'BR', dialCode: '+55', flag: '🇧🇷', placeholder: '11 91234-5678' },
  { name: 'Mexico', code: 'MX', dialCode: '+52', flag: '🇲🇽', placeholder: '55 1234 5678' },
  { name: 'South Africa', code: 'ZA', dialCode: '+27', flag: '🇿🇦', placeholder: '82 123 4567' },
  { name: 'Japan', code: 'JP', dialCode: '+81', flag: '🇯🇵', placeholder: '90 1234 5678' },
  { name: 'Nigeria', code: 'NG', dialCode: '+234', flag: '🇳🇬', placeholder: '802 123 4567' },
  { name: 'Saudi Arabia', code: 'SA', dialCode: '+966', flag: '🇸🇦', placeholder: '50 123 4567' },
  { name: 'New Zealand', code: 'NZ', dialCode: '+64', flag: '🇳🇿', placeholder: '21 123 4567' },
  { name: 'Sweden', code: 'SE', dialCode: '+46', flag: '🇸🇪', placeholder: '70 123 45 67' },
  { name: 'Norway', code: 'NO', dialCode: '+47', flag: '🇳🇴', placeholder: '412 34 567' },
  { name: 'Denmark', code: 'DK', dialCode: '+45', flag: '🇩🇰', placeholder: '20 12 34 56' },
  { name: 'Ireland', code: 'IE', dialCode: '+353', flag: '🇮🇪', placeholder: '87 123 4567' },
  { name: 'Belgium', code: 'BE', dialCode: '+32', flag: '🇧🇪', placeholder: '470 12 34 56' },
  { name: 'Austria', code: 'AT', dialCode: '+43', flag: '🇦🇹', placeholder: '664 1234567' },
  { name: 'Portugal', code: 'PT', dialCode: '+351', flag: '🇵🇹', placeholder: '912 345 678' },
  { name: 'Poland', code: 'PL', dialCode: '+48', flag: '🇵🇱', placeholder: '512 345 678' },
  { name: 'Israel', code: 'IL', dialCode: '+972', flag: '🇮🇱', placeholder: '50 123 4567' },
  { name: 'Hong Kong', code: 'HK', dialCode: '+852', flag: '🇭🇰', placeholder: '9123 4567' },
  { name: 'Indonesia', code: 'ID', dialCode: '+62', flag: '🇮🇩', placeholder: '812 3456 7890' },
  { name: 'Pakistan', code: 'PK', dialCode: '+92', flag: '🇵🇰', placeholder: '300 1234567' },
  { name: 'Bangladesh', code: 'BD', dialCode: '+880', flag: '🇧🇩', placeholder: '1712 345678' },
  { name: 'Philippines', code: 'PH', dialCode: '+63', flag: '🇵🇭', placeholder: '917 123 4567' },
  { name: 'Vietnam', code: 'VN', dialCode: '+84', flag: '🇻🇳', placeholder: '91 234 56 78' },
  { name: 'Malaysia', code: 'MY', dialCode: '+60', flag: '🇲🇾', placeholder: '12 345 6789' },
  { name: 'Turkey', code: 'TR', dialCode: '+90', flag: '🇹🇷', placeholder: '532 123 45 67' },
  { name: 'Egypt', code: 'EG', dialCode: '+20', flag: '🇪🇬', placeholder: '100 123 4567' },
  { name: 'Argentina', code: 'AR', dialCode: '+54', flag: '🇦🇷', placeholder: '11 1234-5678' },
  { name: 'Colombia', code: 'CO', dialCode: '+57', flag: '🇨🇴', placeholder: '300 123 4567' },
  { name: 'Chile', code: 'CL', dialCode: '+56', flag: '🇨🇱', placeholder: '9 1234 5678' },
  { name: 'Kenya', code: 'KE', dialCode: '+254', flag: '🇰🇪', placeholder: '712 345678' },
];

/**
 * Normalizes phone string to clean E.164 format (+[country][digits])
 */
export function normalizeE164Phone(dialCode: string, localPhone: string): string {
  const cleanDial = dialCode.trim().replace(/[^\d+]/g, '');
  const prefix = cleanDial.startsWith('+') ? cleanDial : `+${cleanDial}`;
  const cleanLocal = localPhone.trim().replace(/[^\d]/g, '');
  
  if (!cleanLocal) return '';
  return `${prefix}${cleanLocal}`;
}

/**
 * Validates international E.164 phone numbers (7 to 15 digits total after +)
 */
export function isValidInternationalPhone(phone: string): boolean {
  if (!phone) return false;
  const clean = phone.trim().replace(/[\s-()]/g, '');
  return /^\+[1-9]\d{6,14}$/.test(clean);
}

/**
 * Parses an E.164 phone into dialCode and localNumber
 */
export function parseE164Phone(e164: string): { dialCode: string; localNumber: string } {
  if (!e164 || !e164.startsWith('+')) {
    return { dialCode: '+1', localNumber: e164 || '' };
  }

  // Find longest matching dial code
  const match = COUNTRIES_CALLING_CODES
    .slice()
    .sort((a, b) => b.dialCode.length - a.dialCode.length)
    .find((c) => e164.startsWith(c.dialCode));

  if (match) {
    return {
      dialCode: match.dialCode,
      localNumber: e164.slice(match.dialCode.length),
    };
  }

  return { dialCode: '+1', localNumber: e164.slice(1) };
}
