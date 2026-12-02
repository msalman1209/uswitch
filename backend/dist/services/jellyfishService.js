"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.jellyfishService = exports.JellyfishService = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
class JellyfishService {
    constructor() {
        this.token = null;
        this.tokenExpiry = 0;
    }
    /**
     * Get Base URL dynamically from environment
     */
    getBaseUrl() {
        const url = process.env.JELLYFISH_BASE_URL || 'https://medusa.jellyfish.rest';
        return url.replace(/\/$/, '');
    }
    /**
     * Authenticate with Jellyfish API (POST /auth)
     */
    async authenticate(forceRefresh = false) {
        const email = process.env.JELLYFISH_EMAIL;
        const password = process.env.JELLYFISH_PASSWORD;
        const apiKey = process.env.JELLYFISH_API_KEY;
        const shortCode = process.env.JELLYFISH_SHORT_CODE || 'NEPOSOLT';
        // Return cached token if still valid
        if (!forceRefresh && this.token && Date.now() < this.tokenExpiry) {
            return this.token;
        }
        try {
            const payload = {};
            // Prioritize Partner API Key authentication for official developer API Activity logging
            if (shortCode && apiKey) {
                payload.shortCode = shortCode;
                payload.key = apiKey;
            }
            else if (email && password) {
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
            const data = await response.json();
            this.token = data.data?.token || data.token || data.access_token || null;
            console.log(`[Jellyfish Medusa API] Authenticated successfully as partner (${shortCode})`);
            const expStr = data.data?.exp || data.exp;
            if (expStr) {
                this.tokenExpiry = new Date(expStr).getTime() - 60000;
            }
            else {
                const expiresIn = data.expires_in || 3600;
                this.tokenExpiry = Date.now() + (expiresIn - 60) * 1000;
            }
            return this.token || '';
        }
        catch (err) {
            console.warn('Jellyfish authentication notice:', err.message);
            throw err;
        }
    }
    /**
     * Generic authenticated API request helper
     */
    async request(endpoint, options = {}) {
        let token = await this.authenticate();
        const url = `${this.getBaseUrl()}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            ...(options.headers || {})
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
            const json = (await response.json());
            if (json && json.success === false) {
                const errDetail = typeof json.errors === 'string'
                    ? json.errors
                    : Array.isArray(json.errors)
                        ? json.errors.join(', ')
                        : json.errors && Object.keys(json.errors).length > 0
                            ? JSON.stringify(json.errors)
                            : json.errorCode || 'Request rejected by Jellyfish Medusa API';
                throw new Error(`Jellyfish API [${options.method || 'GET'} ${endpoint}] rejected: ${errDetail}`);
            }
            return json;
        }
        return (await response.text());
    }
    /**
     * Check Auth Token validity (GET /auth/check)
     */
    async checkAuth() {
        try {
            const token = await this.authenticate();
            const response = await fetch(`${this.getBaseUrl()}/auth/check`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            return response.ok;
        }
        catch (err) {
            return false;
        }
    }
    // ==================== SEARCHES ====================
    /**
     * Create an energy search comparison (POST /searches)
     */
    async createSearch(params) {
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
        const resJson = await this.request('/searches', {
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
    async listSearches() {
        try {
            const json = await this.request('/searches');
            return (json.data || json);
        }
        catch (err) {
            return [];
        }
    }
    /**
     * Retrieve full search object and products (GET /searches/:id)
     */
    async getSearch(searchId) {
        const json = await this.request(`/searches/${searchId}`);
        return (json.data || json);
    }
    /**
     * Retrieve search comparison results (GET /searches/:id)
     */
    async getSearchResults(searchId) {
        const data = await this.getSearch(searchId);
        return data?.products || [];
    }
    /**
     * Delete search (DELETE /searches/:id)
     */
    async deleteSearch(searchId) {
        return await this.request(`/searches/${searchId}`, { method: 'DELETE' });
    }
    // ==================== BULK SEARCHES ====================
    async createBulkSearch(data) {
        return await this.request('/bulk-searches', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    async listBulkSearches() {
        try {
            const json = await this.request('/bulk-searches');
            return (json.data || json);
        }
        catch {
            return [];
        }
    }
    async getBulkSearch(id) {
        return await this.request(`/bulk-searches/${id}`);
    }
    async refreshBulkSearch(id) {
        return await this.request(`/bulk-searches/${id}/refresh`, { method: 'POST' });
    }
    async deleteBulkSearch(id) {
        return await this.request(`/bulk-searches/${id}`, { method: 'DELETE' });
    }
    // ==================== CONTRACTS ====================
    /**
     * Create energy switch contract (POST /contracts)
     */
    async createContract(contractData) {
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
        let searchPayload = undefined;
        if (contractData.searchId) {
            if (typeof contractData.searchId === 'object') {
                searchPayload = contractData.searchId;
            }
            else {
                try {
                    const searchData = await this.getSearch(contractData.searchId);
                    if (searchData?.search) {
                        searchPayload = searchData.search;
                    }
                }
                catch {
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
        const payload = {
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
        return await this.request('/contracts', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
    }
    async getContracts(stage = 'Pending') {
        try {
            const json = await this.request(`/contracts?stage=${encodeURIComponent(stage)}`);
            return (json.data || json);
        }
        catch {
            return [];
        }
    }
    async getContract(contractId) {
        return await this.request(`/contracts/${contractId}`);
    }
    async updateContract(contractId, data) {
        return await this.request(`/contracts/${contractId}`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    async getSelectedProduct(contractId) {
        return await this.request(`/contracts/${contractId}/selected-product`);
    }
    async getOnboardingNotes(contractId) {
        return await this.request(`/contracts/${contractId}/onboarding-notes`);
    }
    async getContractClient(contractId) {
        return await this.request(`/contracts/${contractId}/client`);
    }
    async initiateEsign(contractId, signerDetails) {
        return await this.request(`/contracts/${contractId}/esign`, {
            method: 'POST',
            body: JSON.stringify(signerDetails || {})
        });
    }
    async getEsignStatus(contractId) {
        return await this.request(`/contracts/${contractId}/esign/status`);
    }
    async getContractDocument(contractId) {
        const token = await this.authenticate();
        return await fetch(`${this.getBaseUrl()}/contracts/${contractId}/document`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
    }
    async uploadContractDocument(contractId, data) {
        return await this.request(`/contracts/${contractId}/document`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    // ==================== DYNAMIC PRODUCT CONTRACTS ====================
    /**
     * Generate a valid PDF buffer (base64) for LOA and signed supply contract uploads
     */
    buildContractPdfBase64(lines) {
        const sanitize = (s) => String(s || '')
            .replace(/[^\x20-\x7E]/g, ' ')
            .replace(/\\/g, '\\\\')
            .replace(/\(/g, '\\(')
            .replace(/\)/g, '\\)');
        const textOps = ['BT', '/F1 11 Tf', '48 760 Td', '15 TL'];
        lines.slice(0, 42).forEach((line, idx) => {
            if (idx === 0) {
                textOps.push(`(${sanitize(line)}) Tj`);
            }
            else {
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
        const offsets = [0];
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
    async getDynamicContracts(stage = 'Pending') {
        try {
            const json = await this.request(`/dynamic-product-contracts?stage=${encodeURIComponent(stage)}`);
            return (json.data || json);
        }
        catch {
            return [];
        }
    }
    async createDynamicContract(payload) {
        return await this.request('/dynamic-product-contracts', {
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
    async getDynamicContract(contractId) {
        return await this.request(`/dynamic-product-contracts/${contractId}`);
    }
    async updateDynamicContract(contractId, data) {
        return await this.request(`/dynamic-product-contracts/${contractId}`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    async getDynamicContractMeters(contractId) {
        return await this.request(`/dynamic-product-contracts/${contractId}/meters`);
    }
    async getDynamicContractOnboardingNotes(contractId) {
        return await this.request(`/dynamic-product-contracts/${contractId}/onboarding-notes`);
    }
    async initiateDynamicContractEsign(contractId, signerDetails) {
        return await this.request(`/dynamic-product-contracts/${contractId}/esign`, {
            method: 'POST',
            body: JSON.stringify(signerDetails || {})
        });
    }
    async getDynamicContractEsignStatus(contractId) {
        return await this.request(`/dynamic-product-contracts/${contractId}/esign/status`);
    }
    async getDynamicContractDocument(contractId) {
        const token = await this.authenticate();
        return await fetch(`${this.getBaseUrl()}/dynamic-product-contracts/${contractId}/document`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
    }
    async uploadDynamicContractDocument(contractId, fileBase64) {
        return await this.request(`/dynamic-product-contracts/${contractId}/document`, {
            method: 'POST',
            body: JSON.stringify({ file: fileBase64 })
        });
    }
    async refreshDynamicContractRates(contractId) {
        return await this.request(`/dynamic-product-contracts/${contractId}/refresh-rates`, {
            method: 'POST'
        });
    }
    // ==================== RENEWAL CONTRACTS ====================
    async getRenewalContracts() {
        try {
            const json = await this.request('/renewal-contracts');
            return (json.data || json);
        }
        catch {
            return [];
        }
    }
    async createRenewalContract(data) {
        return await this.request('/renewal-contracts', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    async getRenewalContract(id) {
        return await this.request(`/renewal-contracts/${id}`);
    }
    async updateRenewalContract(id, data) {
        return await this.request(`/renewal-contracts/${id}`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    async getRenewalSelectedProduct(id) {
        return await this.request(`/renewal-contracts/${id}/selected-product`);
    }
    async initiateRenewalEsign(id, details) {
        return await this.request(`/renewal-contracts/${id}/esign`, {
            method: 'POST',
            body: JSON.stringify(details || {})
        });
    }
    async getRenewalEsignStatus(id) {
        return await this.request(`/renewal-contracts/${id}/esign/status`);
    }
    async getRenewalContractDocument(id) {
        const token = await this.authenticate();
        return await fetch(`${this.getBaseUrl()}/renewal-contracts/${id}/document`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
    }
    async uploadRenewalContractDocument(id, data) {
        return await this.request(`/renewal-contracts/${id}/document`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    // ==================== BULK CONTRACTS ====================
    async getBulkContracts() {
        try {
            const json = await this.request('/bulk-contracts');
            return (json.data || json);
        }
        catch {
            return [];
        }
    }
    async createBulkContract(data) {
        return await this.request('/bulk-contracts', {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    async getBulkContract(id) {
        return await this.request(`/bulk-contracts/${id}`);
    }
    async updateBulkContract(id, data) {
        return await this.request(`/bulk-contracts/${id}`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    async getBulkContractMeters(id) {
        return await this.request(`/bulk-contracts/${id}/meters`);
    }
    async getBulkContractDocument(id) {
        const token = await this.authenticate();
        return await fetch(`${this.getBaseUrl()}/bulk-contracts/${id}/document`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
    }
    async uploadBulkContractDocument(id, data) {
        return await this.request(`/bulk-contracts/${id}/document`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }
    // ==================== CLIENTS ====================
    async getClients() {
        try {
            const json = await this.request('/clients');
            return (json.data || json);
        }
        catch {
            return [];
        }
    }
    async getClientById(id) {
        return await this.request(`/clients/${id}`);
    }
    async getClientBills(id) {
        return await this.request(`/clients/${id}/bills`);
    }
    async getClientBillLines(id, bid) {
        return await this.request(`/clients/${id}/bills/${bid}/lines`);
    }
    async searchClient(id, query) {
        return await this.request(`/clients/${id}/search${query ? `?query=${encodeURIComponent(query)}` : ''}`);
    }
    // ==================== PAYOUTS ====================
    async getPayouts() {
        try {
            const json = await this.request('/payouts');
            return (json.data || json);
        }
        catch {
            return [];
        }
    }
    async getPayout(id) {
        return await this.request(`/payouts/${id}`);
    }
    async getPayoutsOnHold() {
        try {
            const json = await this.request('/payouts/on-hold');
            return (json.data || json);
        }
        catch {
            return [];
        }
    }
    // ==================== REPORTS ====================
    async getRenewalsReport() {
        return await this.request('/reports/renewals');
    }
    async getObjectionsReport() {
        return await this.request('/reports/objections');
    }
    async getClientRatingsReport() {
        return await this.request('/reports/client-ratings');
    }
}
exports.JellyfishService = JellyfishService;
exports.jellyfishService = new JellyfishService();
