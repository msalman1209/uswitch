'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Mail,
  MapPin,
  Zap,
  Flame,
  Building,
  Home,
  CreditCard,
  Search,
  RefreshCw,
  ShieldCheck,
  KeyRound,
  LogIn,
  LogOut,
  Lock,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Clock,
  Sparkles,
  Phone,
  Wifi,
  Download,
  LayoutDashboard,
  ExternalLink,
} from 'lucide-react';

import { API_BASE, parseJsonResponse } from '@/lib/api';
import { clearAuthSession, getAuthToken, getStoredUser, setAuthSession } from '@/lib/auth';

interface SavedDealSummary {
  id: number | string;
  supplierName: string;
  planName: string;
  costMonthly: number | string;
  costAnnual: number | string;
  savingAnnual: number | string;
  status: string;
  createdAt?: string;
}

interface AdminLead {
  id: number | string;
  type?: 'energy' | 'broadband' | 'card-machine' | 'gas-quote' | 'change-of-tenancy';
  createdAt?: string;
  customerType: 'residential' | 'business';
  isBusiness: boolean;
  email: string | null;
  userName: string | null;
  phone: string | null;
  userId: number | null;
  postcode: string | null;
  address: string | null;
  fuelType: string;
  currentSupplier: string | null;
  elecSupplier: string | null;
  gasSupplier: string | null;
  sameSupplier: boolean | null;
  paymentMethod: string | null;
  usageType: string | null;
  propertySize: string | null;
  elecUsage: number | null;
  gasUsage: number | null;
  businessName: string | null;
  businessType: string | null;
  companyNumber: string | null;
  vatNumber: string | null;
  sector: string | null;
  contractEndDate: string | null;
  signatoryName: string | null;
  signatoryRole: string | null;
  mpan?: string | null;
  mprn?: string | null;
  currentPlanName?: string | null;
  currentProvider?: string | null;
  contractStatus?: string | null;
  setupCost?: number | null;
  providerName?: string | null;
  planName?: string | null;
  terminalName?: string | null;
  monthlyTurnover?: string | null;
  monthlyTurnoverValue?: number | null;
  avgTransactionValue?: number | null;
  authorised?: boolean | null;
  leadSource?: string | null;
  gasQuoteReason?: string | null;
  moveType?: string | null;
  moveDate?: string | null;
  services?: string[] | null;
  elecReading?: string | null;
  gasReading?: string | null;
  broadbandProvider?: string | null;
  landlordName?: string | null;
  landlordContact?: string | null;
  cotNotes?: string | null;
  cotDocuments?: Array<{ index: number; kind: string; fileName: string; mimeType: string; sizeBytes: number | null }>;
  baselineMonthly: number | null;
  baselineAnnual: number | null;
  dealsCount: number;
  topDeal: {
    supplierName: string;
    providerName?: string | null;
    planName: string;
    costMonthly: number;
    costAnnual: number;
    savingAnnual: number;
    estMonthlyCost?: number | null;
    speedMbps?: number | null;
    contractLength?: number | null;
    rate?: string | null;
    monthlyFee?: string | null;
  } | null;
  savedDeals: SavedDealSummary[];
  inputData?: Record<string, any>;
}

const ADMIN_KEY_STORAGE = 'nexgen_admin_key';

function formatFuelLabel(fuel?: string | null) {
  if (fuel === 'electricity') return 'Electricity Only';
  if (fuel === 'gas') return 'Gas Only';
  return 'Dual Fuel (Elec & Gas)';
}

function formatPaymentLabel(pm?: string | null) {
  if (!pm) return '—';
  if (pm === 'monthly-direct-debit') return 'Monthly Direct Debit';
  if (pm === 'pay-on-receipt') return 'Pay on Receipt';
  if (pm === 'prepayment') return 'Prepayment Meter';
  return pm.replace(/-/g, ' ');
}

function formatPropertyLabel(size?: string | null, isBusiness?: boolean) {
  if (!size) return '—';
  if (isBusiness) {
    if (size === 'small' || size === 'micro') return 'Micro / Small Business';
    if (size === 'large') return 'Large Commercial';
    return 'Medium SME';
  }
  if (size === 'small') return '1 - 2 Bedrooms';
  if (size === 'large') return '4+ Bedrooms';
  return '3 Bedrooms (Medium)';
}

function formatDateTime(iso?: string) {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// One section per service, always in this sequence on the admin page.
const LEAD_SECTIONS = [
  { key: 'energy', title: 'Energy', color: '#3730a3', bg: '#eef2ff', blurb: 'Gas & electricity comparisons and switches' },
  { key: 'gas-quote', title: 'Gas Quotes', color: '#92400e', bg: '#fffbeb', blurb: 'Manual gas quote requests (no live tariffs returned)' },
  { key: 'broadband', title: 'Broadband', color: '#9a3412', bg: '#fff7ed', blurb: 'Broadband deal quote requests' },
  { key: 'card-machine', title: 'Card Machines', color: '#9d174d', bg: '#fdf2f8', blurb: 'Card terminal quote requests' },
  { key: 'change-of-tenancy', title: 'Change of Tenancy (COT)', color: '#166534', bg: '#f0fdf4', blurb: 'Move-in / move-out requests with documents' },
] as const;

// Every saved detail for a lead, in proper sequence: who, where, what they
// asked for, then the deal/documents. Empty values are skipped.
function leadDetailRows(lead: AdminLead): Array<[string, string]> {
  const rows: Array<[string, string | null | undefined]> = [
    ['Lead ID', `#${lead.id}`],
    ['Submitted', formatDateTime(lead.createdAt)],
    ['Name', lead.userName],
    ['Email', lead.email],
    ['Phone', lead.phone],
    ['Customer Type', lead.isBusiness ? 'Business' : 'Home'],
    ['Business Name', lead.businessName],
    ['Business Type', lead.businessType],
    ['Company Number', lead.companyNumber],
    ['VAT Number', lead.vatNumber],
    ['Sector', lead.sector],
    ['Signatory', lead.signatoryName ? `${lead.signatoryName}${lead.signatoryRole ? ` (${lead.signatoryRole})` : ''}` : null],
    ['Postcode', lead.postcode],
    ['Address', lead.address],
  ];
  const type = lead.type || 'energy';
  if (type === 'energy' || type === 'gas-quote') {
    rows.push(
      ['Fuel', formatFuelLabel(lead.fuelType)],
      ['Electricity Supplier', lead.elecSupplier],
      ['Gas Supplier', lead.gasSupplier],
      ['Current Plan', lead.currentPlanName],
      ['Payment Method', lead.paymentMethod ? formatPaymentLabel(lead.paymentMethod) : null],
      ['Property / Business Size', lead.propertySize ? formatPropertyLabel(lead.propertySize, lead.isBusiness) : null],
      ['Usage Type', lead.usageType],
      ['Electricity Usage', lead.elecUsage ? `${Number(lead.elecUsage).toLocaleString()} kWh/yr` : null],
      ['Gas Usage', lead.gasUsage ? `${Number(lead.gasUsage).toLocaleString()} kWh/yr` : null],
      ['MPAN (Electricity Meter)', lead.mpan],
      ['MPRN (Gas Meter)', lead.mprn],
      ['Contract End / Renewal', lead.contractEndDate],
      ['Tariffs Quoted', lead.dealsCount ? String(lead.dealsCount) : null],
      ['Top Deal', lead.topDeal ? `${lead.topDeal.supplierName} — ${lead.topDeal.planName}` : null],
      ['Top Deal Price', lead.topDeal ? `£${Number(lead.topDeal.costMonthly).toFixed(2)}/mo · £${Number(lead.topDeal.costAnnual).toFixed(2)}/yr` : null],
      ['Baseline', lead.baselineMonthly ? `£${lead.baselineMonthly}/mo` : null],
      ['Gas Quote Reason', lead.gasQuoteReason],
    );
  } else if (type === 'broadband') {
    rows.push(
      ['Current Provider', lead.currentProvider],
      ['Contract Status', lead.contractStatus],
      ['Chosen Provider', lead.providerName || lead.topDeal?.providerName],
      ['Chosen Plan', lead.planName || lead.topDeal?.planName],
      ['Speed', lead.topDeal?.speedMbps != null ? `${lead.topDeal.speedMbps} Mbps` : null],
      ['Monthly Price', lead.topDeal ? `£${Number(lead.topDeal.costMonthly).toFixed(2)}/mo` : null],
      ['Setup Cost', lead.setupCost != null ? `£${Number(lead.setupCost).toFixed(2)}` : null],
      ['Contract Length', lead.topDeal?.contractLength != null ? `${lead.topDeal.contractLength} months` : null],
    );
  } else if (type === 'card-machine') {
    rows.push(
      ['Monthly Card Turnover', lead.monthlyTurnover || (lead.monthlyTurnoverValue != null ? `£${Number(lead.monthlyTurnoverValue).toLocaleString()}/mo` : null)],
      ['Average Transaction', lead.avgTransactionValue != null ? `£${lead.avgTransactionValue}` : null],
      ['Chosen Provider', lead.providerName || lead.topDeal?.providerName],
      ['Chosen Terminal', lead.terminalName || lead.topDeal?.planName],
      ['Transaction Rate', lead.topDeal?.rate],
      ['Monthly Fee', lead.topDeal?.monthlyFee],
      ['Estimated Cost', lead.topDeal?.estMonthlyCost != null ? `£${Number(lead.topDeal.estMonthlyCost).toFixed(2)}/mo` : null],
    );
  } else if (type === 'change-of-tenancy') {
    rows.push(
      ['Move Type', lead.moveType === 'move-out' ? 'Moving Out' : lead.moveType === 'move-in' ? 'Moving In' : lead.moveType],
      ['Move Date', lead.moveDate],
      ['Services', (lead.services || []).join(', ') || null],
      ['Electricity Meter Reading', lead.elecReading],
      ['Current Electricity Supplier', lead.elecSupplier],
      ['Gas Meter Reading', lead.gasReading],
      ['Current Gas Supplier', lead.gasSupplier],
      ['Broadband Provider', lead.broadbandProvider],
      ['Landlord / Agent', lead.landlordName],
      ['Landlord Contact', lead.landlordContact],
      ['Notes', lead.cotNotes],
      ['Authorised NexGen to Act', lead.authorised ? 'Yes' : null],
      ['Documents', (lead.cotDocuments || []).map((d) => `${d.kind.replace(/-/g, ' ')} (${d.fileName})`).join(', ') || null],
    );
  }
  rows.push(['Lead Source', lead.leadSource]);
  return rows.filter((r): r is [string, string] => Boolean(r[1] && String(r[1]).trim()));
}

export default function AdminLeadsPage() {
  const [leads, setLeads] = useState<AdminLead[]>([]);
  const [source, setSource] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginMethod, setLoginMethod] = useState<'email' | 'key'>('email');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [adminKeyConfigured, setAdminKeyConfigured] = useState(false);
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [fetchError, setFetchError] = useState('');
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'residential' | 'business' | 'with_email'>('all');
  const [expandedId, setExpandedId] = useState<string | number | null>(null);
  const [activeSection, setActiveSection] = useState<'all' | (typeof LEAD_SECTIONS)[number]['key']>('all');

  const fetchLeads = useCallback(async (overrideAdminKey?: string) => {
    setLoading(true);
    setFetchError('');
    setAuthError('');

    const token = getAuthToken();
    const storedKey =
      overrideAdminKey ??
      (typeof window !== 'undefined' ? sessionStorage.getItem(ADMIN_KEY_STORAGE) || '' : '');

    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (storedKey) headers['x-admin-key'] = storedKey;

    try {
      const response = await fetch(`${API_BASE}/admin/leads`, {
        headers,
        cache: 'no-store',
      });
      const data = await parseJsonResponse<any>(response);

      if (response.status === 401) {
        setAuthRequired(true);
        setAdminKeyConfigured(Boolean(data?.adminKeyConfigured));
        setLeads([]);
        return;
      }

      if (!response.ok) {
        throw new Error(data?.error || 'Failed to load admin submissions');
      }

      setAuthRequired(false);
      setLeads(Array.isArray(data?.leads) ? data.leads : []);
      setSource(data?.source || 'database');
    } catch (err: any) {
      setFetchError(err?.message || 'Unable to connect to admin API.');
      setAuthRequired(true);
    } finally {
      setLoading(false);
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    const user = getStoredUser() as { email?: string } | null;
    setSignedInEmail(typeof user?.email === 'string' ? user.email : null);
    fetchLeads();
  }, [fetchLeads]);

  // Download a document attached to a Change of Tenancy lead (admin auth
  // headers required, so fetch as blob instead of a plain link).
  const downloadCotDocument = async (leadId: number | string, index: number, fileName: string) => {
    const token = getAuthToken();
    const storedKey = typeof window !== 'undefined' ? sessionStorage.getItem(ADMIN_KEY_STORAGE) || '' : '';
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (storedKey) headers['x-admin-key'] = storedKey;
    try {
      const response = await fetch(`${API_BASE}/admin/leads/${leadId}/documents/${index}`, { headers });
      if (!response.ok) throw new Error('Document download failed.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setFetchError(err?.message || 'Document download failed.');
    }
  };

  const handleAdminEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) {
      setAuthError('Please enter your admin email and password.');
      return;
    }
    setAuthError('');
    setLoggingIn(true);
    try {
      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      const loginData = await parseJsonResponse<any>(loginRes);
      if (!loginRes.ok || !loginData?.token) {
        setAuthError(loginData?.error || 'Invalid email or password.');
        return;
      }
      // Signed in as a normal account is not enough: the account email must
      // be an admin email on the backend, verified before opening the panel.
      const verifyRes = await fetch(`${API_BASE}/admin/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginData.token}` },
        body: JSON.stringify({}),
      });
      const verifyData = await parseJsonResponse<any>(verifyRes);
      if (!verifyRes.ok || !verifyData?.authorized) {
        clearAuthSession();
        setAuthError('This account is not an admin account, so the admin panel cannot open with it.');
        return;
      }
      setAuthSession(loginData.token, loginData.user);
      setSignedInEmail(loginEmail.trim());
      setLoginPassword('');
      await fetchLeads();
    } catch (err: any) {
      setAuthError(err?.message || 'Login failed. Please try again.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleAdminLogout = () => {
    if (typeof window !== 'undefined') sessionStorage.removeItem(ADMIN_KEY_STORAGE);
    clearAuthSession();
    setSignedInEmail(null);
    setLeads([]);
    setAdminKeyInput('');
    setAuthError('');
    setAuthRequired(true);
  };

  const handleVerifyAdminKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = adminKeyInput.trim();
    if (!trimmed) {
      setAuthError('Please enter your Admin Key.');
      return;
    }
    setAuthError('');
    setLoggingIn(true);
    try {
      const res = await fetch(`${API_BASE}/admin/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminKey: trimmed }),
      });
      const data = await parseJsonResponse<any>(res);
      if (!res.ok || !data?.authorized) {
        setAuthError(data?.error || 'Invalid Admin Key.');
        return;
      }
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(ADMIN_KEY_STORAGE, trimmed);
      }
      await fetchLeads(trimmed);
    } catch (err: any) {
      setAuthError(err?.message || 'Verification failed.');
    } finally {
      setLoggingIn(false);
    }
  };

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (typeFilter === 'residential' && lead.isBusiness) return false;
      if (typeFilter === 'business' && !lead.isBusiness) return false;
      if (typeFilter === 'with_email' && !lead.email) return false;

      if (!q) return true;
      const haystack = [
        lead.email,
        lead.phone,
        lead.userName,
        lead.postcode,
        lead.address,
        lead.currentSupplier,
        lead.elecSupplier,
        lead.gasSupplier,
        lead.businessName,
        lead.paymentMethod,
        lead.propertySize,
        lead.inputData?.providerName,
        lead.inputData?.terminalName,
        lead.inputData?.businessType,
        lead.inputData?.monthlyTurnover,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [leads, searchQuery, typeFilter]);

  const stats = useMemo(() => {
    const total = leads.length;
    const home = leads.filter((l) => (!l.type || l.type === 'energy') && !l.isBusiness).length;
    const business = leads.filter((l) => (!l.type || l.type === 'energy') && l.isBusiness).length;
    const broadband = leads.filter((l) => l.type === 'broadband').length;
    const cardMachine = leads.filter((l) => l.type === 'card-machine').length;
    const gasQuote = leads.filter((l) => l.type === 'gas-quote').length;
    const changeOfTenancy = leads.filter((l) => l.type === 'change-of-tenancy').length;
    const withEmail = leads.filter((l) => Boolean(l.email)).length;
    return { total, home, business, broadband, cardMachine, gasQuote, changeOfTenancy, withEmail };
  }, [leads]);

  // Admin route gate: nothing of the panel renders until an admin login is
  // verified by the backend (admin email account or Admin Key).
  if (!authChecked) {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #001f44 0%, #0a346e 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
        <p style={{ color: '#e2e8f0', fontWeight: 700, fontSize: '1rem' }}>Checking admin access…</p>
      </div>
    );
  }

  if (authRequired) {
    const tabStyle = (active: boolean): React.CSSProperties => ({
      flex: 1, padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
      border: active ? '2px solid #00b050' : '1px solid #cbd5e1',
      background: active ? '#f0fdf4' : '#ffffff',
      color: active ? '#166534' : '#334155', fontWeight: 800, fontSize: '0.88rem',
    });
    const inputStyle: React.CSSProperties = {
      width: '100%', padding: '12px 14px', borderRadius: '10px',
      border: '1px solid #cbd5e1', fontSize: '0.95rem', boxSizing: 'border-box',
    };
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #001f44 0%, #0a346e 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
        <div style={{ width: '100%', maxWidth: '440px', background: '#ffffff', borderRadius: '18px', padding: '34px 30px', boxShadow: '0 20px 50px rgba(0,0,0,0.35)' }}>
          <div style={{ textAlign: 'center', marginBottom: '22px' }}>
            <div style={{ width: '54px', height: '54px', borderRadius: '16px', background: '#ecfdf5', color: '#00b050', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
              <Lock size={26} />
            </div>
            <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: '#0f172a' }}>Admin Login</h1>
            <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
              NexGen Power Solutions — sign in to open the admin panel.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '18px' }}>
            <button type="button" style={tabStyle(loginMethod === 'email')} onClick={() => { setLoginMethod('email'); setAuthError(''); }}>
              Email &amp; Password
            </button>
            <button type="button" style={tabStyle(loginMethod === 'key')} onClick={() => { setLoginMethod('key'); setAuthError(''); }}>
              Admin Key
            </button>
          </div>

          {loginMethod === 'email' ? (
            <form onSubmit={handleAdminEmailLogin} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label htmlFor="admin-email" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Admin Email</label>
                <input id="admin-email" type="email" autoComplete="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="you@nexgenpower.uk" style={inputStyle} />
              </div>
              <div>
                <label htmlFor="admin-password" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Password</label>
                <input id="admin-password" type="password" autoComplete="current-password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Your password" style={inputStyle} />
              </div>
              <button type="submit" disabled={loggingIn} style={{ background: '#00b050', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '13px 18px', fontWeight: 800, fontSize: '0.95rem', cursor: loggingIn ? 'not-allowed' : 'pointer', opacity: loggingIn ? 0.65 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <LogIn size={18} /> {loggingIn ? 'Signing in…' : 'Sign In to Admin'}
              </button>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8', textAlign: 'center' }}>
                Only admin accounts can open this panel. A normal customer login will not work here.
              </p>
            </form>
          ) : (
            <form onSubmit={handleVerifyAdminKey} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label htmlFor="admin-key-input" style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>Admin Key</label>
                <input id="admin-key-input" type="password" autoComplete="off" value={adminKeyInput} onChange={(e) => setAdminKeyInput(e.target.value)} placeholder="Enter ADMIN_KEY" style={inputStyle} />
              </div>
              <button type="submit" disabled={loggingIn} style={{ background: '#00b050', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '13px 18px', fontWeight: 800, fontSize: '0.95rem', cursor: loggingIn ? 'not-allowed' : 'pointer', opacity: loggingIn ? 0.65 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                <KeyRound size={18} /> {loggingIn ? 'Checking…' : 'Unlock Admin'}
              </button>
              {!adminKeyConfigured && (
                <p style={{ margin: 0, fontSize: '0.78rem', color: '#b45309', textAlign: 'center' }}>
                  Admin Key is not configured on the backend yet — use Email &amp; Password, or set ADMIN_KEY in backend env.
                </p>
              )}
            </form>
          )}

          {authError && (
            <p style={{ margin: '14px 0 0', fontSize: '0.86rem', color: '#dc2626', fontWeight: 700, textAlign: 'center' }}>{authError}</p>
          )}
          {fetchError && (
            <p style={{ margin: '14px 0 0', fontSize: '0.86rem', color: '#dc2626', fontWeight: 700, textAlign: 'center' }}>{fetchError}</p>
          )}

          <p style={{ margin: '20px 0 0', textAlign: 'center' }}>
            <Link href="/" style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600, textDecoration: 'none' }}>← Back to website</Link>
          </p>
        </div>
      </div>
    );
  }


  const sectionCounts: Record<string, number> = {
    all: leads.length,
    energy: stats.home + stats.business,
    'gas-quote': stats.gasQuote,
    broadband: stats.broadband,
    'card-machine': stats.cardMachine,
    'change-of-tenancy': stats.changeOfTenancy,
  };
  const sectionIcons: Record<string, React.ReactNode> = {
    all: <LayoutDashboard size={18} />,
    energy: <Zap size={18} />,
    'gas-quote': <Flame size={18} />,
    broadband: <Wifi size={18} />,
    'card-machine': <CreditCard size={18} />,
    'change-of-tenancy': <KeyRound size={18} />,
  };
  const navItems = [
    { key: 'all' as const, title: 'Dashboard' },
    ...LEAD_SECTIONS.map((sec) => ({ key: sec.key as typeof activeSection, title: sec.title })),
  ];
  const activeTitle = activeSection === 'all' ? 'Dashboard — All Leads' : LEAD_SECTIONS.find((sec) => sec.key === activeSection)?.title;

  return (
    <div className="admin-shell">
      <style>{`
        .admin-shell { display: flex; min-height: 100vh; background: #f8fafc; }
        .admin-sidebar { width: 264px; flex-shrink: 0; background: linear-gradient(180deg, #001f44 0%, #0a346e 100%); color: #ffffff; padding: 24px 16px; position: sticky; top: 0; height: 100vh; overflow-y: auto; display: flex; flex-direction: column; gap: 4px; box-sizing: border-box; }
        .admin-main { flex: 1; min-width: 0; padding: 28px; box-sizing: border-box; }
        .admin-nav-btn { display: flex; align-items: center; gap: 10px; width: 100%; padding: 11px 12px; border-radius: 10px; border: none; background: transparent; color: #cbd5e1; font-weight: 700; font-size: 0.92rem; cursor: pointer; text-align: left; }
        .admin-nav-btn:hover { background: rgba(255,255,255,0.08); color: #ffffff; }
        .admin-nav-btn.active { background: #00b050; color: #ffffff; }
        .admin-nav-count { margin-left: auto; background: rgba(255,255,255,0.16); color: #ffffff; font-size: 0.76rem; font-weight: 800; padding: 2px 9px; border-radius: 999px; }
        .admin-nav-btn.active .admin-nav-count { background: rgba(255,255,255,0.28); }
        @media (max-width: 860px) {
          .admin-shell { flex-direction: column; }
          .admin-sidebar { width: 100%; height: auto; position: static; padding: 16px; }
          .admin-main { padding: 18px 14px; }
        }
      `}</style>

      {/* Sidebar — everything is controlled from here */}
      <aside className="admin-sidebar">
        <div style={{ padding: '2px 8px 18px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(0,176,80,0.2)', border: '1px solid rgba(0,176,80,0.45)', color: '#86efac', fontSize: '0.74rem', fontWeight: 700, padding: '4px 11px', borderRadius: '999px', marginBottom: '10px' }}>
            <ShieldCheck size={13} /> ADMIN PORTAL
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, lineHeight: 1.25 }}>NexGen Power Solutions</div>
          <div style={{ color: '#94a3b8', fontSize: '0.84rem', marginTop: '4px' }}>Customer leads &amp; comparisons</div>
        </div>

        <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.08em', color: '#7d93b2', padding: '6px 12px 4px' }}>SECTIONS</div>
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`admin-nav-btn${activeSection === item.key ? ' active' : ''}`}
            onClick={() => setActiveSection(item.key)}
          >
            {sectionIcons[item.key]}
            <span>{item.title}</span>
            <span className="admin-nav-count">{sectionCounts[item.key] ?? 0}</span>
          </button>
        ))}

        <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.08em', color: '#7d93b2', padding: '16px 12px 4px' }}>FILTER</div>
        {[
          { key: 'all', label: 'All Leads' },
          { key: 'with_email', label: 'With Email' },
          { key: 'residential', label: 'Home' },
          { key: 'business', label: 'Business' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`admin-nav-btn${typeFilter === tab.key ? ' active' : ''}`}
            onClick={() => setTypeFilter(tab.key as any)}
          >
            <span style={{ width: 18, textAlign: 'center' }}>{typeFilter === tab.key ? '●' : '○'}</span>
            <span>{tab.label}</span>
          </button>
        ))}

        <div style={{ marginTop: 'auto', paddingTop: '20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {signedInEmail && (
            <div style={{ fontSize: '0.82rem', color: '#cbd5e1', background: 'rgba(255,255,255,0.08)', padding: '10px 12px', borderRadius: '10px', wordBreak: 'break-all' }}>
              Signed in<br /><strong style={{ color: '#ffffff' }}>{signedInEmail}</strong>
            </div>
          )}
          <button type="button" className="admin-nav-btn" onClick={() => fetchLeads()} disabled={loading}>
            <RefreshCw size={18} /><span>{loading ? 'Refreshing…' : 'Refresh Leads'}</span>
          </button>
          <Link href="/" className="admin-nav-btn" style={{ textDecoration: 'none', boxSizing: 'border-box' }}>
            <ExternalLink size={18} /><span>View Website</span>
          </Link>
          <button type="button" className="admin-nav-btn" onClick={handleAdminLogout}>
            <LogOut size={18} /><span>Logout</span>
          </button>
          {source && <div style={{ fontSize: '0.74rem', color: '#7d93b2', padding: '2px 12px' }}>Data source: {source}</div>}
        </div>
      </aside>

      {/* Main content */}
      <main className="admin-main">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '22px' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: '#0f172a' }}>{activeTitle}</h1>
            <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: '0.92rem' }}>
              {activeSection === 'all'
                ? 'Every energy, gas-quote, broadband, card-machine & change-of-tenancy submission, section by section.'
                : LEAD_SECTIONS.find((sec) => sec.key === activeSection)?.blurb}
            </p>
          </div>
          <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
            <Search size={17} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, phone, postcode, business..."
              style={{ width: '100%', padding: '11px 14px 11px 38px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem', boxSizing: 'border-box', background: '#ffffff' }}
            />
          </div>
        </div>

        <>
            {/* Section summary (dashboard only) — tap a card to open that section */}
            {activeSection === 'all' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '24px' }}>
              {[
                { label: 'Total Leads', value: stats.total, color: '#001f44', target: 'all' as const },
                { label: 'Energy', value: stats.home + stats.business, color: '#3730a3', target: 'energy' as const },
                { label: 'Gas Quotes', value: stats.gasQuote, color: '#b45309', target: 'gas-quote' as const },
                { label: 'Broadband', value: stats.broadband, color: '#ea580c', target: 'broadband' as const },
                { label: 'Card Machines', value: stats.cardMachine, color: '#be185d', target: 'card-machine' as const },
                { label: 'Change of Tenancy', value: stats.changeOfTenancy, color: '#166534', target: 'change-of-tenancy' as const },
              ].map((card) => (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => setActiveSection(card.target)}
                  style={{
                    background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0',
                    padding: '18px 20px', textAlign: 'left', cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b' }}>{card.label}</div>
                  <div style={{ fontSize: '1.8rem', fontWeight: 800, color: card.color, marginTop: '4px' }}>{card.value}</div>
                </button>
              ))}
            </div>

            )}

            {fetchError && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '14px 18px', borderRadius: '12px', marginBottom: '18px', fontWeight: 600 }}>
                {fetchError}
              </div>
            )}

            {/* Leads List */}
            {loading ? (
              <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '48px', textAlign: 'center', color: '#64748b', fontWeight: 600 }}>
                Loading customer submissions...
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '40px' }}>
                {LEAD_SECTIONS.filter((section) => activeSection === 'all' || section.key === activeSection).map((section) => {
                  const sectionLeads = filteredLeads.filter((l) => (l.type || 'energy') === section.key);
                  return (
                    <section key={section.key} id={`section-${section.key}`} style={{ scrollMarginTop: '90px' }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
                        <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: section.color }}>{section.title}</h2>
                        <span style={{ background: section.bg, color: section.color, fontWeight: 800, fontSize: '0.82rem', padding: '3px 11px', borderRadius: '999px' }}>
                          {sectionLeads.length} {sectionLeads.length === 1 ? 'lead' : 'leads'}
                        </span>
                        <span style={{ color: '#64748b', fontSize: '0.86rem' }}>{section.blurb}</span>
                      </div>
                      {sectionLeads.length === 0 ? (
                        <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px dashed #cbd5e1', padding: '26px', textAlign: 'center', color: '#94a3b8', fontWeight: 600 }}>
                          No {section.title} leads yet.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                          {sectionLeads.map((lead) => {
                  const isExpanded = expandedId === lead.id;
                  return (
                    <div
                      key={String(lead.id)}
                      style={{
                        background: '#ffffff',
                        borderRadius: '16px',
                        border: '1px solid #e2e8f0',
                        padding: '20px',
                        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)',
                      }}
                    >
                      {/* Top Header Row: Email + Badges + Timestamp */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid #f1f5f9' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '7px',
                              background: lead.email ? '#ecfdf5' : '#f1f5f9',
                              color: lead.email ? '#065f46' : '#475569',
                              border: `1px solid ${lead.email ? '#a7f3d0' : '#cbd5e1'}`,
                              padding: '6px 12px',
                              borderRadius: '10px',
                              fontWeight: 700,
                              fontSize: '0.92rem',
                            }}
                          >
                            <Mail size={15} />
                            {lead.email || 'No email captured'}
                          </span>

                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              background: lead.isBusiness ? '#f3e8ff' : '#e0f2fe',
                              color: lead.isBusiness ? '#6b21a8' : '#075985',
                              padding: '5px 11px',
                              borderRadius: '999px',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                            }}
                          >
                            {lead.isBusiness ? <Building size={14} /> : <Home size={14} />}
                            {lead.isBusiness ? 'Business' : 'Home Energy'}
                          </span>

                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              background: lead.type === 'broadband' ? '#fff7ed' : lead.type === 'card-machine' ? '#fdf2f8' : lead.type === 'gas-quote' ? '#fffbeb' : lead.type === 'change-of-tenancy' ? '#f0fdf4' : '#eef2ff',
                              color: lead.type === 'broadband' ? '#9a3412' : lead.type === 'card-machine' ? '#9d174d' : lead.type === 'gas-quote' ? '#92400e' : lead.type === 'change-of-tenancy' ? '#166534' : '#3730a3',
                              padding: '5px 11px',
                              borderRadius: '999px',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                            }}
                          >
                            {lead.type === 'broadband' ? 'Broadband' : lead.type === 'card-machine' ? 'Card Machines' : lead.type === 'gas-quote' ? 'Gas Quote' : lead.type === 'change-of-tenancy' ? 'Change of Tenancy' : 'Energy'}
                          </span>

                          {lead.phone && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '7px',
                                background: '#eff6ff',
                                color: '#1e40af',
                                border: '1px solid #bfdbfe',
                                padding: '6px 12px',
                                borderRadius: '10px',
                                fontWeight: 700,
                                fontSize: '0.92rem',
                              }}
                            >
                              <Phone size={15} />
                              {lead.phone}
                            </span>
                          )}

                          {lead.userName && (
                            <span style={{ fontSize: '0.86rem', color: '#334155', fontWeight: 600 }}>
                              {lead.userName}
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: '#64748b', fontSize: '0.82rem' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <Clock size={14} /> {formatDateTime(lead.createdAt)}
                          </span>
                          <span style={{ color: '#94a3b8' }}>#{lead.id}</span>
                        </div>
                      </div>

                      {(!lead.type || lead.type === 'energy') && (
                      <>
                      {/* Selection Grid */}
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                          gap: '14px',
                          marginTop: '16px',
                        }}
                      >
                        {/* Location */}
                        <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                            <MapPin size={13} /> Postcode &amp; Address
                          </div>
                          <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.94rem' }}>
                            {lead.postcode || '—'}
                          </div>
                          <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>
                            {lead.address || 'No street selected'}
                          </div>
                        </div>

                        {/* Fuel & Suppliers */}
                        <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                            <Zap size={13} /> Fuel &amp; Supplier
                          </div>
                          <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                            {formatFuelLabel(lead.fuelType)}
                          </div>
                          <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>
                            {lead.fuelType === 'gas' ? (
                              <>Gas: <strong>{lead.gasSupplier || lead.currentSupplier || '—'}</strong></>
                            ) : lead.fuelType === 'electricity' ? (
                              <>Elec: <strong>{lead.elecSupplier || lead.currentSupplier || '—'}</strong></>
                            ) : (
                              <>
                                Elec: <strong>{lead.elecSupplier || lead.currentSupplier || '—'}</strong>
                                {lead.gasSupplier && lead.gasSupplier !== lead.elecSupplier && (
                                  <> &middot; Gas: <strong>{lead.gasSupplier}</strong></>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Payment & Usage */}
                        <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                            <CreditCard size={13} /> Payment &amp; Usage
                          </div>
                          <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                            {formatPaymentLabel(lead.paymentMethod)}
                          </div>
                          <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>
                            {formatPropertyLabel(lead.propertySize, lead.isBusiness)} ({lead.usageType || 'estimate'})
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span><Zap size={12} style={{ display: 'inline' }} /> {lead.elecUsage ? `${Number(lead.elecUsage).toLocaleString()} kWh` : '—'}</span>
                            <span><Flame size={12} style={{ display: 'inline' }} /> {lead.gasUsage ? `${Number(lead.gasUsage).toLocaleString()} kWh` : '—'}</span>
                          </div>
                        </div>

                        {/* Top Quoted Tariff / Baseline */}
                        <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                            <Sparkles size={13} /> Quote Summary ({lead.dealsCount} tariffs)
                          </div>
                          {lead.topDeal ? (
                            <>
                              <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                                {lead.topDeal.supplierName} &mdash; {lead.topDeal.planName}
                              </div>
                              <div style={{ fontSize: '0.83rem', color: '#00b050', fontWeight: 700, marginTop: '2px' }}>
                                £{Number(lead.topDeal.costMonthly).toFixed(2)}/mo &middot; Save £{Number(lead.topDeal.savingAnnual).toFixed(0)}/yr
                              </div>
                            </>
                          ) : (
                            <div style={{ marginTop: '4px', fontSize: '0.85rem', color: '#64748b' }}>
                              Baseline: {lead.baselineMonthly ? `£${lead.baselineMonthly}/mo` : '—'}
                            </div>
                          )}
                        </div>
                      </div>
                      </>
                      )}

                      {/* Broadband / Card Machine lead details */}
                      {lead.type && lead.type !== 'energy' && (
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                            gap: '14px',
                            marginTop: '16px',
                          }}
                        >
                          <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                              <Mail size={13} /> Contact
                            </div>
                            <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                              {lead.userName || '—'}
                            </div>
                            <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>
                              {lead.email || 'No email'}{lead.phone ? ` · ${lead.phone}` : ''}
                            </div>
                          </div>
                          {lead.type === 'broadband' ? (
                            <>
                              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                                  <Wifi size={13} /> Broadband Deal
                                </div>
                                <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                                  {(lead.topDeal?.providerName || lead.topDeal?.supplierName || '—')} — {lead.topDeal?.planName || '—'}
                                </div>
                                <div style={{ fontSize: '0.83rem', color: '#00b050', fontWeight: 700, marginTop: '2px' }}>
                                  {lead.topDeal ? `£${Number(lead.topDeal.costMonthly).toFixed(2)}/mo · ${lead.topDeal.speedMbps ?? '—'} Mbps · ${lead.topDeal.contractLength ?? '—'} months` : '—'}
                                </div>
                              </div>
                              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                                  <MapPin size={13} /> Postcode &amp; Address
                                </div>
                                <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.94rem' }}>{lead.postcode || '—'}</div>
                                <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>{lead.address || 'No street selected'}</div>
                              </div>
                            </>
                          ) : lead.type === 'gas-quote' ? (
                            <>
                              <div style={{ background: '#fffbeb', borderRadius: '10px', padding: '12px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#92400e', textTransform: 'uppercase' }}>
                                  <Flame size={13} /> Gas Quote Request
                                </div>
                                <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                                  {lead.isBusiness ? (lead.businessName || 'Business') : 'Home'} · Gas {lead.gasUsage ? `${Number(lead.gasUsage).toLocaleString()} kWh/yr` : 'usage —'}
                                </div>
                                <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>
                                  MPRN: <strong>{lead.mprn || 'Not provided'}</strong>
                                  {lead.gasSupplier ? <> · Current: <strong>{lead.gasSupplier}</strong></> : null}
                                </div>
                                <div style={{ fontSize: '0.8rem', color: '#92400e', marginTop: '2px' }}>
                                  {lead.gasQuoteReason || 'Live gas tariffs could not be fetched — manual quote needed.'}
                                </div>
                              </div>
                              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                                  <MapPin size={13} /> Postcode &amp; Address
                                </div>
                                <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.94rem' }}>{lead.postcode || '—'}</div>
                                <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>{lead.address || 'No street selected'}</div>
                              </div>
                            </>
                          ) : lead.type === 'change-of-tenancy' ? (
                            <>
                              <div style={{ background: '#f0fdf4', borderRadius: '10px', padding: '12px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>
                                  <KeyRound size={13} /> Change of Tenancy — {lead.moveType === 'move-out' ? 'Moving Out' : 'Moving In'}
                                </div>
                                <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                                  {lead.businessName || 'Business'} · {lead.moveType === 'move-out' ? 'Move-out' : 'Move-in'} date: {lead.moveDate || '—'}
                                </div>
                                <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>
                                  Services: <strong>{(lead.services || []).join(', ') || '—'}</strong>
                                  {lead.elecReading ? <> · Elec reading: <strong>{lead.elecReading}</strong></> : null}
                                  {lead.gasReading ? <> · Gas reading: <strong>{lead.gasReading}</strong></> : null}
                                </div>
                                <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>
                                  {lead.elecSupplier ? <>Elec supplier: <strong>{lead.elecSupplier}</strong> </> : null}
                                  {lead.gasSupplier ? <>· Gas supplier: <strong>{lead.gasSupplier}</strong> </> : null}
                                  {lead.broadbandProvider ? <>· Broadband: <strong>{lead.broadbandProvider}</strong></> : null}
                                </div>
                                {(lead.landlordName || lead.landlordContact) && (
                                  <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>
                                    Landlord/agent: <strong>{lead.landlordName || '—'}</strong>{lead.landlordContact ? ` · ${lead.landlordContact}` : ''}
                                  </div>
                                )}
                                {lead.cotNotes && (
                                  <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>Notes: {lead.cotNotes}</div>
                                )}
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                                  {(lead.cotDocuments || []).length === 0 && (
                                    <span style={{ fontSize: '0.83rem', color: '#92400e', fontWeight: 600 }}>No documents attached</span>
                                  )}
                                  {(lead.cotDocuments || []).map((doc) => (
                                    <button
                                      key={doc.index}
                                      type="button"
                                      onClick={() => downloadCotDocument(lead.id, doc.index, doc.fileName)}
                                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#ffffff', border: '1px solid #00b050', color: '#166534', fontWeight: 700, fontSize: '0.8rem', padding: '7px 12px', borderRadius: '999px', cursor: 'pointer' }}
                                    >
                                      <Download size={13} /> {doc.kind.replace(/-/g, ' ')} — {doc.fileName}
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                                  <MapPin size={13} /> Postcode &amp; Address
                                </div>
                                <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.94rem' }}>{lead.postcode || '—'}</div>
                                <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>{lead.address || 'No address given'}</div>
                              </div>
                            </>
                          ) : (
                            <>
                              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                                  <CreditCard size={13} /> Chosen Terminal
                                </div>
                                <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                                  {(lead.topDeal?.providerName || lead.topDeal?.supplierName || '—')} — {lead.topDeal?.planName || '—'}
                                </div>
                                <div style={{ fontSize: '0.83rem', color: '#00b050', fontWeight: 700, marginTop: '2px' }}>
                                  {lead.topDeal?.estMonthlyCost != null ? `Est. £${Number(lead.topDeal.estMonthlyCost).toFixed(2)}/mo` : '—'}
                                  {lead.topDeal?.rate ? ` · ${lead.topDeal.rate}` : ''}
                                </div>
                              </div>
                              <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '12px 14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                                  <Building size={13} /> Business &amp; Turnover
                                </div>
                                <div style={{ marginTop: '4px', fontWeight: 700, color: '#0f172a', fontSize: '0.92rem' }}>
                                  {lead.businessName || lead.inputData?.businessName || '—'}
                                </div>
                                <div style={{ fontSize: '0.83rem', color: '#475569', marginTop: '2px' }}>
                                  {lead.inputData?.businessType || '—'} · Turnover {lead.inputData?.monthlyTurnover || (lead.inputData?.monthlyTurnoverValue != null ? `£${Number(lead.inputData.monthlyTurnoverValue).toLocaleString()}/mo` : '—')}
                                  {lead.inputData?.avgTransactionValue != null ? ` · Avg txn £${lead.inputData.avgTransactionValue}` : ''}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      )}

                      {/* Business Metadata if Business */}
                      {lead.isBusiness && (lead.businessName || lead.companyNumber || lead.sector) && (
                        <div style={{ marginTop: '12px', padding: '10px 14px', background: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: '10px', fontSize: '0.84rem', color: '#581c87', display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
                          {lead.businessName && <span>Business: <strong>{lead.businessName}</strong></span>}
                          {lead.businessType && <span>Type: <strong>{lead.businessType}</strong></span>}
                          {lead.companyNumber && <span>Co. Reg: <strong>{lead.companyNumber}</strong></span>}
                          {lead.sector && <span>Sector: <strong>{lead.sector}</strong></span>}
                          {lead.contractEndDate && <span>Renewal: <strong>{lead.contractEndDate}</strong></span>}
                        </div>
                      )}

                      {/* Saved / Switching Deals */}
                      {lead.savedDeals && lead.savedDeals.length > 0 && (
                        <div style={{ marginTop: '12px', padding: '10px 14px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#166534', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <CheckCircle2 size={14} /> Customer Selected / Switching Deal
                          </div>
                          {lead.savedDeals.map((deal) => (
                            <div key={String(deal.id)} style={{ fontSize: '0.85rem', color: '#14532d' }}>
                              <strong>{deal.supplierName}</strong> ({deal.planName}) &mdash; £{Number(deal.costMonthly).toFixed(2)}/mo &middot; Status: <strong>{deal.status}</strong>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Expand raw selections toggle */}
                      <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          onClick={() => setExpandedId(isExpanded ? null : lead.id)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            background: 'transparent',
                            border: 'none',
                            color: '#475569',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: '4px 6px',
                          }}
                        >
                          {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          {isExpanded ? 'Hide Full Details' : 'View Full Details'}
                        </button>
                      </div>

                      {isExpanded && (
                        <>
                        <div style={{ marginTop: '10px', border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                          {leadDetailRows(lead).map(([label, value], i) => (
                            <div key={label} style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 240px) 1fr', gap: '12px', padding: '10px 14px', background: i % 2 ? '#f8fafc' : '#ffffff', fontSize: '0.88rem' }}>
                              <span style={{ fontWeight: 700, color: '#64748b' }}>{label}</span>
                              <span style={{ fontWeight: 600, color: '#0f172a', wordBreak: 'break-word' }}>{value}</span>
                            </div>
                          ))}
                        </div>
                        <pre
                          style={{
                            marginTop: '8px',
                            background: '#0f172a',
                            color: '#e2e8f0',
                            padding: '14px',
                            borderRadius: '10px',
                            fontSize: '0.78rem',
                            overflowX: 'auto',
                          }}
                        >
                          {JSON.stringify(lead.inputData || lead, null, 2)}
                        </pre>
                        </>
                      )}
                    </div>
                  );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
        </>
      </main>
    </div>
  );
}
