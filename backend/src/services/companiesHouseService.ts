/**
 * Companies House lookup — the "credit check" company verification step.
 *
 * Why this exists: the Jellyfish Medusa partner API has NO standalone
 * credit-check endpoint (verified against the full docs at
 * developer.medusa.jellyfish.rest, 2026-12-07). Credit data in Medusa flows
 * through Creditsafe fields (riskScore / creditBand / creditsafeId on
 * POST /searches and POST /dynamic-product-contracts), and the supplier
 * runs its own credit check when a contract is submitted with a
 * companyRegistrationNumber. So the check we can run ourselves is the
 * official UK company registry lookup: enter the Company Registration
 * Number (CRN) and Companies House tells us the registered name,
 * registered office address, status (active/dissolved/...) and
 * incorporation date — exactly what the "Is this your company?" step
 * needs before the contract goes to Medusa.
 *
 * Companies House API key is FREE — register at
 * https://developer.company-information.service.gov.uk/ (no card, ~2 min)
 * and set COMPANIES_HOUSE_API_KEY in backend/.env. Without it the
 * credit-check endpoint returns a clear setup error instead of failing
 * silently, and the switch flow stays usable (the check is optional).
 */

export interface CompaniesHouseCompany {
  companyNumber: string;
  companyName: string;
  companyStatus: string;
  companyType: string;
  dateOfCreation: string | null;
  registeredOfficeAddress: string;
  sicCodes: string[];
}

export class CompaniesHouseError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Normalize a CRN: strip spaces/hyphens, uppercase. Returns '' when empty. */
export function normalizeCompanyNumber(raw: string | undefined | null): string {
  return String(raw || '').replace(/[\s-]/g, '').toUpperCase();
}

/**
 * UK company numbers are 8 characters: either 8 digits (e.g. 12345678)
 * or 2 letters + 6 digits (e.g. SC123456, NI123456, OC123456).
 */
export function isValidCompanyNumber(raw: string | undefined | null): boolean {
  const n = normalizeCompanyNumber(raw);
  return /^(\d{8}|[A-Z]{2}\d{6})$/.test(n);
}

function formatAddress(addr: any): string {
  if (!addr || typeof addr !== 'object') return '';
  const parts = [
    addr.premises,
    addr.address_line_1,
    addr.address_line_2,
    addr.locality,
    addr.region,
    addr.postal_code,
    addr.country
  ].filter((p) => typeof p === 'string' && p.trim());
  return parts.join(', ');
}

/**
 * Look up a company by CRN at Companies House.
 * Throws CompaniesHouseError with status/code:
 *  - 400 INVALID_NUMBER  — CRN fails the format check
 *  - 404 NOT_FOUND       — no company with that number
 *  - 401 BAD_API_KEY     — the configured key was rejected
 *  - 429 RATE_LIMITED    — Companies House rate limit hit
 *  - 503 API_KEY_MISSING — COMPANIES_HOUSE_API_KEY is not set
 *  - 502 UPSTREAM_ERROR  — Companies House unreachable / bad response
 */
export async function lookupCompany(rawNumber: string): Promise<CompaniesHouseCompany> {
  const companyNumber = normalizeCompanyNumber(rawNumber);
  if (!isValidCompanyNumber(companyNumber)) {
    throw new CompaniesHouseError(
      400,
      'INVALID_NUMBER',
      'Enter a valid 8-character Company Registration Number (e.g. 12345678).'
    );
  }

  const apiKey = (process.env.COMPANIES_HOUSE_API_KEY || '').trim();
  if (!apiKey) {
    throw new CompaniesHouseError(
      503,
      'API_KEY_MISSING',
      'Companies House API key is not set. Register a free key at developer.company-information.service.gov.uk and set COMPANIES_HOUSE_API_KEY in backend/.env, then restart the backend.'
    );
  }

  const url = `https://api.company-information.service.gov.uk/company/${encodeURIComponent(companyNumber)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        // Companies House uses HTTP Basic auth: API key as username, blank password.
        Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}`,
        Accept: 'application/json'
      },
      signal: controller.signal
    });
  } catch (err: any) {
    clearTimeout(timeout);
    if (err?.name === 'AbortError') {
      throw new CompaniesHouseError(502, 'UPSTREAM_ERROR', 'Companies House did not respond in time. Please try again.');
    }
    throw new CompaniesHouseError(502, 'UPSTREAM_ERROR', 'Could not reach Companies House. Please try again.');
  }
  clearTimeout(timeout);

  if (response.status === 404) {
    throw new CompaniesHouseError(
      404,
      'NOT_FOUND',
      `No company found with number ${companyNumber}. Check the number and try again.`
    );
  }
  if (response.status === 401) {
    throw new CompaniesHouseError(
      401,
      'BAD_API_KEY',
      'Companies House rejected the API key. Check COMPANIES_HOUSE_API_KEY in backend/.env.'
    );
  }
  if (response.status === 429) {
    throw new CompaniesHouseError(
      429,
      'RATE_LIMITED',
      'Companies House rate limit reached. Wait a minute and try again.'
    );
  }
  if (!response.ok) {
    throw new CompaniesHouseError(
      502,
      'UPSTREAM_ERROR',
      `Companies House returned an error (${response.status}). Please try again.`
    );
  }

  let data: any;
  try {
    data = await response.json();
  } catch {
    throw new CompaniesHouseError(502, 'UPSTREAM_ERROR', 'Companies House returned an unreadable response. Please try again.');
  }

  return {
    companyNumber: String(data.company_number || companyNumber),
    companyName: String(data.company_name || ''),
    companyStatus: String(data.company_status || 'unknown'),
    companyType: String(data.type || ''),
    dateOfCreation: data.date_of_creation ? String(data.date_of_creation) : null,
    registeredOfficeAddress: formatAddress(data.registered_office_address),
    sicCodes: Array.isArray(data.sic_codes) ? data.sic_codes.map(String) : []
  };
}
