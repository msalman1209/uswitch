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
      shortCode: process.env.JELLYFISH_SHORT_CODE || 'NEPOSOLT'
    };

    console.log(`[Jellyfish Medusa API] Sending POST /searches: ref=${ref}, fuel=${payload.energy}, usage=${payload.usage}, shortCode=${payload.shortCode}`);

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
  }): Promise<any> {
    return await this.request<any>('/dynamic-product-contracts', {
      method: 'POST',
      body: JSON.stringify({
        energy: payload.energy,
        companyName: payload.companyName,
        term: payload.term,
        loa: payload.loaBase64,
        ...(payload.commissionPerUnit !== undefined ? { commissionPerUnit: Number(payload.commissionPerUnit) } : {}),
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
