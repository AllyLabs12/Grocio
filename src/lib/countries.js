// A deliberately short-but-broad reference list for the Profile screen —
// not all ~195 countries, just enough common ones to cover most
// households using this app. code/currency are the ISO codes stored on
// the profile (see migration 20261204050000); dial is the phone country
// code shown next to the number field.
export const COUNTRIES = [
  { code: 'AE', name: 'United Arab Emirates', dial: '+971', currency: 'AED' },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966', currency: 'SAR' },
  { code: 'QA', name: 'Qatar', dial: '+974', currency: 'QAR' },
  { code: 'KW', name: 'Kuwait', dial: '+965', currency: 'KWD' },
  { code: 'BH', name: 'Bahrain', dial: '+973', currency: 'BHD' },
  { code: 'OM', name: 'Oman', dial: '+968', currency: 'OMR' },
  { code: 'EG', name: 'Egypt', dial: '+20', currency: 'EGP' },
  { code: 'JO', name: 'Jordan', dial: '+962', currency: 'JOD' },
  { code: 'LB', name: 'Lebanon', dial: '+961', currency: 'LBP' },
  { code: 'IQ', name: 'Iraq', dial: '+964', currency: 'IQD' },
  { code: 'PK', name: 'Pakistan', dial: '+92', currency: 'PKR' },
  { code: 'IN', name: 'India', dial: '+91', currency: 'INR' },
  { code: 'BD', name: 'Bangladesh', dial: '+880', currency: 'BDT' },
  { code: 'LK', name: 'Sri Lanka', dial: '+94', currency: 'LKR' },
  { code: 'NP', name: 'Nepal', dial: '+977', currency: 'NPR' },
  { code: 'PH', name: 'Philippines', dial: '+63', currency: 'PHP' },
  { code: 'ID', name: 'Indonesia', dial: '+62', currency: 'IDR' },
  { code: 'MY', name: 'Malaysia', dial: '+60', currency: 'MYR' },
  { code: 'SG', name: 'Singapore', dial: '+65', currency: 'SGD' },
  { code: 'TH', name: 'Thailand', dial: '+66', currency: 'THB' },
  { code: 'VN', name: 'Vietnam', dial: '+84', currency: 'VND' },
  { code: 'CN', name: 'China', dial: '+86', currency: 'CNY' },
  { code: 'JP', name: 'Japan', dial: '+81', currency: 'JPY' },
  { code: 'KR', name: 'South Korea', dial: '+82', currency: 'KRW' },
  { code: 'TR', name: 'Turkey', dial: '+90', currency: 'TRY' },
  { code: 'GB', name: 'United Kingdom', dial: '+44', currency: 'GBP' },
  { code: 'IE', name: 'Ireland', dial: '+353', currency: 'EUR' },
  { code: 'FR', name: 'France', dial: '+33', currency: 'EUR' },
  { code: 'DE', name: 'Germany', dial: '+49', currency: 'EUR' },
  { code: 'ES', name: 'Spain', dial: '+34', currency: 'EUR' },
  { code: 'IT', name: 'Italy', dial: '+39', currency: 'EUR' },
  { code: 'NL', name: 'Netherlands', dial: '+31', currency: 'EUR' },
  { code: 'PT', name: 'Portugal', dial: '+351', currency: 'EUR' },
  { code: 'CH', name: 'Switzerland', dial: '+41', currency: 'CHF' },
  { code: 'SE', name: 'Sweden', dial: '+46', currency: 'SEK' },
  { code: 'NO', name: 'Norway', dial: '+47', currency: 'NOK' },
  { code: 'DK', name: 'Denmark', dial: '+45', currency: 'DKK' },
  { code: 'PL', name: 'Poland', dial: '+48', currency: 'PLN' },
  { code: 'RU', name: 'Russia', dial: '+7', currency: 'RUB' },
  { code: 'ZA', name: 'South Africa', dial: '+27', currency: 'ZAR' },
  { code: 'NG', name: 'Nigeria', dial: '+234', currency: 'NGN' },
  { code: 'KE', name: 'Kenya', dial: '+254', currency: 'KES' },
  { code: 'US', name: 'United States', dial: '+1', currency: 'USD' },
  { code: 'CA', name: 'Canada', dial: '+1', currency: 'CAD' },
  { code: 'MX', name: 'Mexico', dial: '+52', currency: 'MXN' },
  { code: 'BR', name: 'Brazil', dial: '+55', currency: 'BRL' },
  { code: 'AU', name: 'Australia', dial: '+61', currency: 'AUD' },
  { code: 'NZ', name: 'New Zealand', dial: '+64', currency: 'NZD' },
].sort((a, b) => a.name.localeCompare(b.name));

export function countryByCode(code) {
  return COUNTRIES.find((c) => c.code === code) || null;
}

// Distinct currencies across the list above, for the currency <select> —
// independent of country (an expat might want a different currency than
// their country's default).
export const CURRENCIES = [...new Set(COUNTRIES.map((c) => c.currency))].sort();
