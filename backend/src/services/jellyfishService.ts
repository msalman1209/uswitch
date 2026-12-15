import dotenv from 'dotenv';
import { PDFDocument, PDFFont, StandardFonts, rgb } from 'pdf-lib';
dotenv.config();

/**
 * Jellyfish Energy API Service (Medusa Platform)
 * Handles Authentication, Searches, Bulk Searches, Contracts, Renewals, Clients, Payouts, and Reports
 */

export interface EnergySearchParams {
  postcode: string;
  address?: string;
  fuelType: 'both' | 'electricity' | 'gas';
  currentSupplier?: string;
  paymentMethod?: string;
  propertySize?: string;
  annualElecKwh?: number;
  annualGasKwh?: number;
  mpxn?: string;
  commission?: number;
  // Optional Creditsafe ID (from a confirmed credit check) — Medusa
  // uses it for the credit-checked price on POST /searches.
  creditsafeId?: string;
}

export interface EnergyTariffDeal {
  id: string | number;
  supplierName: string;
  planName: string;
  costMonthly: number;
  costAnnual: number;
  savingAnnual: number;
  elecUnitRate?: number;
  elecStandingCharge?: number;
  gasUnitRate?: number;
  gasStandingCharge?: number;
  contractLength?: number;
  exitFee?: number;
  isGreen: boolean;
  rating: number;
  raw?: any;
}

export interface SignedDocumentSection {
  heading?: string;
  lines: string[];
}

export interface SignedDocumentOptions {
  title: string;
  subtitle?: string;
  intro?: string[];
  sections: SignedDocumentSection[];
  signatureData?: string | null;
  signatureType?: string;
  signatoryName: string;
  signatoryRole: string;
  companyName: string;
  signedAt: string;
}

/**
 * Fields of the proven manual Letter of Authority (the form Muhammad's
 * team sends manually, 0% rejections). Values come from the contract
 * payload; any field with no payload data is left blank in the PDF.
 */
export interface TemplateLoaOptions {
  customerName: string;
  businessName: string;
  address: string;
  email: string;
  /** Company registration number, or the company type (e.g. "Sole Trader") when no number is on file. '' = blank line. */
  companyRegistration: string;
  telephone: string;
  /** TPI agent (the partner company itself). */
  agentName: string;
  /** TPI agent telephone — '' = blank line (no fixed office number is stored in the codebase). */
  agentTelephone: string;
  signatureData?: string | null;
  signatureType?: string;
  signatoryName: string;
  signatoryRole: string;
  signedAt: string;
}

export class JellyfishService {
  private token: string | null = null;
  private tokenExpiry: number = 0;

  /**
   * Get Base URL dynamically from environment
   */
  public getBaseUrl(): string {
    const url = process.env.JELLYFISH_BASE_URL || 'https://medusa.jellyfish.rest';
    return url.replace(/\/$/, '');
  }

  /**
   * Authenticate with Jellyfish API (POST /auth)
   */
  public async authenticate(forceRefresh: boolean = false): Promise<string> {
    const email = process.env.JELLYFISH_EMAIL;
    const password = process.env.JELLYFISH_PASSWORD;
    const apiKey = process.env.JELLYFISH_API_KEY;
    const shortCode = process.env.JELLYFISH_SHORT_CODE || 'NEPOSOLT';

    // Return cached token if still valid
    if (!forceRefresh && this.token && Date.now() < this.tokenExpiry) {
      return this.token;
    }

    try {
      const payload: Record<string, any> = {};
      // Prioritize Partner API Key authentication for official developer API Activity logging
      if (shortCode && apiKey) {
        payload.shortCode = shortCode;
        payload.key = apiKey;
      } else if (email && password) {
        payload.email = email;
        payload.password = password;
      }

      const response = await fetch(`${this.getBaseUrl()}/auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Jellyfish Auth failed (${response.status}): ${errorText}`);
      }

      const data: any = await response.json();
      this.token = data.data?.token || data.token || data.access_token || null;
      console.log(`[Jellyfish Medusa API] Authenticated successfully as partner (${shortCode})`);

      const expStr = data.data?.exp || data.exp;
      if (expStr) {
        this.tokenExpiry = new Date(expStr).getTime() - 60000;
      } else {
        const expiresIn = data.expires_in || 3600;
        this.tokenExpiry = Date.now() + (expiresIn - 60) * 1000;
      }

      return this.token || '';
    } catch (err: any) {
      console.warn('Jellyfish authentication notice:', err.message);
      throw err;
    }
  }

  /**
   * Generic authenticated API request helper
   */
  public async request<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
    let token = await this.authenticate();
    const url = `${this.getBaseUrl()}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...((options.headers as Record<string, string>) || {})
    };

    let response = await fetch(url, {
      ...options,
      headers
    });

    // If unauthorized, retry once with refreshed token
    if (response.status === 401) {
      token = await this.authenticate(true);
      headers['Authorization'] = `Bearer ${token}`;
      response = await fetch(url, {
        ...options,
        headers
      });
    }

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Jellyfish API [${options.method || 'GET'} ${endpoint}] failed (${response.status}): ${errorText}`);
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = (await response.json()) as any;
      if (json && json.success === false) {
        const errDetail =
          typeof json.errors === 'string'
            ? json.errors
            : Array.isArray(json.errors)
              ? json.errors.join(', ')
              : json.errors && Object.keys(json.errors).length > 0
                ? JSON.stringify(json.errors)
                : json.errorCode || 'Request rejected by Jellyfish Medusa API';
        throw new Error(`Jellyfish API [${options.method || 'GET'} ${endpoint}] rejected: ${errDetail}`);
      }
      return json as T;
    }
    return (await response.text()) as unknown as T;
  }

  /**
   * Check Auth Token validity (GET /auth/check)
   */
  public async checkAuth(): Promise<boolean> {
    try {
      const token = await this.authenticate();
      const response = await fetch(`${this.getBaseUrl()}/auth/check`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      return response.ok;
    } catch (err) {
      return false;
    }
  }

  // ==================== SEARCHES ====================

  /**
   * Create an energy search comparison (POST /searches)
   */
  public async createSearch(params: EnergySearchParams): Promise<{ id: string | number; [key: string]: any }> {
    if (!params.mpxn || !String(params.mpxn).trim()) {
      throw new Error('A valid MPAN (electricity) or MPRN (gas) meter number is required for Jellyfish API search.');
    }

    const d = new Date();
    d.setDate(d.getDate() + 7);
    const startDate = d.toISOString().split('T')[0];

    const ref = `NXG_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const usage = params.fuelType === 'electricity'
      ? (params.annualElecKwh || (params.propertySize === 'small' ? 1800 : params.propertySize === 'large' ? 4300 : 2900))
      : (params.annualGasKwh || (params.propertySize === 'small' ? 6000 : params.propertySize === 'large' ? 17000 : 12000));

    const payload = {
      reference: ref,
      energy: params.fuelType === 'electricity' ? 'electricity' : 'gas',
      usage: Math.round(usage),
      mpxn: String(params.mpxn).trim(),
      startDate: startDate,
      commission: params.commission !== undefined ? Number(params.commission) : 1.0,
      shortCode: process.env.JELLYFISH_SHORT_CODE || 'NEPOSOLT',
      // Credit-checked price: only sent when the user confirmed a credit
      // check and supplied a Creditsafe ID (see POST /searches docs).
      ...(params.creditsafeId ? { creditsafeId: String(params.creditsafeId).trim() } : {})
    };

    console.log(`[Jellyfish Medusa API] Sending POST ${this.getBaseUrl()}/searches: ref=${ref}, fuel=${payload.energy}, usage=${payload.usage}, mpxn=${payload.mpxn}, commission=${payload.commission}, shortCode=${payload.shortCode}, credit=${params.creditsafeId ? 'yes' : 'no'}`);

    const resJson = await this.request<any>('/searches', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    return {
      id: resJson.data?.reference || ref,
      ...resJson
    };
  }

  /**
   * List recent searches (GET /searches)
   */
  public async listSearches(): Promise<any[]> {
    try {
      const json = await this.request<any>('/searches');
      return (json.data || json) as any[];
    } catch (err) {
      return [];
    }
  }

  /**
   * Retrieve full search object and products (GET /searches/:id)
   */
  public async getSearch(searchId: string | number): Promise<{ search?: any; products?: any[] }> {
    const json = await this.request<any>(`/searches/${searchId}`);
    return (json.data || json) as { search?: any; products?: any[] };
  }

  /**
   * Retrieve search comparison results (GET /searches/:id)
   */
  public async getSearchResults(searchId: string | number): Promise<any[]> {
    const data = await this.getSearch(searchId);
    return data?.products || [];
  }

  /**
   * Delete search (DELETE /searches/:id)
   */
  public async deleteSearch(searchId: string | number): Promise<any> {
    return await this.request<any>(`/searches/${searchId}`, { method: 'DELETE' });
  }

  // ==================== BULK SEARCHES ====================

  public async createBulkSearch(data: any): Promise<any> {
    return await this.request<any>('/bulk-searches', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public async listBulkSearches(): Promise<any[]> {
    try {
      const json = await this.request<any>('/bulk-searches');
      return (json.data || json) as any[];
    } catch {
      return [];
    }
  }

  public async getBulkSearch(id: string | number): Promise<any> {
    return await this.request<any>(`/bulk-searches/${id}`);
  }

  public async refreshBulkSearch(id: string | number): Promise<any> {
    return await this.request<any>(`/bulk-searches/${id}/refresh`, { method: 'POST' });
  }

  public async deleteBulkSearch(id: string | number): Promise<any> {
    return await this.request<any>(`/bulk-searches/${id}`, { method: 'DELETE' });
  }

  // ==================== CONTRACTS ====================

  /**
   * Create energy switch contract (POST /contracts)
   */
  public async createContract(contractData: any): Promise<any> {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    const startDate = d.toISOString().split('T')[0];

    const fullName = `${contractData.client?.firstName || ''} ${contractData.client?.lastName || ''}`.trim();
    const resolvedMpxn = contractData.mpxn ? String(contractData.mpxn).trim() : undefined;
    const resolvedProductId = Number(contractData.productId || contractData.dealId);

    if (!resolvedProductId || Number.isNaN(resolvedProductId)) {
      throw new Error('Valid numeric Jellyfish productId is required to submit a contract.');
    }
    if (!resolvedMpxn) {
      throw new Error('Valid MPAN or MPRN meter number is required to submit a Jellyfish contract.');
    }
    if (!contractData.client?.email) {
      throw new Error('Customer email is required to submit a Jellyfish contract.');
    }

    let searchPayload: any = undefined;
    if (contractData.searchId) {
      if (typeof contractData.searchId === 'object') {
        searchPayload = contractData.searchId;
      } else {
        try {
          const searchData = await this.getSearch(contractData.searchId);
          if (searchData?.search) {
            searchPayload = searchData.search;
          }
        } catch {
          // Fall back to params object below if search lookup fails
        }
      }
    }
    if (!searchPayload) {
      searchPayload = {
        params: {
          reference: contractData.searchId || resolvedMpxn,
          energy: contractData.energy === 'electricity' ? 'electricity' : 'gas',
          usage: Number(contractData.estimatedAnnualUsage || contractData.usage),
          mpxn: resolvedMpxn,
          startDate: contractData.startDate || startDate,
          commission: 1,
          shortCode: process.env.JELLYFISH_SHORT_CODE || 'NEPOSOLT'
        }
      };
    }

    const payload: Record<string, any> = {
      search: searchPayload,
      channel: process.env.JELLYFISH_SHORT_CODE || 'NEPOSOLT',
      agentEmail: process.env.JELLYFISH_EMAIL,
      ...(contractData.companyName ? { companyName: contractData.companyName } : {}),
      ...(contractData.companyRegistrationNumber ? { companyRegistrationNumber: contractData.companyRegistrationNumber } : {}),
      startDate: contractData.startDate || startDate,
      productId: resolvedProductId,
      energy: contractData.energy === 'electricity' ? 'electricity' : 'gas',
      estimatedAnnualUsage: Number(contractData.estimatedAnnualUsage || contractData.usage),
      mpxn: resolvedMpxn,
      commissionPerUnit: 1,
      contact: {
        title: contractData.client?.title || 'Mr',
        firstName: contractData.client?.firstName || '',
        lastName: contractData.client?.lastName || '',
        position: contractData.client?.position || 'Account Holder',
        email: contractData.client.email,
        ...(contractData.client?.phone ? { phone: contractData.client.phone } : {})
      },
      ...(contractData.directDebit?.accountNumber && contractData.directDebit?.sortCode
        ? {
            bank: {
              accountName: contractData.directDebit.accountName || fullName,
              accountNumber: contractData.directDebit.accountNumber,
              sortCode: contractData.directDebit.sortCode
            }
          }
        : {}),
      test: process.env.JELLYFISH_TEST_MODE === 'true'
    };

    return await this.request<any>('/contracts', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  public async getContracts(stage: string = 'Pending'): Promise<any[]> {
    try {
      const json = await this.request<any>(`/contracts?stage=${encodeURIComponent(stage)}`);
      return (json.data || json) as any[];
    } catch {
      return [];
    }
  }

  public async getContract(contractId: string | number): Promise<any> {
    return await this.request<any>(`/contracts/${contractId}`);
  }

  public async updateContract(contractId: string | number, data: any): Promise<any> {
    return await this.request<any>(`/contracts/${contractId}`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public async getSelectedProduct(contractId: string | number): Promise<any> {
    return await this.request<any>(`/contracts/${contractId}/selected-product`);
  }

  public async getOnboardingNotes(contractId: string | number): Promise<any> {
    return await this.request<any>(`/contracts/${contractId}/onboarding-notes`);
  }

  public async getContractClient(contractId: string | number): Promise<any> {
    return await this.request<any>(`/contracts/${contractId}/client`);
  }

  public async initiateEsign(contractId: string | number, signerDetails?: any): Promise<any> {
    return await this.request<any>(`/contracts/${contractId}/esign`, {
      method: 'POST',
      body: JSON.stringify(signerDetails || {})
    });
  }

  public async getEsignStatus(contractId: string | number): Promise<any> {
    return await this.request<any>(`/contracts/${contractId}/esign/status`);
  }

  public async getContractDocument(contractId: string | number): Promise<Response> {
    const token = await this.authenticate();
    return await fetch(`${this.getBaseUrl()}/contracts/${contractId}/document`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
  }

  public async uploadContractDocument(contractId: string | number, data: any): Promise<any> {
    return await this.request<any>(`/contracts/${contractId}/document`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  // ==================== DYNAMIC PRODUCT CONTRACTS ====================

  /**
   * Generate a valid PDF buffer (base64) for LOA and signed supply contract uploads
   */
  public buildContractPdfBase64(lines: string[]): string {
    const sanitize = (s: string) =>
      String(s || '')
        .replace(/[^\x20-\x7E]/g, ' ')
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)');

    const textOps: string[] = ['BT', '/F1 11 Tf', '48 760 Td', '15 TL'];
    lines.slice(0, 42).forEach((line, idx) => {
      if (idx === 0) {
        textOps.push(`(${sanitize(line)}) Tj`);
      } else {
        textOps.push(`T* (${sanitize(line)}) Tj`);
      }
    });
    textOps.push('ET');
    const stream = textOps.join('\n');

    const objs = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
      `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
    ];

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    for (const obj of objs) {
      offsets.push(Buffer.byteLength(pdf, 'utf8'));
      pdf += obj;
    }
    const xrefOffset = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

    return Buffer.from(pdf, 'utf8').toString('base64');
  }

  /**
   * Strip characters the WinAnsi (standard PDF) fonts cannot render.
   * Keeps £ and other Latin-1 characters; maps curly punctuation to ASCII.
   */
  private sanitizeForPdf(text: string): string {
    return String(text || '')
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, '-')
      .replace(/…/g, '...')
      .replace(/\u00a0/g, ' ')
      .replace(/[^\x20-\xFF]/g, ' ')
      .replace(/[\x00-\x1F\x7F]/g, ' ');
  }

  private wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const words = this.sanitizeForPdf(text).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  }

  /**
   * Build a proper A4 PDF (base64) for LOA / signed supply contracts with
   * real text layout, word wrapping, multi-page support and a genuine
   * signature block. When `signatureData` is a PNG/JPEG data URL (canvas
   * drawn signature) the actual signature image is embedded; for typed
   * signatures (SVG data URL) the signatory name is rendered in a script
   * style font instead — pdf-lib cannot embed SVG.
   */
  public async buildSignedDocumentPdfBase64(opts: SignedDocumentOptions): Promise<string> {
    const doc = await PDFDocument.create();
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);

    const PAGE_W = 595.28; // A4
    const PAGE_H = 841.89;
    const MARGIN = 48;
    const CONTENT_W = PAGE_W - MARGIN * 2;
    const NAVY = rgb(0.04, 0.12, 0.2);
    const GREY = rgb(0.35, 0.38, 0.43);
    const LIGHT = rgb(0.92, 0.93, 0.94);

    let page = doc.addPage([PAGE_W, PAGE_H]);
    let y = PAGE_H - MARGIN;

    const ensureSpace = (needed: number) => {
      if (y - needed < 64) {
        page = doc.addPage([PAGE_W, PAGE_H]);
        y = PAGE_H - MARGIN;
      }
    };

    const drawWrapped = (text: string, font: PDFFont, size: number, color = rgb(0, 0, 0), lineGap = 5) => {
      const lines = this.wrapText(text, font, size, CONTENT_W);
      const lineHeight = size + lineGap;
      for (const line of lines) {
        ensureSpace(lineHeight);
        page.drawText(line, { x: MARGIN, y: y - size, size, font, color });
        y -= lineHeight;
      }
    };

    const drawSection = (section: SignedDocumentSection) => {
      if (section.heading) {
        ensureSpace(28);
        y -= 6;
        page.drawText(this.sanitizeForPdf(section.heading), { x: MARGIN, y: y - 12, size: 12, font: bold, color: NAVY });
        y -= 20;
        page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.75, color: LIGHT });
        y -= 10;
      }
      for (const line of section.lines) {
        drawWrapped(line, regular, 10.5, rgb(0, 0, 0));
      }
      y -= 6;
    };

    // Title block
    page.drawText(this.sanitizeForPdf(opts.title), { x: MARGIN, y: y - 17, size: 17, font: bold, color: NAVY });
    y -= 26;
    if (opts.subtitle) {
      page.drawText(this.sanitizeForPdf(opts.subtitle), { x: MARGIN, y: y - 11, size: 11, font: regular, color: GREY });
      y -= 18;
    }
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1.5, color: NAVY });
    y -= 16;

    for (const para of opts.intro || []) {
      drawWrapped(para, regular, 10.5, rgb(0, 0, 0));
      y -= 4;
    }

    for (const section of opts.sections) {
      drawSection(section);
    }

    // ---- Signature block ----
    const signedDate = (() => {
      const d = new Date(opts.signedAt || '');
      if (Number.isNaN(d.getTime())) return opts.signedAt || '';
      return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    })();

    ensureSpace(150);
    y -= 8;
    page.drawText('Signed:', { x: MARGIN, y: y - 11, size: 11, font: bold, color: NAVY });
    y -= 18;

    let signatureDrawn = false;
    const sig = (opts.signatureData || '').trim();
    if (sig.startsWith('data:image/png')) {
      try {
        const bytes = Buffer.from(sig.replace(/^data:image\/png;base64,/, ''), 'base64');
        const img = await doc.embedPng(bytes);
        const maxW = 200;
        const maxH = 60;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = img.width * scale;
        const h = img.height * scale;
        ensureSpace(h + 8);
        page.drawImage(img, { x: MARGIN, y: y - h, width: w, height: h });
        y -= h + 4;
        signatureDrawn = true;
      } catch {
        signatureDrawn = false;
      }
    } else if (sig.startsWith('data:image/jpeg') || sig.startsWith('data:image/jpg')) {
      try {
        const bytes = Buffer.from(sig.replace(/^data:image\/jpe?g;base64,/, ''), 'base64');
        const img = await doc.embedJpg(bytes);
        const maxW = 200;
        const maxH = 60;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = img.width * scale;
        const h = img.height * scale;
        ensureSpace(h + 8);
        page.drawImage(img, { x: MARGIN, y: y - h, width: w, height: h });
        y -= h + 4;
        signatureDrawn = true;
      } catch {
        signatureDrawn = false;
      }
    }

    if (!signatureDrawn) {
      // Typed signature (SVG data URL from the frontend) — render the name
      // in a script-style font; pdf-lib cannot embed SVG images.
      ensureSpace(34);
      page.drawText(this.sanitizeForPdf(opts.signatoryName), { x: MARGIN, y: y - 20, size: 20, font: oblique, color: NAVY });
      y -= 28;
    }

    // Signature line + printed details
    page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + 260, y }, thickness: 0.75, color: GREY });
    y -= 16;
    const details = [
      `Print name: ${opts.signatoryName}`,
      `Role: ${opts.signatoryRole}`,
      `Company: ${opts.companyName}`,
      `Date: ${signedDate}`,
      `Signature type: ${opts.signatureType || 'electronic'}`
    ];
    for (const d of details) {
      drawWrapped(d, regular, 10, rgb(0.15, 0.15, 0.15), 4);
    }

    // Footer on every page
    const pages = doc.getPages();
    pages.forEach((p, idx) => {
      p.drawText(`NexGen Power Solutions Ltd  |  Page ${idx + 1} of ${pages.length}`, {
        x: MARGIN, y: 32, size: 8, font: regular, color: GREY
      });
    });

    const bytes = await doc.save();
    return Buffer.from(bytes).toString('base64');
  }

  /**
   * Build the proven manual Letter of Authority (LOA) as a proper A4 PDF.
   *
   * Reproduces the exact structure and wording of the manual LOA form the
   * team sends by hand (0% rejections): centred underlined title, the
   * bordered details table, the confirmation + data-use undertaking, the
   * "Level 1 Authority" 4 bullets, the Terms, and the "PLEASE SIGN BELOW"
   * block. Field values come from the contract payload; fields with no
   * payload data are left blank rather than invented.
   *
   * Signature handling matches buildSignedDocumentPdfBase64: a drawn PNG
   * signature is embedded as an image; a typed signature is rendered as
   * the signatory name in a script-style font (pdf-lib cannot embed SVG).
   */
  public async buildTemplateLoaPdfBase64(opts: TemplateLoaOptions): Promise<string> {
    const doc = await PDFDocument.create();
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);

    const PAGE_W = 595.28; // A4
    const PAGE_H = 841.89;
    const MARGIN = 48;
    const CONTENT_W = PAGE_W - MARGIN * 2;
    const BLACK = rgb(0, 0, 0);

    let page = doc.addPage([PAGE_W, PAGE_H]);
    let y = PAGE_H - MARGIN;

    const ensureSpace = (needed: number) => {
      if (y - needed < 64) {
        page = doc.addPage([PAGE_W, PAGE_H]);
        y = PAGE_H - MARGIN;
      }
    };

    const drawWrapped = (text: string, font: PDFFont, size: number, x: number, width: number, lineGap = 3.5) => {
      const lines = this.wrapText(text, font, size, width);
      const lineHeight = size + lineGap;
      for (const line of lines) {
        ensureSpace(lineHeight);
        page.drawText(line, { x, y: y - size, size, font, color: BLACK });
        y -= lineHeight;
      }
    };

    // ---- Title: "Letter of Authority" (centred, bold, underlined) ----
    const title = 'Letter of Authority';
    const titleSize = 15;
    const titleW = bold.widthOfTextAtSize(title, titleSize);
    page.drawText(title, { x: MARGIN + (CONTENT_W - titleW) / 2, y: y - titleSize, size: titleSize, font: bold, color: BLACK });
    page.drawLine({
      start: { x: MARGIN + (CONTENT_W - titleW) / 2, y: y - titleSize - 3 },
      end: { x: MARGIN + (CONTENT_W + titleW) / 2, y: y - titleSize - 3 },
      thickness: 1, color: BLACK
    });
    y -= titleSize + 16;

    // ---- Details table ----
    const LABEL_W = 185;
    const VALUE_W = CONTENT_W - LABEL_W;
    const VALUE_SIZE = 11;
    const valueLines = (value: string) =>
      value.trim() ? this.wrapText(value, regular, VALUE_SIZE, VALUE_W - 16) : [''];
    const rows: { label: string; lines: string[]; minHeight: number }[] = [
      { label: 'Customer Name:', lines: valueLines(opts.customerName), minHeight: 22 },
      { label: 'Business Name:', lines: valueLines(opts.businessName), minHeight: 22 },
      { label: 'Main Business Address:', lines: valueLines(opts.address), minHeight: 52 },
      { label: 'Email Address', lines: valueLines(opts.email), minHeight: 22 },
      { label: 'Company Registration', lines: valueLines(opts.companyRegistration), minHeight: 22 },
      { label: 'Telephone:', lines: valueLines(opts.telephone), minHeight: 22 },
      {
        label: 'TPI Agent Name and Telephone:',
        lines: [opts.agentName, opts.agentTelephone].filter((v) => v.trim()).map((v) => this.sanitizeForPdf(v)),
        minHeight: 34
      }
    ];
    const rowHeights = rows.map((r) => Math.max(r.minHeight, r.lines.length * 15 + 10));
    const tableHeight = rowHeights.reduce((a, b) => a + b, 0);
    ensureSpace(tableHeight);
    const tableTop = y;

    // Borders: outer rectangle, row separators, label/value divider.
    page.drawRectangle({
      x: MARGIN, y: tableTop - tableHeight, width: CONTENT_W, height: tableHeight,
      borderColor: BLACK, borderWidth: 1
    });
    let rowTop = tableTop;
    for (let i = 0; i < rows.length; i++) {
      if (i > 0) {
        page.drawLine({ start: { x: MARGIN, y: rowTop }, end: { x: MARGIN + CONTENT_W, y: rowTop }, thickness: 1, color: BLACK });
      }
      rowTop -= rowHeights[i];
    }
    page.drawLine({
      start: { x: MARGIN + LABEL_W, y: tableTop },
      end: { x: MARGIN + LABEL_W, y: tableTop - tableHeight },
      thickness: 1, color: BLACK
    });

    // Table text: labels bold left-aligned, values centred in their column.
    rowTop = tableTop;
    rows.forEach((row, idx) => {
      const h = rowHeights[idx];
      const midY = rowTop - h / 2;
      const labelLines = this.wrapText(row.label, bold, VALUE_SIZE, LABEL_W - 12);
      const labelH = labelLines.length * 15;
      labelLines.forEach((line, li) => {
        page.drawText(line, {
          x: MARGIN + 6, y: midY + labelH / 2 - 11 - li * 15, size: VALUE_SIZE, font: bold, color: BLACK
        });
      });
      row.lines.forEach((line, li) => {
        if (!line.trim()) return;
        const w = regular.widthOfTextAtSize(line, VALUE_SIZE);
        // Centre the whole value block vertically in the row.
        const blockTop = rowTop - (h - row.lines.length * 15) / 2;
        page.drawText(line, {
          x: MARGIN + LABEL_W + (VALUE_W - w) / 2,
          y: blockTop - 11 - li * 15,
          size: VALUE_SIZE, font: regular, color: BLACK
        });
      });
      rowTop -= h;
    });
    // Centre single-line values vertically; multi-line values start near the top.
    y = tableTop - tableHeight - 12;

    // ---- Confirmation + data-use undertaking (verbatim from the form) ----
    drawWrapped(
      'I confirm that Nexgen Power Solutions Ltd are acting on my behalf and I authorise them to action my action my accounts with them as follows:',
      regular, 10, MARGIN, CONTENT_W
    );
    y -= 8;
    drawWrapped(
      'Nexgen power solutions ltd undertakes that it shall use the customers data solely for the purpose delivering the services specified in this document and may share that data with relevant third parties in order to do so.',
      regular, 10, MARGIN, CONTENT_W
    );
    y -= 10;

    // ---- Level 1 Authority (bold, underlined heading + 4 bullets) ----
    const levelHeading = 'Level 1 Authority - I give permission for the above TPI(s) to;';
    const levelSize = 11.5;
    ensureSpace(24);
    page.drawText(levelHeading, { x: MARGIN, y: y - levelSize, size: levelSize, font: bold, color: BLACK });
    page.drawLine({
      start: { x: MARGIN, y: y - levelSize - 3 },
      end: { x: MARGIN + bold.widthOfTextAtSize(levelHeading, levelSize), y: y - levelSize - 3 },
      thickness: 1, color: BLACK
    });
    y -= levelSize + 10;
    const bullets = [
      'Request and receive current and historical account information including: - Consumption history, supply numbers, pricing details, plan and contract end dates.',
      'Obtain information from third party industry databases e.g. metering details.',
      'TPI to be able to contact my current supplier to resolve any objections or rejections regarding my transfer.',
      'Request and negotiate prices on my behalf.'
    ];
    for (const bullet of bullets) {
      const lines = this.wrapText(bullet, regular, 10, CONTENT_W - 24);
      const lineHeight = 14;
      for (const line of lines) {
        ensureSpace(lineHeight);
        page.drawCircle({ x: MARGIN + 6, y: y - 4, size: 2.2, color: BLACK });
        page.drawText(line, { x: MARGIN + 24, y: y - 10, size: 10, font: regular, color: BLACK });
        y -= lineHeight;
      }
      y -= 2;
    }
    y -= 6;

    // ---- Terms of Letter of Authority ----
    const termsSize = 11.5;
    ensureSpace(24);
    page.drawText('Terms of Letter of Authority', { x: MARGIN, y: y - termsSize, size: termsSize, font: bold, color: BLACK });
    y -= termsSize + 6;
    const terms = [
      'This LOA is valid from the date of the signature for ALL sites under the Company name provided and will be submitted again if any changes are made.',
      'This letter of authority shall remain valid for the period of 12 months from the date of signature or, if you have a fixed plan; it will be valid for the duration of your plan unless you advise us otherwise.',
      'The supplier reserve the right to contact the named account holder/site contact named on the account in the event that we deem it necessary to ensure the correct running of your account.'
    ];
    for (const para of terms) {
      drawWrapped(para, regular, 10, MARGIN, CONTENT_W);
      y -= 8;
    }

    // ---- PLEASE SIGN BELOW ----
    const signHeadingSize = 11.5;
    ensureSpace(100);
    page.drawText('PLEASE SIGN BELOW', { x: MARGIN, y: y - signHeadingSize, size: signHeadingSize, font: bold, color: BLACK });
    y -= signHeadingSize + 16;

    const signedDate = (() => {
      const d = new Date(opts.signedAt || '');
      if (Number.isNaN(d.getTime())) return opts.signedAt || '';
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    })();
    const sigBlockTop = y;
    const leftLines = [
      `Printed Name............${this.sanitizeForPdf(opts.signatoryName)}`,
      `Position in Company..........${this.sanitizeForPdf(opts.signatoryRole)}`,
      `Date.......${signedDate}`
    ];
    leftLines.forEach((line, i) => {
      page.drawText(line, { x: MARGIN, y: sigBlockTop - 11 - i * 24, size: 11, font: bold, color: BLACK });
    });

    // Signature (right column, aligned with the Printed Name line).
    const sigColX = MARGIN + 300;
    page.drawText('Signature', { x: sigColX, y: sigBlockTop - 11, size: 11, font: bold, color: BLACK });
    let signatureDrawn = false;
    const sig = (opts.signatureData || '').trim();
    if (sig.startsWith('data:image/png')) {
      try {
        const bytes = Buffer.from(sig.replace(/^data:image\/png;base64,/, ''), 'base64');
        const img = await doc.embedPng(bytes);
        const maxW = 180;
        const maxH = 55;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        page.drawImage(img, { x: sigColX + 70, y: sigBlockTop - 11 - img.height * scale + 4, width: img.width * scale, height: img.height * scale });
        signatureDrawn = true;
      } catch {
        signatureDrawn = false;
      }
    } else if (sig.startsWith('data:image/jpeg') || sig.startsWith('data:image/jpg')) {
      try {
        const bytes = Buffer.from(sig.replace(/^data:image\/jpe?g;base64,/, ''), 'base64');
        const img = await doc.embedJpg(bytes);
        const maxW = 180;
        const maxH = 55;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1);
        page.drawImage(img, { x: sigColX + 70, y: sigBlockTop - 11 - img.height * scale + 4, width: img.width * scale, height: img.height * scale });
        signatureDrawn = true;
      } catch {
        signatureDrawn = false;
      }
    }
    if (!signatureDrawn) {
      // Typed signature (SVG data URL) — render the name in script style.
      page.drawText(this.sanitizeForPdf(opts.signatoryName), {
        x: sigColX + 70, y: sigBlockTop - 22, size: 20, font: oblique, color: BLACK
      });
    }

    const bytes = await doc.save();
    return Buffer.from(bytes).toString('base64');
  }

  public async getDynamicContracts(stage: string = 'Pending'): Promise<any[]> {
    try {
      const json = await this.request<any>(`/dynamic-product-contracts?stage=${encodeURIComponent(stage)}`);
      return (json.data || json) as any[];
    } catch {
      return [];
    }
  }

  public async createDynamicContract(payload: {
    energy: 'electricity' | 'gas';
    companyName: string;
    term: number;
    loaBase64: string;
    commissionPerUnit?: number;
    products: Array<{
      mpan?: string;
      mprn?: string;
      meterType?: string;
      eac: number;
      aq?: number;
      overrideUsage?: boolean;
      commissionPerUnit?: number;
      standingUplift?: number;
      product: any;
      productId: number | string;
      term: number;
      startDate: string;
      annualCost: number;
      contractCost: number;
      dayUnitRate?: number;
      standingCharge?: number;
    }>;
    test?: boolean;
    /**
     * Creditsafe ID of the company (from the credit check step). Medusa
     * accepts this optional field and uses the linked credit score for
     * pricing and the LTD pre-live payment exemption. Only sent when the
     * switch form supplied one — Medusa has no endpoint that mints it.
     */
    creditsafeId?: string;
  }): Promise<any> {
    return await this.request<any>('/dynamic-product-contracts', {
      method: 'POST',
      body: JSON.stringify({
        energy: payload.energy,
        companyName: payload.companyName,
        term: payload.term,
        loa: payload.loaBase64,
        ...(payload.commissionPerUnit !== undefined ? { commissionPerUnit: Number(payload.commissionPerUnit) } : {}),
        ...(payload.creditsafeId ? { creditsafeId: String(payload.creditsafeId).trim() } : {}),
        products: payload.products,
        test: payload.test ?? (process.env.JELLYFISH_TEST_MODE === 'true')
      })
    });
  }

  public async getDynamicContract(contractId: string | number): Promise<any> {
    return await this.request<any>(`/dynamic-product-contracts/${contractId}`);
  }

  public async updateDynamicContract(contractId: string | number, data: Record<string, any>): Promise<any> {
    return await this.request<any>(`/dynamic-product-contracts/${contractId}`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public async getDynamicContractMeters(contractId: string | number): Promise<any> {
    return await this.request<any>(`/dynamic-product-contracts/${contractId}/meters`);
  }

  public async getDynamicContractOnboardingNotes(contractId: string | number): Promise<any> {
    return await this.request<any>(`/dynamic-product-contracts/${contractId}/onboarding-notes`);
  }

  public async initiateDynamicContractEsign(contractId: string | number, signerDetails?: any): Promise<any> {
    return await this.request<any>(`/dynamic-product-contracts/${contractId}/esign`, {
      method: 'POST',
      body: JSON.stringify(signerDetails || {})
    });
  }

  public async getDynamicContractEsignStatus(contractId: string | number): Promise<any> {
    return await this.request<any>(`/dynamic-product-contracts/${contractId}/esign/status`);
  }

  public async getDynamicContractDocument(contractId: string | number): Promise<Response> {
    const token = await this.authenticate();
    return await fetch(`${this.getBaseUrl()}/dynamic-product-contracts/${contractId}/document`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
  }

  public async uploadDynamicContractDocument(contractId: string | number, fileBase64: string): Promise<any> {
    return await this.request<any>(`/dynamic-product-contracts/${contractId}/document`, {
      method: 'POST',
      body: JSON.stringify({ file: fileBase64 })
    });
  }

  public async refreshDynamicContractRates(contractId: string | number): Promise<any> {
    return await this.request<any>(`/dynamic-product-contracts/${contractId}/refresh-rates`, {
      method: 'POST'
    });
  }

  // ==================== RENEWAL CONTRACTS ====================

  public async getRenewalContracts(): Promise<any[]> {
    try {
      const json = await this.request<any>('/renewal-contracts');
      return (json.data || json) as any[];
    } catch {
      return [];
    }
  }

  public async createRenewalContract(data: any): Promise<any> {
    return await this.request<any>('/renewal-contracts', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public async getRenewalContract(id: string | number): Promise<any> {
    return await this.request<any>(`/renewal-contracts/${id}`);
  }

  public async updateRenewalContract(id: string | number, data: any): Promise<any> {
    return await this.request<any>(`/renewal-contracts/${id}`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public async getRenewalSelectedProduct(id: string | number): Promise<any> {
    return await this.request<any>(`/renewal-contracts/${id}/selected-product`);
  }

  public async initiateRenewalEsign(id: string | number, details?: any): Promise<any> {
    return await this.request<any>(`/renewal-contracts/${id}/esign`, {
      method: 'POST',
      body: JSON.stringify(details || {})
    });
  }

  public async getRenewalEsignStatus(id: string | number): Promise<any> {
    return await this.request<any>(`/renewal-contracts/${id}/esign/status`);
  }

  public async getRenewalContractDocument(id: string | number): Promise<Response> {
    const token = await this.authenticate();
    return await fetch(`${this.getBaseUrl()}/renewal-contracts/${id}/document`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
  }

  public async uploadRenewalContractDocument(id: string | number, data: any): Promise<any> {
    return await this.request<any>(`/renewal-contracts/${id}/document`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  // ==================== BULK CONTRACTS ====================

  public async getBulkContracts(): Promise<any[]> {
    try {
      const json = await this.request<any>('/bulk-contracts');
      return (json.data || json) as any[];
    } catch {
      return [];
    }
  }

  public async createBulkContract(data: any): Promise<any> {
    return await this.request<any>('/bulk-contracts', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public async getBulkContract(id: string | number): Promise<any> {
    return await this.request<any>(`/bulk-contracts/${id}`);
  }

  public async updateBulkContract(id: string | number, data: any): Promise<any> {
    return await this.request<any>(`/bulk-contracts/${id}`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public async getBulkContractMeters(id: string | number): Promise<any> {
    return await this.request<any>(`/bulk-contracts/${id}/meters`);
  }

  public async getBulkContractDocument(id: string | number): Promise<Response> {
    const token = await this.authenticate();
    return await fetch(`${this.getBaseUrl()}/bulk-contracts/${id}/document`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
  }

  public async uploadBulkContractDocument(id: string | number, data: any): Promise<any> {
    return await this.request<any>(`/bulk-contracts/${id}/document`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  // ==================== CLIENTS ====================

  public async getClients(): Promise<any[]> {
    try {
      const json = await this.request<any>('/clients');
      return (json.data || json) as any[];
    } catch {
      return [];
    }
  }

  public async getClientById(id: string | number): Promise<any> {
    return await this.request<any>(`/clients/${id}`);
  }

  public async getClientBills(id: string | number): Promise<any> {
    return await this.request<any>(`/clients/${id}/bills`);
  }

  public async getClientBillLines(id: string | number, bid: string | number): Promise<any> {
    return await this.request<any>(`/clients/${id}/bills/${bid}/lines`);
  }

  public async searchClient(id: string | number, query?: string): Promise<any> {
    return await this.request<any>(`/clients/${id}/search${query ? `?query=${encodeURIComponent(query)}` : ''}`);
  }

  // ==================== PAYOUTS ====================

  public async getPayouts(): Promise<any[]> {
    try {
      const json = await this.request<any>('/payouts');
      return (json.data || json) as any[];
    } catch {
      return [];
    }
  }

  public async getPayout(id: string | number): Promise<any> {
    return await this.request<any>(`/payouts/${id}`);
  }

  public async getPayoutsOnHold(): Promise<any[]> {
    try {
      const json = await this.request<any>('/payouts/on-hold');
      return (json.data || json) as any[];
    } catch {
      return [];
    }
  }

  // ==================== REPORTS ====================

  public async getRenewalsReport(): Promise<any> {
    return await this.request<any>('/reports/renewals');
  }

  public async getObjectionsReport(): Promise<any> {
    return await this.request<any>('/reports/objections');
  }

  public async getClientRatingsReport(): Promise<any> {
    return await this.request<any>('/reports/client-ratings');
  }
}

export const jellyfishService = new JellyfishService();
