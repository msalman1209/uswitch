'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { 
  Zap, Flame, ChevronRight, ChevronLeft, Building, CreditCard, 
  Leaf, Check, ShieldCheck, ArrowRight, Home,
  Sparkles, Search, RefreshCw, X, FileText, CheckCircle2, MapPin, Plus,
  PenTool, Type, Download, ChevronDown, ChevronUp, Mail, Phone, Lock, Info, CheckCircle
} from 'lucide-react';

import { API_BASE, parseJsonResponse } from '@/lib/api';

// UK Energy Suppliers with styling colors
const TOP_SUPPLIERS = [
  { name: 'Octopus Energy', color: '#ff0080', tag: 'UK #1 Rated' },
  { name: 'British Gas', color: '#00539b', tag: 'UK Largest' },
  { name: 'E.ON Next', color: '#e2001a', tag: '100% Renewable' },
  { name: 'EDF Energy', color: '#ea5a00', tag: 'Low Carbon' },
  { name: 'OVO Energy', color: '#008a00', tag: 'Green Plan' },
  { name: 'Scottish Power', color: '#008b8b', tag: 'Wind Energy' }
];

const TOP_BUSINESS_SUPPLIERS = [
  { name: 'British Gas Business', color: '#00539b', tag: 'UK #1 Commercial' },
  { name: 'Octopus Energy for Business', color: '#ff0080', tag: '100% Green Certified' },
  { name: 'TotalEnergies Gas & Power', color: '#ed1b24', tag: 'SME & Multi-Site' },
  { name: 'E.ON Next Business', color: '#e2001a', tag: 'Renewable B2B' },
  { name: 'EDF Energy Business', color: '#ea5a00', tag: 'Fixed Price Lock' },
  { name: 'ScottishPower Business', color: '#008b8b', tag: 'Commercial Rates' }
];

// UK average rates used by the "Your Bill" step to estimate annual usage
// from an average monthly bill. Domestic VAT is 5%; business VAT is 20%.
const BILL_RATES = {
  residential: {
    elec: { unitRatePence: 25, standingChargePencePerDay: 55, vat: 0.05 },
    gas: { unitRatePence: 6.5, standingChargePencePerDay: 30, vat: 0.05 },
  },
  business: {
    elec: { unitRatePence: 30, standingChargePencePerDay: 45, vat: 0.20 },
    gas: { unitRatePence: 8, standingChargePencePerDay: 35, vat: 0.20 },
  },
} as const;

type SizeBucket = 'small' | 'medium' | 'large';

// Annual cost = monthly bill x 12. Strip VAT, subtract a year of standing
// charge, and the rest buys units at the unit rate. A bill that barely
// covers the standing charge estimates to 0 kWh.
function billToAnnualKwh(monthlyBillPounds: number, unitRatePence: number, standingChargePencePerDay: number, vatRate: number): number {
  const exVatAnnual = (monthlyBillPounds * 12) / (1 + vatRate);
  const standingAnnual = (standingChargePencePerDay / 100) * 365;
  const unitRatePounds = unitRatePence / 100;
  return Math.max(0, Math.round((exVatAnnual - standingAnnual) / unitRatePounds));
}

// Bucket boundaries are the midpoints between the Usage step's estimate-card
// values (residential elec 1800/2900/4300, gas 6000/12000/17000;
// business elec 10000/30000/85000, gas 25000/75000/200000).
function kwhToSizeBucket(kwh: number, isBusiness: boolean, fuel: 'elec' | 'gas'): SizeBucket {
  const bounds = isBusiness
    ? (fuel === 'elec' ? { mediumFrom: 20000, largeFrom: 57500 } : { mediumFrom: 50000, largeFrom: 137500 })
    : (fuel === 'elec' ? { mediumFrom: 2350, largeFrom: 3600 } : { mediumFrom: 9000, largeFrom: 14500 });
  if (kwh < bounds.mediumFrom) return 'small';
  if (kwh < bounds.largeFrom) return 'medium';
  return 'large';
}

export default function EnergyJourneyPage() {
  return (
    <React.Suspense fallback={
      <div className="flex-center" style={{ minHeight: '60vh', flexDirection: 'column', gap: '16px' }}>
        <RefreshCw size={36} className="animate-spin" style={{ color: '#00b050' }} />
        <p style={{ fontWeight: 600, color: '#0a192f' }}>Loading your energy comparison...</p>
      </div>
    }>
      <EnergyJourney />
    </React.Suspense>
  );
}

function EnergyJourney() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const postcodeParam = searchParams.get('postcode') || 'SW1A 1AA';
  const addressParam = searchParams.get('address') || '';
  const initialFuel = (searchParams.get('fuel') as any) || 'both';
  const initialType = (searchParams.get('type') as any) === 'business' ? 'business' : 'residential';

  const [customerType, setCustomerType] = useState<'residential' | 'business'>(initialType);
  const [postcode, setPostcode] = useState(postcodeParam);
  const [isEditingPostcode, setIsEditingPostcode] = useState(false);
  const [newPostcode, setNewPostcode] = useState(postcodeParam);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [comparisonResults, setComparisonResults] = useState<any>(null);
  
  // Address State
  const [addressList, setAddressList] = useState<string[]>([]);
  const [residentialAddresses, setResidentialAddresses] = useState<string[]>([]);
  const [businessAddresses, setBusinessAddresses] = useState<string[]>([]);
  const [locationInfo, setLocationInfo] = useState<{ district?: string; region?: string; ward?: string; latitude?: number; longitude?: number } | null>(null);
  const [addressLoading, setAddressLoading] = useState<boolean>(true);
  const [selectedAddress, setSelectedAddress] = useState<string>(addressParam);
  const [addressSearch, setAddressSearch] = useState('');
  const [manualAddressMode, setManualAddressMode] = useState<boolean>(false);
  const [manualFlat, setManualFlat] = useState<string>('');
  const [manualStreet, setManualStreet] = useState<string>('');

  // Business Details State (starts empty - populated from saved profile or user input)
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState<'limited' | 'sole_trader' | 'partnership' | 'charity'>('limited');
  const [companyNumber, setCompanyNumber] = useState('');
  const [isVatRegistered, setIsVatRegistered] = useState(false);
  const [vatNumber, setVatNumber] = useState('');
  const [businessSector, setBusinessSector] = useState('Retail & Shops');
  const [signatoryName, setSignatoryName] = useState('');
  const [signatoryRole, setSignatoryRole] = useState('');
  const [resFirstName, setResFirstName] = useState('');
  const [resLastName, setResLastName] = useState('');
  const [contractRenewal, setContractRenewal] = useState('1to3months');

  const [fuelType, setFuelType] = useState<'both' | 'electricity' | 'gas'>(initialFuel);
  const [sameSupplier, setSameSupplier] = useState(true);
  const [elecSupplier, setElecSupplier] = useState(initialType === 'business' ? 'British Gas Business' : 'Octopus Energy');
  const [gasSupplier, setGasSupplier] = useState(initialType === 'business' ? 'British Gas Business' : 'British Gas');
  const [primaryOtherMode, setPrimaryOtherMode] = useState(false);
  const [customPrimarySupplier, setCustomPrimarySupplier] = useState('');
  const [gasOtherMode, setGasOtherMode] = useState(false);
  const [customGasSupplier, setCustomGasSupplier] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'monthly-direct-debit' | 'quarterly-bill' | 'prepayment'>('monthly-direct-debit');
  const [usageType, setUsageType] = useState<'estimate' | 'exact'>('estimate');
  const [propertySize, setPropertySize] = useState<'small' | 'medium' | 'large'>('medium');
  const [annualElecKwh, setAnnualElecKwh] = useState(initialType === 'business' ? '30000' : '2900');
  const [annualGasKwh, setAnnualGasKwh] = useState(initialType === 'business' ? '75000' : '11500');

  // "Your Bill" step (Step 4): average monthly bill, used to estimate annual usage
  const [monthlyElecBill, setMonthlyElecBill] = useState('');
  const [monthlyGasBill, setMonthlyGasBill] = useState('');
  const [billError, setBillError] = useState('');
  const [billAccuracy, setBillAccuracy] = useState<'exact' | 'estimated'>('estimated');
  const [billEstimate, setBillEstimate] = useState<{ elec: number | null; gas: number | null; accuracy: 'exact' | 'estimated' } | null>(null);
  const [mpan, setMpan] = useState('');
  const [mprn, setMprn] = useState('');
  const [showMeterInputs, setShowMeterInputs] = useState(false);
  const [selectedTerm, setSelectedTerm] = useState<'all' | number>('all');
  
  // Results Filters & Sorting
  const [filterGreenOnly, setFilterGreenOnly] = useState(false);
  const [filterNoExitFees, setFilterNoExitFees] = useState(false);
  const [filterFixedOnly, setFilterFixedOnly] = useState(false);
  const [sortOption, setSortOption] = useState<'term_desc' | 'term_asc' | 'savings' | 'cost'>('term_desc');
  const [expandedTariffId, setExpandedTariffId] = useState<string | number | null>(null);

  // Switch Modal State
  const [switchModalDeal, setSwitchModalDeal] = useState<any | null>(null);
  const [switchSubmitting, setSwitchSubmitting] = useState(false);
  const [switchSuccess, setSwitchSuccess] = useState<any | null>(null);
  // Medusa e-sign status for the just-created contract (awaiting_signature / signed).
  const [esignStatus, setEsignStatus] = useState<string | null>(null);
  // LOA visibility: preview (before submit) and download (after submit).
  const [loaPreviewLoading, setLoaPreviewLoading] = useState(false);
  const [loaPreviewError, setLoaPreviewError] = useState<string | null>(null);
  const [loaDownloadError, setLoaDownloadError] = useState<string | null>(null);

  // Credit check (business only): Companies House lookup by CRN, then
  // "Is this your company?" — the confirmation is what the contract
  // carries to Medusa. Optional — never blocks the switch.
  const [creditCheckLoading, setCreditCheckLoading] = useState(false);
  const [creditCheckError, setCreditCheckError] = useState<string | null>(null);
  const [creditCheckResult, setCreditCheckResult] = useState<{
    companyNumber: string;
    companyName: string;
    companyStatus: string;
    companyType: string;
    dateOfCreation: string | null;
    registeredOfficeAddress: string;
    sicCodes: string[];
  } | null>(null);
  const [creditCheckConfirmed, setCreditCheckConfirmed] = useState(false);
  const [creditCheckCheckedAt, setCreditCheckCheckedAt] = useState<string | null>(null);
  const [creditsafeId, setCreditsafeId] = useState('');

  // Results-page pricing choice (business only): standard prices vs
  // credit-checked prices. The credit flow reuses the same Companies
  // House check as the switch modal — confirming here means the modal
  // does not ask again. creditPricesApplied tracks whether the tariffs
  // currently shown came from a credit-price re-run, and with which
  // Creditsafe ID ('' = confirmed, but no ID supplied).
  const [pricingMode, setPricingMode] = useState<'standard' | 'credit'>('standard');
  const [creditPricesApplied, setCreditPricesApplied] = useState(false);
  const [appliedCreditsafeId, setAppliedCreditsafeId] = useState('');
  // Gas-quote lead capture: when live gas tariffs cannot be fetched for the
  // meter (e.g. business search on the domestic benchmark meter), the
  // results page asks for the customer's email instead of showing gas
  // packages; the lead shows in admin under "Gas Quotes".
  const [gasLeadName, setGasLeadName] = useState('');
  const [gasLeadEmail, setGasLeadEmail] = useState('');
  const [gasLeadPhone, setGasLeadPhone] = useState('');
  const [gasLeadSubmitting, setGasLeadSubmitting] = useState(false);
  const [gasLeadDone, setGasLeadDone] = useState(false);
  const [gasLeadError, setGasLeadError] = useState('');
  const [gasLeadPopupOpen, setGasLeadPopupOpen] = useState(false);
  const gasLeadPopupShownRef = useRef<string | null>(null);

  // Switch modal steps: 1 Review deal, 2 Your details, 3 Sign & confirm.
  const [modalStep, setModalStep] = useState<1 | 2 | 3>(1);
  const modalContentRef = useRef<HTMLDivElement | null>(null);

  // Email & Contact details for Switch & LOA dispatch (starts empty - populated from saved profile or user input)
  const [switchEmail, setSwitchEmail] = useState('');
  const [switchPhone, setSwitchPhone] = useState('');
  const [usageEmailError, setUsageEmailError] = useState('');
  const [contactTitle, setContactTitle] = useState('Mr');
  const [contractStartDate, setContractStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  });
  const [bankAccountName, setBankAccountName] = useState('');
  const [bankSortCode, setBankSortCode] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [uploadedContractPdfBase64, setUploadedContractPdfBase64] = useState('');
  const [uploadedContractPdfName, setUploadedContractPdfName] = useState('');

  // Digital Signature Pad State
  const [signatureMode, setSignatureMode] = useState<'draw' | 'type'>('draw');
  const [typedSignature, setTypedSignature] = useState('');
  const [signatureData, setSignatureData] = useState<string>('');
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Policy & Regulatory Consent State
  const [loaAgreed, setLoaAgreed] = useState(true);
  const [termsAgreed, setTermsAgreed] = useState(true);
  const [directDebitAgreed, setDirectDebitAgreed] = useState(true);
  const [policyAccordionOpen, setPolicyAccordionOpen] = useState<'loa' | 'tpi' | 'dd' | null>(null);

  // Auto-populate from logged in user if available ("pecha sa udh ker aa jyea ga")
  useEffect(() => {
    try {
      const stored = localStorage.getItem('nexgen_user') || localStorage.getItem('uswitch_user');
      if (stored) {
        const u = JSON.parse(stored);
        if (u.email && !switchEmail) setSwitchEmail(u.email);
        if (u.phone && !switchPhone) setSwitchPhone(u.phone);
        if (u.businessName && !businessName) setBusinessName(u.businessName);
        if (u.companyNumber && !companyNumber) setCompanyNumber(u.companyNumber);
        if (u.role && !signatoryRole) setSignatoryRole(u.role);
        if (u.firstName && !resFirstName) setResFirstName(u.firstName);
        if (u.lastName && !resLastName) setResLastName(u.lastName);
        const fullName = u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim();
        if (fullName) {
          if (!signatoryName) setSignatoryName(fullName);
          if (!typedSignature) setTypedSignature(fullName);
        }
      }
    } catch (e) {
      console.warn('Error reading stored user profile:', e);
    }
  }, []);

  // Poll the Medusa e-sign status once a contract is created, so the success
  // screen shows whether the official contract paperwork has been signed.
  // Polls every 15s until signed; stops when the modal is closed/reset.
  useEffect(() => {
    const esignUrl = switchSuccess?.esignUrl;
    const contractId = switchSuccess?.contractId;
    if (!esignUrl || !contractId) {
      setEsignStatus(null);
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setInterval> | undefined = undefined;
    const check = async () => {
      try {
        const r = await fetch(`${API_BASE}/energy/jellyfish/contract/${contractId}/esign/status`);
        const d = await parseJsonResponse<any>(r);
        if (stopped) return;
        const s = String(d?.status || 'awaiting_signature').toLowerCase();
        setEsignStatus(s);
        if ((s === 'signed' || s === 'completed') && timer) clearInterval(timer);
      } catch {
        // Keep the last known status; the next poll retries.
      }
    };
    check();
    timer = setInterval(check, 15000);
    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
    };
  }, [switchSuccess?.esignUrl, switchSuccess?.contractId]);

  // Scroll to top on every step change, when loading starts, and when
  // results arrive (and on mount) so each screen starts at the top.
  // The rAF + timeout re-scroll after paint, so the results list cannot
  // land mid-page when the new content renders.
  const scrollToTop = () => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };
  useEffect(() => {
    scrollToTop();
    const raf = requestAnimationFrame(() => scrollToTop());
    const timer = window.setTimeout(scrollToTop, 0);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [step, loading]);

  // Switch modal: scroll the modal itself to the top whenever its step
  // changes, close it with Escape, and size the signature canvas when the
  // Sign step mounts (the canvas is not in the DOM on earlier steps).
  useEffect(() => {
    modalContentRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    if (modalStep === 3 && signatureMode === 'draw') {
      const timer = window.setTimeout(() => {
        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = canvas.offsetWidth;
          canvas.height = canvas.offsetHeight;
        }
      }, 50);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [modalStep, signatureMode]);

  useEffect(() => {
    if (!switchModalDeal) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwitchModalDeal(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [switchModalDeal]);

  // Step 2 validation, using the same messages as the final submit, so the
  // user is stopped on the details step instead of at the very end.
  const validateModalDetails = () => {
    const effectiveSignatory = customerType === 'business'
      ? signatoryName.trim()
      : `${resFirstName.trim()} ${resLastName.trim()}`.trim();
    if (customerType === 'business' && !businessName.trim()) {
      alert('Please enter your Trading / Business Name.');
      return false;
    }
    if (!effectiveSignatory) {
      alert(customerType === 'business'
        ? 'Please enter Authorized Signatory Name.'
        : 'Please enter your First Name and Last Name.');
      return false;
    }
    if (!switchEmail || !switchEmail.includes('@')) {
      alert('Please enter a valid customer email address to receive your supply contract & Letter of Authority (LOA).');
      return false;
    }
    if (!switchPhone || switchPhone.trim().length < 6) {
      alert('Please enter your contact phone number.');
      return false;
    }
    const cleanSort = bankSortCode.replace(/\D/g, '');
    const cleanAcc = bankAccountNumber.replace(/\D/g, '');
    if ((cleanSort || cleanAcc) && (cleanSort.length !== 6 || cleanAcc.length !== 8)) {
      alert('Direct Debit Sort Code must be 6 digits and Account Number must be 8 digits.');
      return false;
    }
    return true;
  };

  // Switch between Residential Home and Business Premises
  const handleToggleCustomerType = (type: 'residential' | 'business') => {
    setCustomerType(type);
    // A bill estimate belongs to the old customer type — clear it so the
    // Usage step never shows a stale estimate.
    setBillEstimate(null);
    setMonthlyElecBill('');
    setMonthlyGasBill('');
    setBillError('');
    if (type === 'business') {
      const list = businessAddresses.length > 0 ? businessAddresses : addressList;
      setAddressList(list);
      if (list.length > 0) setSelectedAddress(list[0]);
      setElecSupplier('British Gas Business');
      setGasSupplier('British Gas Business');
      if (usageType === 'estimate') {
        setAnnualElecKwh('30000');
        setAnnualGasKwh('75000');
      }
    } else {
      const list = residentialAddresses.length > 0 ? residentialAddresses : addressList;
      setAddressList(list);
      if (list.length > 0) setSelectedAddress(list[0]);
      setElecSupplier('Octopus Energy');
      setGasSupplier('British Gas');
      if (usageType === 'estimate') {
        setAnnualElecKwh('2900');
        setAnnualGasKwh('11500');
      }
    }
  };

  // Fetch real UK location & dynamic addresses for the postcode
  useEffect(() => {
    let isCurrent = true;
    const fetchAddresses = async () => {
      setAddressLoading(true);
      try {
        const clean = postcode.replace(/\s+/g, '').toUpperCase();
        const res = await fetch(`${API_BASE}/postcode/lookup/${encodeURIComponent(clean)}`);
        if (res.ok) {
          const data = await res.json();
          if (isCurrent && data.success) {
            const resi = Array.isArray(data.addresses) && data.addresses.length > 0 ? data.addresses : [];
            const biz = Array.isArray(data.businessAddresses) && data.businessAddresses.length > 0 ? data.businessAddresses : [];
            setResidentialAddresses(resi);
            setBusinessAddresses(biz);
            setLocationInfo({
              district: data.district,
              region: data.region,
              ward: data.ward,
              latitude: typeof data.latitude === 'number' ? data.latitude : undefined,
              longitude: typeof data.longitude === 'number' ? data.longitude : undefined,
            });

            const baseList = Array.from(new Set([...resi, ...biz]));
            const usePreselected = addressParam && customerType === initialType;
            const activeList = usePreselected && !baseList.includes(addressParam) ? [addressParam, ...baseList] : baseList;
            setAddressList(activeList);
            setSelectedAddress((usePreselected ? addressParam : activeList[0]) || '');
            setManualStreet(data.street || `${data.district || 'High'} Street`);
            setAddressLoading(false);
            return;
          }
        }
      } catch (err) {
        console.warn('Postcode lookup error:', err);
      }

      // No synthetic fallback addresses: leave empty if lookup returns no premises so user can enter manually
      if (isCurrent) {
        setResidentialAddresses([]);
        setBusinessAddresses([]);
        setAddressList([]);
        setSelectedAddress(addressParam && customerType === initialType ? addressParam : '');
        setAddressLoading(false);
      }
    };

    fetchAddresses();
    return () => { isCurrent = false; };
  }, [postcode, customerType]);

  // Handle applying manual address
  const handleApplyManualAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const flatPart = manualFlat.trim() ? `${manualFlat.trim()}, ` : '';
    const streetPart = manualStreet.trim() || 'High Street';
    const districtPart = locationInfo?.district ? `, ${locationInfo.district}` : '';
    const fullCustom = `${flatPart}${streetPart}${districtPart}, ${postcode}`;
    setSelectedAddress(fullCustom);
    if (!addressList.includes(fullCustom)) {
      setAddressList([fullCustom, ...addressList]);
    }
    setManualAddressMode(false);
  };

  // Stepper definition (address is already selected on the landing page)
  const STEP_TITLES = ['Fuel', 'Supplier', 'Billing', 'Usage', 'Tariffs'];

  // Handle Postcode update
  const handleSavePostcode = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPostcode.trim()) {
      setPostcode(newPostcode.trim().toUpperCase());
      setIsEditingPostcode(false);
    }
  };

  // Run Energy Comparison (Jellyfish Medusa API)
  const handleRunComparison = async (opts?: { useCreditPrice?: boolean }): Promise<boolean> => {
    const trimmedEmail = switchEmail.trim();
    if (customerType === 'residential') {
      const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
      if (!isValidEmail) {
        setUsageEmailError('Please enter a valid email address to view your personalised tariffs.');
        return false;
      }
    }
    setUsageEmailError('');
    setGasLeadDone(false);
    setGasLeadError('');
    setLoading(true);
    // The user clicks "Run Comparison" at the bottom of the long Step 5
    // form, so scroll now — the loading card renders at the top of the
    // page and would otherwise be off-screen until the step changes.
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    // Credit-checked prices: only when the user chose them on the results
    // page AND the company is confirmed. Medusa applies the Creditsafe ID
    // to the search when one is supplied.
    const creditPriceRequested = opts?.useCreditPrice ?? (pricingMode === 'credit' && creditCheckConfirmed);
    const sendCreditsafeId = creditPriceRequested ? (creditsafeId.trim() || undefined) : undefined;
    try {
      const payload = {
        postcode,
        address: selectedAddress,
        customerType,
        customerEmail: trimmedEmail || undefined,
        isBusiness: customerType === 'business',
        businessName: customerType === 'business' ? (businessName.trim() || 'My Business Ltd') : undefined,
        businessType: customerType === 'business' ? businessType : undefined,
        companyNumber: customerType === 'business' ? companyNumber : undefined,
        vatNumber: customerType === 'business' && isVatRegistered ? vatNumber : undefined,
        sector: customerType === 'business' ? businessSector : undefined,
        signatoryName: customerType === 'business' ? signatoryName : undefined,
        signatoryRole: customerType === 'business' ? signatoryRole : undefined,
        contractEndDate: customerType === 'business' ? contractRenewal : undefined,
        currentSupplier: fuelType === 'gas' ? gasSupplier : elecSupplier,
        elecSupplier,
        gasSupplier,
        sameSupplier,
        paymentMethod,
        usageType,
        propertySize,
        annualElecKwh: usageType === 'exact' ? parseFloat(annualElecKwh) : undefined,
        annualGasKwh: usageType === 'exact' ? parseFloat(annualGasKwh) : undefined,
        preferredTerm: selectedTerm,
        mpan: mpan.replace(/\D/g, '') || undefined,
        mprn: mprn.replace(/\D/g, '') || undefined,
        fuelType,
        creditsafeId: sendCreditsafeId
      };

      const response = await fetch(`${API_BASE}/energy/jellyfish/search`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(localStorage.getItem('nexgen_token') || localStorage.getItem('uswitch_token')) || ''}`
        },
        body: JSON.stringify(payload)
      });

      const data = await parseJsonResponse<any>(response);
      if (!response.ok) {
        throw new Error(data?.error || 'Live Jellyfish tariff search failed.');
      }
      setComparisonResults(data);
      setStep(5);
      return true;
    } catch (error: any) {
      console.error('Error running comparison:', error);
      alert(error?.message || 'Failed to connect to the live comparison engine. Please check connection.');
      return false;
    } finally {
      setLoading(false);
    }
  };

  // Gas-quote lead: save name + email (phone optional) with the search
  // context so admin can send a manual gas quote.
  const handleGasLeadSubmit = async () => {
    const name = gasLeadName.trim();
    const email = (gasLeadEmail.trim() || switchEmail.trim());
    const phone = gasLeadPhone.trim();
    if (!name) {
      setGasLeadError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setGasLeadError('Please enter a valid email address.');
      return;
    }
    if (phone && phone.replace(/\D/g, '').length < 7) {
      setGasLeadError('Please enter a valid phone number, or leave it blank.');
      return;
    }
    setGasLeadError('');
    setGasLeadSubmitting(true);
    try {
      const response = await fetch(`${API_BASE}/comparisons/gas-quote/lead`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(localStorage.getItem('nexgen_token') || localStorage.getItem('uswitch_token')) || ''}`
        },
        body: JSON.stringify({
          contactName: name,
          customerEmail: email,
          contactPhone: phone || undefined,
          postcode,
          address: selectedAddress,
          customerType,
          isBusiness: customerType === 'business',
          businessName: customerType === 'business' ? (businessName.trim() || undefined) : undefined,
          fuelType,
          gasUsage: comparisonResults?.volumeTier?.gas?.kwh ?? (usageType === 'exact' ? parseFloat(annualGasKwh) : undefined),
          elecUsage: comparisonResults?.volumeTier?.electricity?.kwh ?? undefined,
          currentSupplier: gasSupplier,
          gasSupplier,
          mprn: mprn.replace(/\D/g, '') || undefined,
          notice: comparisonResults?.notice || undefined,
          comparisonId: comparisonResults?.comparisonId
        })
      });
      const data = await parseJsonResponse<any>(response);
      if (!response.ok) {
        throw new Error(data?.error || 'Could not save your details. Please try again.');
      }
      setGasLeadDone(true);
    } catch (error: any) {
      setGasLeadError(error?.message || 'Could not save your details. Please try again.');
    } finally {
      setGasLeadSubmitting(false);
    }
  };

  // Card shown instead of gas packages when live gas tariffs cannot be
  // fetched for this meter: take the customer's email for a manual quote.
  const renderGasLeadCard = () => (
    <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '14px', padding: '16px 18px', marginBottom: '12px' }}>
      <h3 style={{ margin: '0 0 4px', fontSize: '1.02rem', fontWeight: 800, color: '#92400e' }}>
        Gas tariffs for this meter need a manual quote
      </h3>
      <p style={{ margin: '0 0 12px', fontSize: '0.86rem', color: '#78350f' }}>
        We could not fetch live gas prices for this address online. Leave your details and our energy team will email you the best gas deals for your meter.
      </p>
      {gasLeadDone ? (
        <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '10px', padding: '12px 14px', fontSize: '0.9rem', color: '#15803d', fontWeight: 700 }}>
          ✓ Thanks — we have your details. Our team will email your gas quotes shortly.
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', marginBottom: '10px' }}>
            <input
              type="text"
              className="form-control"
              value={gasLeadName}
              onChange={(e) => setGasLeadName(e.target.value)}
              placeholder="Your name"
              autoComplete="name"
            />
            <input
              type="email"
              className="form-control"
              value={gasLeadEmail}
              onChange={(e) => setGasLeadEmail(e.target.value)}
              placeholder="Email address"
              autoComplete="email"
            />
            <input
              type="tel"
              className="form-control"
              value={gasLeadPhone}
              onChange={(e) => setGasLeadPhone(e.target.value)}
              placeholder="Phone (optional)"
              autoComplete="tel"
            />
          </div>
          {gasLeadError && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '9px 12px', marginBottom: '10px', fontSize: '0.85rem', color: '#b91c1c', fontWeight: 600 }}>
              {gasLeadError}
            </div>
          )}
          <button
            type="button"
            onClick={handleGasLeadSubmit}
            disabled={gasLeadSubmitting}
            className="btn-primary"
            style={{ padding: '11px 22px', fontSize: '0.92rem', opacity: gasLeadSubmitting ? 0.7 : 1 }}
          >
            {gasLeadSubmitting ? 'Sending…' : 'Email me gas quotes'}
          </button>
        </>
      )}
    </div>
  );

  // Popup version of the gas-quote capture: when a search comes back with
  // no gas packages (domestic-address meter), open the email popup once per
  // search so the business customer is taken forward instead of lost. The
  // inline card stays on the results page as a second chance if the popup
  // is closed without submitting.
  useEffect(() => {
    const fuelStatus = comparisonResults?.results?.fuelStatus || comparisonResults?.fuelStatus;
    const gasMissing = Boolean(fuelStatus?.gas?.searched && fuelStatus?.gas?.deals === 0);
    const searchKey = comparisonResults?.comparisonId ? String(comparisonResults.comparisonId) : null;
    if (gasMissing && searchKey && !gasLeadDone && gasLeadPopupShownRef.current !== searchKey) {
      gasLeadPopupShownRef.current = searchKey;
      setGasLeadPopupOpen(true);
    }
  }, [comparisonResults, gasLeadDone]);

  // Canvas Drawing Handlers
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    setIsDrawing(true);
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      setSignatureData(canvas.toDataURL('image/png'));
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSignatureData('');
  };

  // Open Switch Modal
  const openSwitchModal = (deal: any) => {
    setSwitchModalDeal(deal);
    setSwitchSuccess(null);
    setModalStep(1);
    
    // Auto-fill from localStorage if not already entered by customer
    if (!switchEmail || !switchPhone || !signatoryName) {
      try {
        const stored = localStorage.getItem('nexgen_user') || localStorage.getItem('uswitch_user');
        if (stored) {
          const u = JSON.parse(stored);
          if (u.email && !switchEmail) setSwitchEmail(u.email);
          if (u.phone && !switchPhone) setSwitchPhone(u.phone);
          if (u.businessName && !businessName) setBusinessName(u.businessName);
          if (u.companyNumber && !companyNumber) setCompanyNumber(u.companyNumber);
          if (u.role && !signatoryRole) setSignatoryRole(u.role);
          if (u.firstName && !resFirstName) setResFirstName(u.firstName);
          if (u.lastName && !resLastName) setResLastName(u.lastName);
          const fullName = u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim();
          if (fullName && !signatoryName) {
            setSignatoryName(fullName);
            setTypedSignature(fullName);
          }
        }
      } catch (e) {}
    }

    if (signatoryName && !typedSignature) {
      setTypedSignature(signatoryName);
    }

    setTimeout(() => {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetHeight;
      }
    }, 120);
  };

  // Build the `client` object sent with the contract — shared by the switch
  // submit and the LOA preview so the preview shows exactly what will be sent.
  const buildSwitchClient = () => {
    const effectiveSignatory = customerType === 'business'
      ? signatoryName.trim()
      : `${resFirstName.trim()} ${resLastName.trim()}`.trim();
    const nameTokens = effectiveSignatory.split(/\s+/).filter(Boolean);
    const firstNameVal = customerType === 'business' ? (nameTokens[0] || '') : resFirstName.trim();
    const lastNameVal = customerType === 'business' ? (nameTokens.slice(1).join(' ') || nameTokens[0] || '') : resLastName.trim();
    const sigPayload = signatureMode === 'draw'
      ? (signatureData || `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="60"><text x="10" y="40" font-family="Caveat, cursive" font-size="28" fill="%230f172a">${encodeURIComponent(effectiveSignatory)}</text></svg>`)
      : `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="60"><text x="10" y="40" font-family="Caveat, cursive" font-size="28" fill="%231e3a8a">${encodeURIComponent(typedSignature || effectiveSignatory)}</text></svg>`;
    return {
      title: contactTitle,
      firstName: firstNameVal,
      lastName: lastNameVal,
      email: switchEmail.trim(),
      phone: switchPhone.trim(),
      address: selectedAddress,
      postcode,
      isBusiness: customerType === 'business',
      businessName: customerType === 'business' ? businessName.trim() : undefined,
      businessType: customerType === 'business' ? businessType : undefined,
      companyType: customerType === 'business' ? businessType.toUpperCase() : 'OTHER',
      companyNumber: customerType === 'business' ? companyNumber.trim() : undefined,
      creditCheck: customerType === 'business' && creditCheckConfirmed && creditCheckResult
        ? {
            confirmed: true,
            companyNumber: creditCheckResult.companyNumber,
            companyName: creditCheckResult.companyName,
            companyStatus: creditCheckResult.companyStatus,
            checkedAt: creditCheckCheckedAt,
            ...(creditsafeId.trim() ? { creditsafeId: creditsafeId.trim() } : {})
          }
        : undefined,
      vatNumber: customerType === 'business' && isVatRegistered ? vatNumber.trim() : undefined,
      signatoryName: effectiveSignatory,
      signatoryRole: customerType === 'business' ? signatoryRole : 'Account Holder',
      signatureData: sigPayload,
      signatureType: signatureMode === 'draw' ? 'drawn' : 'typed',
      signedAt: new Date().toISOString(),
      loaAgreed: true,
      termsAgreed: true,
      volumeTier: comparisonResults?.results?.volumeTier
    };
  };

  // Submit Deal Switch via Jellyfish Contract API
  const handleConfirmSwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!switchModalDeal) return;
    if (modalStep !== 3) return; // Only the final step submits the form.

    const effectiveSignatory = customerType === 'business'
      ? signatoryName.trim()
      : `${resFirstName.trim()} ${resLastName.trim()}`.trim();

    if (customerType === 'business' && !businessName.trim()) {
      alert('Please enter your Trading / Business Name.');
      return;
    }

    if (!effectiveSignatory) {
      alert(customerType === 'business' 
        ? 'Please enter Authorized Signatory Name.' 
        : 'Please enter your First Name and Last Name.');
      return;
    }

    if (!switchEmail || !switchEmail.includes('@')) {
      alert('Please enter a valid customer email address to receive your supply contract & Letter of Authority (LOA).');
      return;
    }

    if (!switchPhone || switchPhone.trim().length < 6) {
      alert('Please enter your contact phone number.');
      return;
    }

    if (!loaAgreed || !termsAgreed || !directDebitAgreed) {
      alert('Please check all regulatory compliance declarations (Letter of Authority, Supply Terms, and Direct Debit Guarantee) to proceed.');
      return;
    }

    const cleanSort = bankSortCode.replace(/\D/g, '');
    const cleanAcc = bankAccountNumber.replace(/\D/g, '');
    if ((cleanSort || cleanAcc) && (cleanSort.length !== 6 || cleanAcc.length !== 8)) {
      alert('Direct Debit Sort Code must be 6 digits and Account Number must be 8 digits.');
      return;
    }

    setSwitchSubmitting(true);

    const token = (localStorage.getItem('nexgen_token') || localStorage.getItem('uswitch_token'));

    try {
      const resolvedElecKwh = usageType === 'exact'
        ? parseFloat(annualElecKwh)
        : (customerType === 'business'
          ? (propertySize === 'small' ? 10000 : propertySize === 'large' ? 85000 : 30000)
          : (propertySize === 'small' ? 1800 : propertySize === 'large' ? 4300 : 2900));
      const resolvedGasKwh = usageType === 'exact'
        ? parseFloat(annualGasKwh)
        : (customerType === 'business'
          ? (propertySize === 'small' ? 25000 : propertySize === 'large' ? 200000 : 75000)
          : (propertySize === 'small' ? 6000 : propertySize === 'large' ? 17000 : 12000));
      const startDateIso = contractStartDate || (() => {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return d.toISOString().split('T')[0];
      })();

      const contractResp = await fetch(`${API_BASE}/energy/jellyfish/contract`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token || ''}`
        },
        body: JSON.stringify({
          comparisonId: comparisonResults?.comparisonId,
          searchId: switchModalDeal.searchReference || comparisonResults?.searchId,
          dealId: switchModalDeal.id,
          rawProduct: switchModalDeal.raw,
          contractLength: switchModalDeal.contractLength,
          mpxn: switchModalDeal.mpxn || (switchModalDeal.fuel === 'electricity' ? mpan.replace(/\D/g, '') : mprn.replace(/\D/g, '')) || undefined,
          mpan: mpan.replace(/\D/g, '') || undefined,
          mprn: mprn.replace(/\D/g, '') || undefined,
          energy: switchModalDeal.fuel || (fuelType === 'electricity' ? 'electricity' : 'gas'),
          estimatedAnnualUsage: (switchModalDeal.fuel || fuelType) === 'electricity' ? resolvedElecKwh : resolvedGasKwh,
          commissionPerUnit: (switchModalDeal.fuel || fuelType) === 'electricity'
            ? (switchModalDeal.elecUpliftPence ?? comparisonResults?.results?.volumeTier?.electricity?.ratePence)
            : (switchModalDeal.gasUpliftPence ?? comparisonResults?.results?.volumeTier?.gas?.ratePence),
          startDate: startDateIso,
          supplierName: switchModalDeal.supplierName,
          planName: switchModalDeal.planName,
          costMonthly: switchModalDeal.costMonthly,
          costAnnual: switchModalDeal.costAnnual,
          savingAnnual: switchModalDeal.savingAnnual,
          contractPdfBase64: uploadedContractPdfBase64 || undefined,
          directDebit: (cleanSort && cleanAcc)
            ? {
                accountName: (bankAccountName || (customerType === 'business' ? businessName : effectiveSignatory)).trim(),
                sortCode: cleanSort,
                accountNumber: cleanAcc
              }
            : undefined,
          client: buildSwitchClient()
        })
      });

      const resData = await parseJsonResponse<any>(contractResp);
      if (!contractResp.ok) {
        throw new Error(resData?.error || 'Could not register contract with Jellyfish.');
      }
      setSwitchSuccess(resData);
    } catch (err: any) {
      console.error('Switch error:', err);
      alert(err.message || 'Could not complete switch. Please try again.');
    } finally {
      setSwitchSubmitting(false);
    }
  };

  // Preview the exact LOA that will be sent — opens the generated PDF in a
  // new tab. Creates no contract and calls no Medusa endpoint.
  const handlePreviewLoa = async () => {
    setLoaPreviewError(null);
    setLoaPreviewLoading(true);
    try {
      const token = (localStorage.getItem('nexgen_token') || localStorage.getItem('uswitch_token'));
      const resp = await fetch(`${API_BASE}/energy/jellyfish/loa/preview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token || ''}`
        },
        body: JSON.stringify({ client: buildSwitchClient() })
      });
      if (!resp.ok) {
        let msg = 'Could not generate the LOA preview.';
        try { const d = await resp.json(); if (d?.error) msg = d.error; } catch { /* keep default */ }
        throw new Error(msg);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err: any) {
      setLoaPreviewError(err?.message || 'Could not generate the LOA preview.');
    } finally {
      setLoaPreviewLoading(false);
    }
  };

  // Credit check: look the company up at Companies House by CRN, then the
  // form asks "Is this your company?" — only a confirmed lookup is sent
  // with the contract. Medusa has no credit-check endpoint of its own, so
  // this registry lookup is the check we run; the supplier runs its own
  // credit decision when the contract (with companyRegistrationNumber) is
  // submitted. A confirmed active LTD is what skips the one-month
  // pre-live upfront payment and gets the credit-checked price.
  const handleCreditCheck = async () => {
    const clean = companyNumber.replace(/[\s-]/g, '').toUpperCase();
    if (!/^(\d{8}|[A-Z]{2}\d{6})$/.test(clean)) {
      setCreditCheckError('Enter a valid 8-character Company Registration Number (e.g. 12345678).');
      return;
    }
    setCreditCheckLoading(true);
    setCreditCheckError(null);
    setCreditCheckResult(null);
    setCreditCheckConfirmed(false);
    setCreditCheckCheckedAt(null);
    setCreditPricesApplied(false);
    setAppliedCreditsafeId('');
    try {
      const resp = await fetch(`${API_BASE}/energy/jellyfish/credit-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyNumber: clean })
      });
      const data = await parseJsonResponse<any>(resp);
      setCreditCheckResult(data.company);
      setCreditCheckCheckedAt(data.creditCheck?.checkedAt || new Date().toISOString());
    } catch (err: any) {
      setCreditCheckError(err?.message || 'Could not check the company. Please try again.');
    } finally {
      setCreditCheckLoading(false);
    }
  };

  // Results page: re-run the search with the confirmed credit check
  // attached (the Creditsafe ID is forwarded to Medusa when supplied).
  const handleUpdateCreditPrices = async () => {
    const ok = await handleRunComparison({ useCreditPrice: true });
    if (ok) {
      setCreditPricesApplied(true);
      setAppliedCreditsafeId(creditsafeId.trim());
    }
  };

  // Results page: back to standard prices — re-run without the credit
  // check so the tariffs go back to standard Medusa rates.
  const handlePricingModeStandard = async () => {
    if (!creditPricesApplied) {
      setPricingMode('standard');
      return;
    }
    const ok = await handleRunComparison({ useCreditPrice: false });
    if (ok) {
      setPricingMode('standard');
      setCreditPricesApplied(false);
      setAppliedCreditsafeId('');
    }
  };

  // Download the exact LOA that was sent with the created contract.
  const handleDownloadLoa = async () => {
    if (!switchSuccess?.contractId) return;
    setLoaDownloadError(null);
    try {
      const resp = await fetch(`${API_BASE}/energy/jellyfish/contract/${switchSuccess.contractId}/loa`);
      if (!resp.ok) throw new Error('unavailable');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `LOA-${switchSuccess.contractId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setLoaDownloadError('The saved LOA copy is not available — it is only kept for contracts created since the last backend restart.');
    }
  };

  // "Your Bill" step: turn an average monthly bill into estimated annual
  // usage, then auto-select the matching usage-size card on the next step.
  const handleCalculateBill = () => {
    const rates = customerType === 'business' ? BILL_RATES.business : BILL_RATES.residential;
    const elecBill = fuelType !== 'gas' ? parseFloat(monthlyElecBill) : NaN;
    const gasBill = fuelType !== 'electricity' ? parseFloat(monthlyGasBill) : NaN;
    if ((fuelType !== 'gas' && !(elecBill > 0)) || (fuelType !== 'electricity' && !(gasBill > 0))) {
      setBillError('Please enter your average monthly bill (more than £0) for each fuel shown.');
      return;
    }
    const elecKwh = fuelType !== 'gas'
      ? billToAnnualKwh(elecBill, rates.elec.unitRatePence, rates.elec.standingChargePencePerDay, rates.elec.vat)
      : null;
    const gasKwh = fuelType !== 'electricity'
      ? billToAnnualKwh(gasBill, rates.gas.unitRatePence, rates.gas.standingChargePencePerDay, rates.gas.vat)
      : null;
    const isBusiness = customerType === 'business';
    const buckets: SizeBucket[] = [];
    if (elecKwh !== null) buckets.push(kwhToSizeBucket(elecKwh, isBusiness, 'elec'));
    if (gasKwh !== null) buckets.push(kwhToSizeBucket(gasKwh, isBusiness, 'gas'));
    const rank: Record<SizeBucket, number> = { small: 0, medium: 1, large: 2 };
    const size: SizeBucket = buckets.reduce((a, b) => (rank[b] > rank[a] ? b : a), 'small' as SizeBucket);
    setPropertySize(size);
    if (elecKwh !== null) setAnnualElecKwh(String(elecKwh));
    if (gasKwh !== null) setAnnualGasKwh(String(gasKwh));
    setUsageType('estimate');
    setBillEstimate({ elec: elecKwh, gas: gasKwh, accuracy: billAccuracy });
    setBillError('');
    setStep(5);
  };

  // Helper selectors
  const nextStep = () => setStep(prev => Math.min(prev + 1, 5));
  const prevStep = () => setStep(prev => Math.max(prev - 1, 1));

  // Filtered addresses for search
  const searchQuery = addressSearch.trim().toLowerCase();
  const filteredAddresses = addressList.filter(a => 
    a.toLowerCase().includes(searchQuery)
  );

  // If user searched for something custom not in the list
  const customQueryAddress = addressSearch.trim().length > 1
    ? `${addressSearch.trim()}, ${locationInfo?.district ? locationInfo.district + ', ' : ''}${postcode}`
    : null;

  return (
    <div className="journey-page-wrapper">
      <div className="container">

        {/* TOP TRUST & PROGRESS HEADER */}
        {step < 5 && (
          <div className="stepper-container">
            <div className="step-count">Step {step} of {STEP_TITLES.length} · {STEP_TITLES[step - 1]}</div>
            {/* Stepper Bar */}
            <div className="stepper-steps">
              <div 
                className="stepper-progress-fill" 
                style={{ width: `${((step - 1) / (STEP_TITLES.length - 1)) * 100}%` }}
              ></div>
              {STEP_TITLES.map((title, idx) => {
                const stepNum = idx + 1;
                const isCompleted = step > stepNum;
                const isActive = step === stepNum;

                return (
                  <div 
                    key={idx} 
                    className={`stepper-item ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                    onClick={() => isCompleted && setStep(stepNum)}
                  >
                    <div className="stepper-circle">
                      {isCompleted ? <Check size={18} strokeWidth={3} /> : stepNum}
                    </div>
                    <span className="stepper-label">{title}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* LOADING ANIMATION STATE */}
        {loading && (
          <div className="wizard-layout">
            <div className="wizard-card" style={{ textAlign: 'center', padding: '60px 32px' }}>
              <div style={{ width: '80px', height: '80px', borderRadius: '50%', background: '#e6f7ec', color: '#00b050', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
                <RefreshCw size={40} className="animate-spin" />
              </div>
              <h2 style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--brand-primary)', marginBottom: '8px' }}>
                Searching Live UK Energy Tariffs
              </h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', maxWidth: '480px', margin: '0 auto 24px' }}>
                Connecting to Jellyfish Energy Medusa platform to find the cheapest fixed and green tariffs for <strong>{postcode}</strong>...
              </p>
              <div style={{ maxWidth: '320px', margin: '0 auto' }}>
                <div className="wizard-progress">
                  <div className="wizard-progress-bar is-loading"></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STEP 1: FUEL SELECTION */}
        {/* ========================================================================= */}
        {!loading && step === 1 && (
          <div className="wizard-layout">
            <div className="wizard-card">
              <div className="wizard-header">
                {(selectedAddress || postcode) && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: '#e6f7ec', color: '#008a00', fontSize: '0.82rem', fontWeight: 700, padding: '5px 12px', borderRadius: '999px', border: '1px solid #bbf7d0', marginBottom: '12px' }}>
                    <MapPin size={14} /> {selectedAddress || postcode}
                  </div>
                )}
                <h2>Which fuel do you want to compare?</h2>
                <p>{customerType === 'business' ? 'UK businesses save the most money by switching both gas and electricity together with a single supplier.' : 'UK households save the most money by switching both gas and electricity together with a single supplier.'}</p>
              </div>

              <div className="wizard-options-grid">
                {/* DUAL FUEL */}
                <div 
                  className={`wizard-option-box ${fuelType === 'both' ? 'selected' : ''}`}
                  onClick={() => setFuelType('both')}
                >
                  <span className="wizard-option-badge">Most Popular • Save up to £240</span>
                  <div className="icon-wrap" style={{ display: 'flex', gap: '2px' }}>
                    <Zap size={24} />
                    <Flame size={24} />
                  </div>
                  <span className="wizard-option-title">Gas & Electricity</span>
                  <span className="wizard-option-subtitle">
                    Dual fuel deal. Combine both bills with one supplier for maximum discounts.
                  </span>
                </div>

                {/* ELEC ONLY */}
                <div 
                  className={`wizard-option-box ${fuelType === 'electricity' ? 'selected' : ''}`}
                  onClick={() => setFuelType('electricity')}
                >
                  <div className="icon-wrap">
                    <Zap size={28} />
                  </div>
                  <span className="wizard-option-title">Electricity Only</span>
                  <span className="wizard-option-subtitle">
                    For all-electric properties, flats, heat pumps, or storage heater setups.
                  </span>
                </div>

                {/* GAS ONLY */}
                <div 
                  className={`wizard-option-box ${fuelType === 'gas' ? 'selected' : ''}`}
                  onClick={() => setFuelType('gas')}
                >
                  <div className="icon-wrap">
                    <Flame size={28} />
                  </div>
                  <span className="wizard-option-title">Gas Only</span>
                  <span className="wizard-option-subtitle">
                    Mains gas boiler supply only (when electricity is billed separately).
                  </span>
                </div>
              </div>

              <div className="wizard-actions">
                <button onClick={() => router.push('/energy')} className="btn-outline">
                  <ChevronLeft size={16} /> Back
                </button>
                <button onClick={nextStep} className="btn-primary">
                  Continue <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STEP 2: CURRENT SUPPLIER */}
        {/* ========================================================================= */}
        {!loading && step === 2 && (
          <div className="wizard-layout">
            <div className="wizard-card">
              <div className="wizard-header">
                <h2>Who currently supplies your energy?</h2>
                <p>Choose your current energy provider so we can compare prices against your existing tariff.</p>
              </div>

              {fuelType === 'both' && (
                <div style={{ marginBottom: '20px', background: '#f8fafc', padding: '12px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.925rem', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    Are both gas & electricity with the same supplier?
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button 
                      type="button" 
                      onClick={() => {
                        setSameSupplier(true);
                        setGasOtherMode(false);
                        setGasSupplier(primaryOtherMode ? customPrimarySupplier : elecSupplier);
                      }}
                      style={{ padding: '6px 14px', borderRadius: '999px', fontSize: '0.85rem', fontWeight: 700, background: sameSupplier ? '#00b050' : '#e2e8f0', color: sameSupplier ? 'white' : '#64748b' }}
                    >
                      Yes
                    </button>
                    <button 
                      type="button" 
                      onClick={() => setSameSupplier(false)}
                      style={{ padding: '6px 14px', borderRadius: '999px', fontSize: '0.85rem', fontWeight: 700, background: !sameSupplier ? '#00b050' : '#e2e8f0', color: !sameSupplier ? 'white' : '#64748b' }}
                    >
                      No
                    </button>
                  </div>
                </div>
              )}

              {/* Electricity or Joint Supplier Grid */}
              <div className="form-group">
                <label className="form-label">
                  {fuelType === 'gas' ? 'Select Gas Supplier' : sameSupplier ? 'Select Current Supplier' : 'Select Electricity Supplier'}
                </label>
                <div className="supplier-grid">
                  {(customerType === 'business' ? TOP_BUSINESS_SUPPLIERS : TOP_SUPPLIERS).map((s, idx) => {
                    const current = fuelType === 'gas' ? gasSupplier : elecSupplier;
                    const isSelected = !primaryOtherMode && current === s.name;
                    return (
                      <div 
                        key={idx}
                        className={`supplier-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          setPrimaryOtherMode(false);
                          if (fuelType === 'gas') setGasSupplier(s.name);
                          else {
                            setElecSupplier(s.name);
                            if (sameSupplier) setGasSupplier(s.name);
                          }
                        }}
                      >
                        <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: s.color }}></div>
                        <span className="supplier-card-badge">{s.name}</span>
                      </div>
                    );
                  })}
                  <div
                    className={`supplier-card ${primaryOtherMode ? 'selected' : ''}`}
                    onClick={() => {
                      setPrimaryOtherMode(true);
                      if (fuelType === 'gas') {
                        setGasSupplier(customPrimarySupplier.trim());
                      } else {
                        setElecSupplier(customPrimarySupplier.trim());
                        if (sameSupplier) setGasSupplier(customPrimarySupplier.trim());
                      }
                    }}
                  >
                    <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#64748b' }}></div>
                    <span className="supplier-card-badge">Other</span>
                    <span style={{ fontSize: '0.725rem', color: '#64748b' }}>Enter manually</span>
                  </div>
                </div>

                {primaryOtherMode && (
                  <div style={{ marginTop: '14px' }}>
                    <label className="form-label" style={{ fontSize: '0.85rem' }}>
                      Enter your {fuelType === 'gas' ? 'gas' : sameSupplier ? 'current energy' : 'electricity'} supplier name *
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. So Energy, Utility Warehouse, Ecotricity, Outfox the Market"
                      value={customPrimarySupplier}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomPrimarySupplier(val);
                        if (fuelType === 'gas') {
                          setGasSupplier(val);
                        } else {
                          setElecSupplier(val);
                          if (sameSupplier) setGasSupplier(val);
                        }
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Separate Gas Supplier Grid (if dual fuel and different suppliers) */}
              {fuelType === 'both' && !sameSupplier && (
                <div className="form-group" style={{ marginTop: '24px' }}>
                  <label className="form-label">Select Gas Supplier</label>
                  <div className="supplier-grid">
                    {(customerType === 'business' ? TOP_BUSINESS_SUPPLIERS : TOP_SUPPLIERS).map((s, idx) => {
                      const isSelected = !gasOtherMode && gasSupplier === s.name;
                      return (
                        <div 
                          key={idx}
                          className={`supplier-card ${isSelected ? 'selected' : ''}`}
                          onClick={() => {
                            setGasOtherMode(false);
                            setGasSupplier(s.name);
                          }}
                        >
                          <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: s.color }}></div>
                          <span className="supplier-card-badge">{s.name}</span>
                          </div>
                      );
                    })}
                    <div
                      className={`supplier-card ${gasOtherMode ? 'selected' : ''}`}
                      onClick={() => {
                        setGasOtherMode(true);
                        setGasSupplier(customGasSupplier.trim());
                      }}
                    >
                      <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#64748b' }}></div>
                      <span className="supplier-card-badge">Other</span>
                      <span style={{ fontSize: '0.725rem', color: '#64748b' }}>Enter manually</span>
                    </div>
                  </div>

                  {gasOtherMode && (
                    <div style={{ marginTop: '14px' }}>
                      <label className="form-label" style={{ fontSize: '0.85rem' }}>
                        Enter your gas supplier name *
                      </label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. So Energy, Utility Warehouse, Ecotricity"
                        value={customGasSupplier}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomGasSupplier(val);
                          setGasSupplier(val);
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="wizard-actions">
                <button onClick={prevStep} className="btn-outline">
                  <ChevronLeft size={16} /> Back
                </button>
                <button
                  onClick={nextStep}
                  className="btn-primary"
                  disabled={
                    (primaryOtherMode && !customPrimarySupplier.trim()) ||
                    (fuelType === 'both' && !sameSupplier && gasOtherMode && !customGasSupplier.trim())
                  }
                >
                  Continue <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STEP 3: PAYMENT METHOD */}
        {/* ========================================================================= */}
        {!loading && step === 3 && (
          <div className="wizard-layout">
            <div className="wizard-card">
              <div className="wizard-header">
                <h2>How do you pay for your energy?</h2>
                <p>Paying by Direct Debit unlocks the cheapest fixed energy tariffs on the UK market.</p>
              </div>

              <div className="wizard-options-grid">
                {/* DIRECT DEBIT */}
                <div 
                  className={`wizard-option-box ${paymentMethod === 'monthly-direct-debit' ? 'selected' : ''}`}
                  onClick={() => setPaymentMethod('monthly-direct-debit')}
                >
                  <span className="wizard-option-badge">Cheapest Tariffs</span>
                  <div className="icon-wrap">
                    <CreditCard size={28} />
                  </div>
                  <span className="wizard-option-title">Monthly Direct Debit</span>
                  <span className="wizard-option-subtitle">
                    Fixed regular monthly payments. Saves up to £80/year compared to bill payments.
                  </span>
                </div>

                {/* RECEIPT OF BILL */}
                <div 
                  className={`wizard-option-box ${paymentMethod === 'quarterly-bill' ? 'selected' : ''}`}
                  onClick={() => setPaymentMethod('quarterly-bill')}
                >
                  <div className="icon-wrap">
                    <FileText size={28} />
                  </div>
                  <span className="wizard-option-title">Pay On Receipt of Bill</span>
                  <span className="wizard-option-subtitle">
                    Quarterly bills paid via card, online banking, or cheque when your bill arrives.
                  </span>
                </div>

                {/* PREPAYMENT */}
                <div 
                  className={`wizard-option-box ${paymentMethod === 'prepayment' ? 'selected' : ''}`}
                  onClick={() => setPaymentMethod('prepayment')}
                >
                  <div className="icon-wrap">
                    <Zap size={28} />
                  </div>
                  <span className="wizard-option-title">Prepayment Meter</span>
                  <span className="wizard-option-subtitle">
                    Pay-as-you-go key, card, or smartphone top-up app before you use energy.
                  </span>
                </div>
              </div>

              <div className="wizard-actions">
                <button onClick={prevStep} className="btn-outline">
                  <ChevronLeft size={16} /> Back
                </button>
                <button onClick={nextStep} className="btn-primary">
                  Continue <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STEP 4: YOUR BILL */}
        {/* ========================================================================= */}
        {/* "Your Bill" step temporarily disabled (Dec 2026, Muhammad).
            To restore: remove this comment wrapper and re-add 'Your Bill' to STEP_TITLES.
            Original code follows inside this comment.
          <div className="wizard-layout">
            <div className="wizard-card">
              <div className="wizard-header">
                <h2>What is your average energy bill?</h2>
                <p>Tell us what you usually pay and we&apos;ll estimate your annual usage — no bill needed after this.</p>
              </div>

              <label className="form-label">Is this amount from your actual bill, or your best guess?</label>
              <div style={{ display: 'flex', background: '#f1f5f9', padding: '4px', borderRadius: '999px', marginBottom: '24px' }}>
                <button
                  type="button"
                  onClick={() => setBillAccuracy('exact')}
                  style={{
                    flex: 1,
                    padding: '10px 16px',
                    borderRadius: '999px',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    background: billAccuracy === 'exact' ? '#00b050' : 'transparent',
                    color: billAccuracy === 'exact' ? 'white' : '#64748b'
                  }}
                >
                  Exact bill
                </button>
                <button
                  type="button"
                  onClick={() => setBillAccuracy('estimated')}
                  style={{
                    flex: 1,
                    padding: '10px 16px',
                    borderRadius: '999px',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    background: billAccuracy === 'estimated' ? '#00b050' : 'transparent',
                    color: billAccuracy === 'estimated' ? 'white' : '#64748b'
                  }}
                >
                  Estimated bill
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: fuelType === 'both' ? '1fr 1fr' : '1fr', gap: '16px', marginBottom: '16px' }}>
                {fuelType !== 'gas' && (
                  <div className="form-group">
                    <label className="form-label" htmlFor="bill-elec">Average electricity bill (£ / month)</label>
                    <input
                      id="bill-elec"
                      type="number"
                      min="0"
                      step="1"
                      inputMode="decimal"
                      className="form-control"
                      placeholder="e.g. 85"
                      value={monthlyElecBill}
                      onChange={(e) => {
                        setMonthlyElecBill(e.target.value);
                        setBillError('');
                      }}
                    />
                  </div>
                )}
                {fuelType !== 'electricity' && (
                  <div className="form-group">
                    <label className="form-label" htmlFor="bill-gas">Average gas bill (£ / month)</label>
                    <input
                      id="bill-gas"
                      type="number"
                      min="0"
                      step="1"
                      inputMode="decimal"
                      className="form-control"
                      placeholder="e.g. 60"
                      value={monthlyGasBill}
                      onChange={(e) => {
                        setMonthlyGasBill(e.target.value);
                        setBillError('');
                      }}
                    />
                  </div>
                )}
              </div>

              {billError && (
                <span style={{ color: '#ef4444', fontSize: '0.85rem', fontWeight: 600, display: 'block', marginBottom: '12px' }}>{billError}</span>
              )}

              <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0 0 20px' }}>
                {customerType === 'business'
                  ? 'Estimated using UK average business rates — electricity 30p/kWh + 45p/day standing charge, gas 8p/kWh + 35p/day standing charge, plus 20% VAT.'
                  : 'Estimated using UK average rates — electricity 25p/kWh + 55p/day standing charge, gas 6.5p/kWh + 30p/day standing charge, plus 5% VAT.'}
              </p>

              <div className="wizard-actions">
                <button onClick={prevStep} className="btn-outline">
                  <ChevronLeft size={16} /> Back
                </button>
                <button onClick={handleCalculateBill} className="btn-primary">
                  Calculate my usage <ChevronRight size={16} />
                </button>
              </div>

              <div style={{ textAlign: 'center', marginTop: '14px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setBillError('');
                    setStep(5);
                  }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', fontSize: '0.88rem', fontWeight: 600, textDecoration: 'underline' }}
                >
                  I don&apos;t know my bill — skip
                </button>
              </div>
            </div>
          </div>
        */}

        {/* ========================================================================= */}
        {/* STEP 4: USAGE ESTIMATOR */}
        {/* ========================================================================= */}
        {!loading && step === 4 && (
          <div className="wizard-layout">
            <div className="wizard-card">
              <div className="wizard-header">
                <h2>How much energy do you use?</h2>
                <p>{customerType === 'business' ? 'Select your business size or enter exact kWh from a recent energy bill.' : 'Select your home size or enter exact kWh from a recent energy bill.'}</p>
                {billEstimate && (
                  <p style={{ fontSize: '0.85rem', color: '#008a00', fontWeight: 600, marginTop: '6px' }}>
                    {billEstimate.accuracy === 'exact' ? 'Calculated from your exact bill:' : 'Estimated from your bill:'} {billEstimate.elec !== null && `~${billEstimate.elec.toLocaleString()} kWh electricity a year`}{billEstimate.elec !== null && billEstimate.gas !== null && ' / '}{billEstimate.gas !== null && `~${billEstimate.gas.toLocaleString()} kWh gas a year`}
                  </p>
                )}
              </div>

              {/* Estimation Mode Toggle */}
              <div style={{ display: 'flex', background: '#f1f5f9', padding: '4px', borderRadius: '999px', marginBottom: '24px' }}>
                <button
                  type="button"
                  onClick={() => setUsageType('estimate')}
                  style={{
                    flex: 1,
                    padding: '10px 16px',
                    borderRadius: '999px',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    background: usageType === 'estimate' ? '#00b050' : 'transparent',
                    color: usageType === 'estimate' ? 'white' : '#64748b'
                  }}
                >
                  {customerType === 'business' ? 'Estimate by Business Size' : 'Estimate by Home Size'}
                </button>
                <button
                  type="button"
                  onClick={() => setUsageType('exact')}
                  style={{
                    flex: 1,
                    padding: '10px 16px',
                    borderRadius: '999px',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    background: usageType === 'exact' ? '#00b050' : 'transparent',
                    color: usageType === 'exact' ? 'white' : '#64748b'
                  }}
                >
                  Exact Usage (kWh / Bill)
                </button>
              </div>

              {/* Premises Consumption Cards */}
              {usageType === 'estimate' ? (
                <div className="wizard-options-grid">
                  {customerType === 'business' ? (
                    <>
                      <div 
                        className={`wizard-option-box ${propertySize === 'small' ? 'selected' : ''}`}
                        onClick={() => {
                          setPropertySize('small');
                          setAnnualElecKwh('10000');
                          setAnnualGasKwh('25000');
                        }}
                      >
                        <div className="icon-wrap">
                          <Building size={28} />
                        </div>
                        <span className="wizard-option-title">Micro-business / Small Unit</span>
                        <span className="wizard-option-subtitle">
                          Local shop, independent cafe, small private office.<br />
                          ~10,000 kWh Elec • 25,000 kWh Gas
                        </span>
                      </div>

                      <div 
                        className={`wizard-option-box ${propertySize === 'medium' ? 'selected' : ''}`}
                        onClick={() => {
                          setPropertySize('medium');
                          setAnnualElecKwh('30000');
                          setAnnualGasKwh('75000');
                        }}
                      >
                        <span className="wizard-option-badge">Most Common SME</span>
                        <div className="icon-wrap">
                          <Building size={32} />
                        </div>
                        <span className="wizard-option-title">Medium SME Premises</span>
                        <span className="wizard-option-subtitle">
                          Restaurant, multi-room commercial office, clinic.<br />
                          ~30,000 kWh Elec • 75,000 kWh Gas
                        </span>
                      </div>

                      <div 
                        className={`wizard-option-box ${propertySize === 'large' ? 'selected' : ''}`}
                        onClick={() => {
                          setPropertySize('large');
                          setAnnualElecKwh('85000');
                          setAnnualGasKwh('200000');
                        }}
                      >
                        <div className="icon-wrap">
                          <Building size={36} />
                        </div>
                        <span className="wizard-option-title">Large Commercial / Industrial</span>
                        <span className="wizard-option-subtitle">
                          Warehouse, factory, hotel, supermarket, multi-site.<br />
                          ~85,000 kWh Elec • 200,000 kWh Gas
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div 
                        className={`wizard-option-box ${propertySize === 'small' ? 'selected' : ''}`}
                        onClick={() => {
                          setPropertySize('small');
                          setAnnualElecKwh('1800');
                          setAnnualGasKwh('6000');
                        }}
                      >
                        <div className="icon-wrap">
                          <Home size={28} />
                        </div>
                        <span className="wizard-option-title">1 - 2 Bedrooms</span>
                        <span className="wizard-option-subtitle">
                          Flat or small terraced house. 1-2 occupants.<br />
                          ~1,800 kWh Elec • 6,000 kWh Gas
                        </span>
                      </div>

                      <div 
                        className={`wizard-option-box ${propertySize === 'medium' ? 'selected' : ''}`}
                        onClick={() => {
                          setPropertySize('medium');
                          setAnnualElecKwh('2900');
                          setAnnualGasKwh('11500');
                        }}
                      >
                        <span className="wizard-option-badge">UK Average</span>
                        <div className="icon-wrap">
                          <Home size={32} />
                        </div>
                        <span className="wizard-option-title">3 Bedrooms</span>
                        <span className="wizard-option-subtitle">
                          Semi-detached or terraced. 3-4 occupants.<br />
                          ~2,900 kWh Elec • 11,500 kWh Gas
                        </span>
                      </div>

                      <div 
                        className={`wizard-option-box ${propertySize === 'large' ? 'selected' : ''}`}
                        onClick={() => {
                          setPropertySize('large');
                          setAnnualElecKwh('4300');
                          setAnnualGasKwh('17000');
                        }}
                      >
                        <div className="icon-wrap">
                          <Home size={36} />
                        </div>
                        <span className="wizard-option-title">4+ Bedrooms</span>
                        <span className="wizard-option-subtitle">
                          Large detached home. 5+ occupants.<br />
                          ~4,300 kWh Elec • 17,000 kWh Gas
                        </span>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
                  {fuelType !== 'gas' && (
                    <div className="form-group">
                      <label className="form-label">Electricity Usage (kWh / year)</label>
                      <input 
                        type="number" 
                        className="form-control"
                        value={annualElecKwh}
                        onChange={(e) => setAnnualElecKwh(e.target.value)}
                        placeholder="e.g. 2900"
                      />
                      <span style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '4px', display: 'block' }}>
                        {customerType === 'business' ? 'Medium business default: 30,000 kWh' : 'Medium home default: 2,900 kWh'}
                      </span>
                    </div>
                  )}

                  {fuelType !== 'electricity' && (
                    <div className="form-group">
                      <label className="form-label">Gas Usage (kWh / year)</label>
                      <input 
                        type="number" 
                        className="form-control"
                        value={annualGasKwh}
                        onChange={(e) => setAnnualGasKwh(e.target.value)}
                        placeholder="e.g. 11500"
                      />
                      <span style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '4px', display: 'block' }}>
                        {customerType === 'business' ? 'Medium business default: 75,000 kWh' : 'Medium home default: 11,500 kWh'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Contract Duration Preference (3 to 36 Months) */}
              <div style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '14px',
                padding: '16px 20px',
                marginBottom: '16px'
              }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a', marginBottom: '4px' }}>
                  Preferred Contract Length
                </div>
                <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 12px' }}>
                  Compare all contract terms or focus on 12, 24, or 36 month fixed packages.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {[
                    { value: 'all' as const, label: 'All Terms (3–36M)' },
                    { value: 36, label: '36 Months' },
                    { value: 24, label: '24 Months' },
                    { value: 12, label: '12 Months' },
                    { value: 6, label: '6 Months' },
                    { value: 3, label: '3 Months' }
                  ].map((opt) => {
                    const active = selectedTerm === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        onClick={() => setSelectedTerm(opt.value)}
                        style={{
                          padding: '8px 14px',
                          borderRadius: '999px',
                          border: active ? '1.5px solid #00b050' : '1px solid #cbd5e1',
                          background: active ? '#ecfdf5' : '#ffffff',
                          color: active ? '#065f46' : '#334155',
                          fontWeight: 700,
                          fontSize: '0.84rem',
                          cursor: 'pointer'
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Postcode/Address Live Lookup Info + Optional Meter Numbers */}
              <div style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '14px',
                padding: '14px 18px',
                marginBottom: '18px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ fontSize: '0.84rem', color: '#334155' }}>
                    No meter numbers needed — we’ll find tariffs for <strong>{postcode}</strong>.
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMeterInputs((prev) => !prev)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#00b050',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      padding: 0
                    }}
                  >
                    {showMeterInputs ? 'Hide MPAN/MPRN ▲' : 'Have your MPAN/MPRN? (Optional) ▼'}
                  </button>
                </div>

                {showMeterInputs && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                    {(fuelType === 'electricity' || fuelType === 'both') && (
                      <div>
                        <label htmlFor="elec-mpan-input" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                          Electricity MPAN (Optional, 13 digits)
                        </label>
                        <input
                          id="elec-mpan-input"
                          type="text"
                          className="form-control"
                          value={mpan}
                          onChange={(e) => setMpan(e.target.value)}
                          placeholder="Leave blank to fetch by postcode"
                          maxLength={21}
                        />
                      </div>
                    )}
                    {(fuelType === 'gas' || fuelType === 'both') && (
                      <div>
                        <label htmlFor="gas-mprn-input" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                          Gas MPRN (Optional, 6–12 digits)
                        </label>
                        <input
                          id="gas-mprn-input"
                          type="text"
                          className="form-control"
                          value={mprn}
                          onChange={(e) => setMprn(e.target.value)}
                          placeholder="Leave blank to fetch by postcode"
                          maxLength={12}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {customerType === 'residential' && (
                <div style={{
                  background: '#ffffff',
                  border: `1.5px solid ${usageEmailError ? '#ef4444' : '#cbd5e1'}`,
                  borderRadius: '14px',
                  padding: '18px 20px',
                  marginBottom: '20px'
                }}>
                  <label htmlFor="home-quote-email" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.95rem', color: '#0f172a', marginBottom: '8px' }}>
                    <Mail size={17} style={{ color: '#00b050' }} />
                    Where should we send your personalised tariff quote? <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    id="home-quote-email"
                    type="email"
                    required
                    className="form-control"
                    value={switchEmail}
                    onChange={(e) => {
                      setSwitchEmail(e.target.value);
                      if (usageEmailError) setUsageEmailError('');
                    }}
                    placeholder="you@example.com"
                    style={{ width: '100%', padding: '12px 14px', fontSize: '0.95rem' }}
                  />
                  {usageEmailError ? (
                    <span style={{ display: 'block', marginTop: '6px', fontSize: '0.82rem', fontWeight: 600, color: '#dc2626' }}>
                      {usageEmailError}
                    </span>
                  ) : (
                    <span style={{ display: 'block', marginTop: '6px', fontSize: '0.8rem', color: '#64748b' }}>
                      Required for home energy quotes — saves your selected tariffs and preferences.
                    </span>
                  )}
                </div>
              )}

              {/* Selected Consumption Summary */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <span style={{ fontSize: '0.85rem', color: '#64748b', display: 'block' }}>Selected Annual Consumption:</span>
                  <span style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--brand-primary)' }}>
                    {fuelType !== 'gas' && `${Number(annualElecKwh || 0).toLocaleString()} kWh Elec`}
                    {fuelType === 'both' && ' · '}
                    {fuelType !== 'electricity' && `${Number(annualGasKwh || 0).toLocaleString()} kWh Gas`}
                  </span>
                </div>
              </div>

              <div className="wizard-actions">
                <button onClick={prevStep} className="btn-outline">
                  <ChevronLeft size={16} /> Back
                </button>
                <button 
                  onClick={() => handleRunComparison()} 
                  className="btn-primary"
                  style={{ fontSize: '1.05rem', padding: '14px 32px' }}
                >
                  Compare Live Tariffs <Sparkles size={18} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STEP 5: LIVE JELLYFISH RESULTS DASHBOARD */}
        {/* ========================================================================= */}
        {!loading && step === 5 && comparisonResults && (
          <div className="results-layout">
            
            {/* Header Results Summary Banner */}
            <div className="results-header-summary">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                  <span style={{ color: '#64748b', fontSize: '0.85rem' }}>
                    Postcode: <strong>{postcode}</strong>
                  </span>
                </div>
                <h1 style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--brand-primary)', letterSpacing: '-0.02em', marginBottom: '6px' }}>
                  {customerType === 'business' ? `Top Commercial Energy Deals for ${businessName || 'Your Business'}` : 'Top Energy Deals For Your Home'}
                </h1>
                <p style={{ color: '#64748b', fontSize: '0.95rem' }}>
                  {customerType === 'business'
                    ? `Showing ${comparisonResults.results.deals.length} fixed commercial tariffs compared against out-of-contract deemed rollover rates.`
                    : `Showing ${comparisonResults.results.deals.length} tariffs compared against the standard Ofgem energy price cap.`}
                </p>
              </div>

              <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '12px 20px', borderRadius: '16px', textAlign: 'right' }}>
                  <span style={{ fontSize: '0.8rem', color: '#64748b', display: 'block', fontWeight: 600 }}>{customerType === 'business' ? 'Deemed Rollover Baseline' : 'Current Baseline Cost'}</span>
                  <span style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--brand-primary)' }}>
                    {comparisonResults.results.currentPlan?.costMonthly !== undefined
                      ? `£${Number(comparisonResults.results.currentPlan.costMonthly).toFixed(2)}/mo`
                      : 'N/A'}
                  </span>
                </div>

                <button 
                  onClick={() => setStep(1)} 
                  className="btn-outline" 
                  style={{ padding: '10px 18px', fontSize: '0.85rem' }}
                >
                  Edit Answers
                </button>
              </div>
            </div>

            {/* Results Grid (Filters Sidebar + Deals List) */}
            <div className="results-grid">
              
              {/* SIDEBAR FILTERS */}
              <aside className="sidebar-filters">
                <div className="filter-section">
                  <span className="filter-title">Sort By</span>
                  <select 
                    className="form-control"
                    value={sortOption}
                    onChange={(e) => setSortOption(e.target.value as any)}
                  >
                    <option value="term_desc">Duration (36M → 3M · Gas then Elec)</option>
                    <option value="term_asc">Duration (3M → 36M · Gas then Elec)</option>
                    <option value="savings">Highest Annual Savings</option>
                    <option value="cost">Lowest Monthly Cost</option>
                  </select>
                </div>

                <div className="filter-section">
                  <span className="filter-title">Filter Features</span>
                  <label className="filter-option">
                    <input 
                      type="checkbox" 
                      checked={filterGreenOnly}
                      onChange={(e) => setFilterGreenOnly(e.target.checked)}
                    />
                    <span>100% Green Energy Only</span>
                  </label>
                  <label className="filter-option">
                    <input 
                      type="checkbox" 
                      checked={filterNoExitFees}
                      onChange={(e) => setFilterNoExitFees(e.target.checked)}
                    />
                    <span>No Exit Fees</span>
                  </label>
                  <label className="filter-option">
                    <input 
                      type="checkbox" 
                      checked={filterFixedOnly}
                      onChange={(e) => setFilterFixedOnly(e.target.checked)}
                    />
                    <span>Fixed Price Tariffs Only</span>
                  </label>
                </div>

              </aside>

              {/* DEALS LIST */}
              <section className="results-list">
                {comparisonResults.results.deals.length > 0 && (
                  <div style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px',
                    padding: '12px 16px',
                    marginBottom: '14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#475569' }}>Contract Duration:</span>
                      {[
                        { value: 'all' as const, label: 'All' },
                        ...((comparisonResults.results.availableTerms as number[] | undefined) || [36, 24, 12, 6, 3])
                          .slice()
                          .sort((a, b) => b - a)
                          .map((t) => ({ value: t, label: `${t} Months` }))
                      ].map((tab) => {
                        const active = selectedTerm === tab.value;
                        return (
                          <button
                            key={String(tab.value)}
                            type="button"
                            onClick={() => setSelectedTerm(tab.value)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '999px',
                              border: active ? '1.5px solid #001f44' : '1px solid #cbd5e1',
                              background: active ? '#001f44' : '#ffffff',
                              color: active ? '#ffffff' : '#334155',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                              cursor: 'pointer'
                            }}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                      {comparisonResults.quoteMode === 'exact_meter'
                        ? 'Quoted for your exact MPAN/MPRN'
                        : `Quoted by postcode (${comparisonResults.dnoRegion || postcode})`}
                    </span>
                  </div>
                )}
                {comparisonResults.results.deals.length > 0 && comparisonResults.results.fuelStatus && (['electricity', 'gas'] as const).filter((f) => (fuelType === 'both' || fuelType === f) && comparisonResults.results.fuelStatus[f]?.searched && comparisonResults.results.fuelStatus[f]?.deals === 0).map((f) => (
                  f === 'gas' ? (
                    <div key={f}>{renderGasLeadCard()}</div>
                  ) : (
                    <div key={f} style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '12px', padding: '10px 14px', marginBottom: '12px', fontSize: '0.85rem', color: '#92400e' }}>
                      <strong style={{ textTransform: 'capitalize' }}>{f}</strong>: {comparisonResults.results.fuelStatus[f]?.error || 'no tariffs returned for this meter.'} Try your real MPAN on the Usage step for exact-meter quotes.
                    </div>
                  )
                ))}
                {/* Pricing choice (business only): standard vs credit-checked prices */}
                {customerType === 'business' && (
                  <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '16px 18px', marginBottom: '14px' }}>
                    <h3 style={{ margin: '0 0 4px', fontSize: '1.05rem', fontWeight: 800, color: 'var(--brand-primary)' }}>Choose your pricing</h3>
                    <p style={{ margin: '0 0 12px', fontSize: '0.85rem', color: '#64748b' }}>
                      Medusa gives a slightly lower price after a credit check, and a confirmed active LTD skips the one-month pre-live upfront payment.
                    </p>
                    {creditPricesApplied && creditCheckResult && (
                      <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '10px', padding: '10px 12px', marginBottom: '12px', fontSize: '0.85rem', color: '#15803d', fontWeight: 700 }}>
                        ✓ {appliedCreditsafeId
                          ? `Showing credit-checked prices (Creditsafe) for ${creditCheckResult.companyName}`
                          : `Company confirmed — ${creditCheckResult.companyName}. Standard rates shown; the confirmed check is saved for switching.`}
                      </div>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                      <button
                        type="button"
                        onClick={handlePricingModeStandard}
                        style={{
                          textAlign: 'left', padding: '12px 14px', borderRadius: '12px', cursor: 'pointer',
                          border: pricingMode === 'standard' ? '2px solid #001f44' : '1px solid #cbd5e1',
                          background: pricingMode === 'standard' ? '#f8fafc' : '#ffffff'
                        }}
                      >
                        <span style={{ display: 'block', fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>Standard prices</span>
                        <span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>Without credit check — standard Medusa rates.</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPricingMode('credit')}
                        style={{
                          textAlign: 'left', padding: '12px 14px', borderRadius: '12px', cursor: 'pointer',
                          border: pricingMode === 'credit' ? '2px solid #15803d' : '1px solid #cbd5e1',
                          background: pricingMode === 'credit' ? '#f0fdf4' : '#ffffff'
                        }}
                      >
                        <span style={{ display: 'block', fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>Credit-checked prices</span>
                        <span style={{ display: 'block', fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>Usually lower for LTD companies, and no pre-live upfront payment.</span>
                      </button>
                    </div>
                    {pricingMode === 'credit' && (
                      <div style={{ marginTop: '14px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                        <label className="form-label" style={{ fontSize: '0.85rem' }}>Company Number (CRN)</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            type="text"
                            className="form-control"
                            value={companyNumber}
                            onChange={(e) => { setCompanyNumber(e.target.value); setCreditCheckResult(null); setCreditCheckConfirmed(false); setCreditCheckError(null); setCreditPricesApplied(false); setAppliedCreditsafeId(''); }}
                            placeholder="e.g. 12345678"
                            style={{ flex: 1 }}
                          />
                          <button
                            type="button"
                            onClick={handleCreditCheck}
                            disabled={creditCheckLoading || !companyNumber.trim()}
                            style={{
                              whiteSpace: 'nowrap', padding: '0 14px', borderRadius: '8px', border: '1px solid #1e40af',
                              background: creditCheckLoading || !companyNumber.trim() ? '#e2e8f0' : '#1e40af',
                              color: creditCheckLoading || !companyNumber.trim() ? '#64748b' : '#fff',
                              fontWeight: 700, fontSize: '0.82rem',
                              cursor: creditCheckLoading || !companyNumber.trim() ? 'not-allowed' : 'pointer'
                            }}
                          >
                            {creditCheckLoading ? 'Checking…' : 'Check company'}
                          </button>
                        </div>
                        {creditCheckError && (
                          <p style={{ margin: '10px 0 0', fontSize: '0.85rem', color: '#b91c1c' }}>{creditCheckError}</p>
                        )}
                        {creditCheckResult && !creditCheckConfirmed && creditCheckResult.companyStatus === 'active' && (
                          <div style={{ marginTop: '12px', padding: '12px 14px', borderRadius: '10px', border: '1px solid #bfdbfe', background: '#eff6ff' }}>
                            <p style={{ margin: '0 0 4px', fontSize: '0.9rem', fontWeight: 800, color: '#0f172a' }}>{creditCheckResult.companyName}</p>
                            <p style={{ margin: '0 0 4px', fontSize: '0.82rem', color: '#475569' }}>{creditCheckResult.registeredOfficeAddress || 'No registered address on file'}</p>
                            <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: '#475569' }}>
                              Company No. {creditCheckResult.companyNumber}
                              {' · '}Incorporated {creditCheckResult.dateOfCreation || '—'}
                            </p>
                            <p style={{ margin: '0 0 8px', fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Is this your company?</p>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                              <button type="button" onClick={() => setCreditCheckConfirmed(true)} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#15803d', color: '#fff', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer' }}>
                                Yes, this is my company
                              </button>
                              <button type="button" onClick={() => { setCreditCheckResult(null); setCreditCheckCheckedAt(null); }} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer' }}>
                                No, wrong company
                              </button>
                            </div>
                          </div>
                        )}
                        {creditCheckResult && !creditCheckConfirmed && creditCheckResult.companyStatus !== 'active' && (
                          <p style={{ margin: '10px 0 0', fontSize: '0.85rem', color: '#b45309' }}>
                            {creditCheckResult.companyName} is {creditCheckResult.companyStatus} at Companies House, so it cannot pass the credit check. Check the company number and try again.
                          </p>
                        )}
                        {creditCheckResult && creditCheckConfirmed && (
                          <div style={{ marginTop: '12px', padding: '12px 14px', borderRadius: '10px', border: '1px solid #86efac', background: '#f0fdf4' }}>
                            <p style={{ margin: '0 0 4px', fontSize: '0.9rem', fontWeight: 800, color: '#15803d' }}>✓ Company confirmed — {creditCheckResult.companyName}</p>
                            <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: '#475569' }}>
                              Credit check passed at Companies House. A confirmed active LTD skips the one-month pre-live upfront payment and gets the credit-checked price.
                            </p>
                            <div className="form-group" style={{ marginBottom: '10px' }}>
                              <label className="form-label" style={{ fontSize: '0.8rem' }}>Creditsafe ID (optional)</label>
                              <input
                                type="text"
                                className="form-control"
                                value={creditsafeId}
                                onChange={(e) => setCreditsafeId(e.target.value)}
                                placeholder="e.g. GB12345678 — only if you have a Creditsafe account"
                                style={{ fontSize: '0.85rem' }}
                              />
                              <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '3px', display: 'block' }}>
                                If you have a Creditsafe ID for this company, Medusa uses it for the credit-checked price. Leave blank otherwise — the supplier still runs its own check on submission.
                              </span>
                            </div>
                            <button type="button" onClick={handleUpdateCreditPrices} className="btn-primary" style={{ padding: '10px 18px', fontSize: '0.88rem' }}>
                              Show credit-checked prices
                            </button>
                            <span style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '8px', display: 'block' }}>
                              Without a Creditsafe ID, Medusa shows the same rates — the confirmed check is saved and will be used when you switch, so the modal will not ask again.
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {comparisonResults.results.deals.length === 0 ? (
                  <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '18px', padding: '28px', textAlign: 'left' }}>
                    <h3 style={{ margin: '0 0 8px', fontSize: '1.2rem', fontWeight: 800, color: 'var(--brand-primary)' }}>
                      {comparisonResults.requiresMpxn ? 'Meter Point Reference Needed for Live Tariffs' : 'No Live Tariffs Returned'}
                    </h3>
                    <p style={{ margin: '0 0 18px', color: '#475569', fontSize: '0.92rem' }}>
                      {comparisonResults.notice || 'Jellyfish Medusa API requires a valid UK Electricity MPAN (13 digits) or Gas MPRN (6–12 digits) to return live quotes.'}
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                      {(fuelType === 'electricity' || fuelType === 'both') && (
                        <div>
                          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                            Electricity MPAN (13 digits)
                          </label>
                          <input
                            type="text"
                            className="form-control"
                            value={mpan}
                            onChange={(e) => setMpan(e.target.value)}
                            placeholder="e.g. 1013080144169"
                            maxLength={21}
                          />
                        </div>
                      )}
                      {(fuelType === 'gas' || fuelType === 'both') && (
                        <div>
                          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                            Gas MPRN (6–12 digits)
                          </label>
                          <input
                            type="text"
                            className="form-control"
                            value={mprn}
                            onChange={(e) => setMprn(e.target.value)}
                            placeholder="e.g. 2972617602"
                            maxLength={12}
                          />
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRunComparison()}
                      className="btn-primary"
                      style={{ padding: '12px 24px', fontSize: '0.95rem' }}
                    >
                      Fetch Live Jellyfish Tariffs <Sparkles size={16} />
                    </button>
                    {(fuelType === 'gas' || fuelType === 'both') && comparisonResults.results.fuelStatus?.gas?.searched && comparisonResults.results.fuelStatus?.gas?.deals === 0 && (
                      <div style={{ marginTop: '18px' }}>{renderGasLeadCard()}</div>
                    )}
                  </div>
                ) : comparisonResults.results.deals
                  .filter((deal: any) => {
                    if (selectedTerm !== 'all' && Number(deal.contractLength) !== Number(selectedTerm)) return false;
                    if (filterGreenOnly && !deal.isGreen) return false;
                    if (filterNoExitFees && deal.exitFee > 0) return false;
                    if (filterFixedOnly && !deal.fixed && !String(deal.planName || '').toLowerCase().includes('fixed')) return false;
                    return true;
                  })
                  .sort((a: any, b: any) => {
                    const fuelRank = (f?: string) => (f === 'gas' ? 0 : f === 'electricity' ? 1 : 2);
                    if (sortOption === 'cost') return a.costMonthly - b.costMonthly;
                    if (sortOption === 'savings') return b.savingAnnual - a.savingAnnual;
                    const termDiff = sortOption === 'term_asc'
                      ? (Number(a.contractLength) || 0) - (Number(b.contractLength) || 0)
                      : (Number(b.contractLength) || 0) - (Number(a.contractLength) || 0);
                    if (termDiff !== 0) return termDiff;
                    const fuelDiff = fuelRank(a.fuel) - fuelRank(b.fuel);
                    if (fuelDiff !== 0) return fuelDiff;
                    return a.costMonthly - b.costMonthly;
                  })
                  .map((deal: any, index: number, sortedDeals: any[]) => {
                    const isExpanded = expandedTariffId === deal.id;
                    const isDurationGrouped = sortOption === 'term_desc' || sortOption === 'term_asc';
                    const prevDeal = index > 0 ? sortedDeals[index - 1] : null;
                    const isNewTermGroup = isDurationGrouped && (!prevDeal || Number(prevDeal.contractLength) !== Number(deal.contractLength));

                    return (
                      <React.Fragment key={`${deal.id}-${index}`}>
                        {isNewTermGroup && deal.contractLength && (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: 'linear-gradient(90deg, #001f44 0%, #0f3a70 100%)',
                            color: '#ffffff',
                            padding: '10px 18px',
                            borderRadius: '12px',
                            marginTop: index === 0 ? '0' : '12px',
                            marginBottom: '6px',
                            fontWeight: 800,
                            fontSize: '0.95rem'
                          }}>
                            <span>{deal.contractLength} Months Fixed Packages</span>
                            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#cbd5e1' }}>
                              {sortedDeals.filter((d) => Number(d.contractLength) === Number(deal.contractLength)).length} tariffs
                            </span>
                          </div>
                        )}
                      <div className="deal-card">
                        {index === 0 ? (
                          <span className="deal-badge cheapest">★ Top Pick • Maximum Savings</span>
                        ) : customerType === 'business' ? (
                          <span className="deal-badge" style={{ background: '#1e3a8a', color: '#ffffff' }}>🏢 B2B Commercial Fixed</span>
                        ) : null}

                        {/* Supplier & Plan Col */}
                        <div>
                          <span className="deal-supplier">{deal.supplierName}</span>
                          <span className="deal-plan-name">{deal.planName}</span>
                          
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                            {deal.isGreen && (
                              <span className="deal-green-tag">
                                <Leaf size={12} /> 100% Green
                              </span>
                            )}
                            {deal.fuel && (
                              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: deal.fuel === 'electricity' ? '#0369a1' : '#b45309', background: deal.fuel === 'electricity' ? '#e0f2fe' : '#ffedd5', padding: '3px 8px', borderRadius: '999px', textTransform: 'capitalize' }}>
                                {deal.fuel}
                              </span>
                            )}
                            {deal.contractLength && (
                              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', background: '#f1f5f9', padding: '3px 8px', borderRadius: '999px' }}>
                                {deal.contractLength}M {deal.fixed === false ? 'Variable' : 'Fixed'}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Details / Exit fee */}
                        <div>
                          <span className="deal-info-label">Exit Fees</span>
                          <span className="deal-info-value">
                            {deal.exitFee === 0 ? '£0 No exit fee' : `£${deal.exitFee} per fuel`}
                          </span>
                          <button 
                            type="button" 
                            onClick={() => setExpandedTariffId(isExpanded ? null : deal.id)}
                            style={{ fontSize: '0.8rem', color: '#00b050', fontWeight: 700, marginTop: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            {isExpanded ? 'Hide rates ▲' : 'View tariff rates ▼'}
                          </button>
                        </div>

                        {/* Monthly & Annual Price */}
                        <div>
                          <span className="deal-price-monthly">£{deal.costMonthly}</span>
                          <span className="deal-price-annual">£{deal.costAnnual} / yr</span>
                        </div>

                        {/* Savings & Switch CTA */}
                        <div className="deal-savings-col">
                          {deal.savingAnnual > 0 ? (
                            <span className="deal-saving-tag">
                              Save £{deal.savingAnnual} / yr
                            </span>
                          ) : (
                            <span className="deal-saving-tag" style={{ background: '#f1f5f9', color: '#64748b' }}>
                              Price Protected
                            </span>
                          )}




                          
                          <button 
                            onClick={() => openSwitchModal(deal)}
                            className="btn-primary"
                            style={{ padding: '12px 22px', fontSize: '0.95rem' }}
                          >
                            Switch Deal <ArrowRight size={16} />
                          </button>
                        </div>

                        {/* Expandable Tariff Rates Breakdown */}
                        {isExpanded && (
                          <div style={{ gridColumn: '1 / -1', borderTop: '1px solid #f1f5f9', paddingTop: '16px', marginTop: '12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', background: '#f8fafc', padding: '18px', borderRadius: '14px' }}>
                            {deal.elecUnitRate !== undefined && (
                              <>
                                <div>
                                  <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>Electricity Rate Breakdown</span>
                                  <span style={{ display: 'block', fontWeight: 800, color: 'var(--brand-primary)', fontSize: '1rem' }}>
                                    {(deal.elecUnitRate * 100).toFixed(3)}p / kWh
                                  </span>
                                  {deal.elecBaseUnitRate !== undefined && (
                                    <span style={{ fontSize: '0.75rem', color: '#059669', display: 'block', marginTop: '2px' }}>
                                      Base: {(deal.elecBaseUnitRate * 100).toFixed(3)}p + Uplift: +{(deal.elecUpliftPence || 0).toFixed(1)}p
                                    </span>
                                  )}
                                </div>
                                <div>
                                  <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>Elec Standing Charge</span>
                                  <span style={{ display: 'block', fontWeight: 800, color: 'var(--brand-primary)', fontSize: '1rem' }}>
                                    {deal.elecStandingCharge !== undefined ? `${(deal.elecStandingCharge * 100).toFixed(2)}p / day` : '0.00p / day'}
                                  </span>
                                  <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', marginTop: '2px' }}>
                                    £{((deal.elecStandingCharge || 0) * 365).toFixed(2)} / year
                                  </span>
                                </div>
                              </>
                            )}
                            {deal.gasUnitRate !== undefined && (
                              <>
                                <div>
                                  <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>Gas Rate Breakdown</span>
                                  <span style={{ display: 'block', fontWeight: 800, color: 'var(--brand-primary)', fontSize: '1rem' }}>
                                    {(deal.gasUnitRate * 100).toFixed(3)}p / kWh
                                  </span>
                                  {deal.gasBaseUnitRate !== undefined && (
                                    <span style={{ fontSize: '0.75rem', color: '#059669', display: 'block', marginTop: '2px' }}>
                                      Base: {(deal.gasBaseUnitRate * 100).toFixed(3)}p + Uplift: +{(deal.gasUpliftPence || 0).toFixed(1)}p
                                    </span>
                                  )}
                                </div>
                                <div>
                                  <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, display: 'block' }}>Gas Standing Charge</span>
                                  <span style={{ display: 'block', fontWeight: 800, color: 'var(--brand-primary)', fontSize: '1rem' }}>
                                    {deal.gasStandingCharge !== undefined ? `${(deal.gasStandingCharge * 100).toFixed(2)}p / day` : '0.00p / day'}
                                  </span>
                                  <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block', marginTop: '2px' }}>
                                    £{((deal.gasStandingCharge || 0) * 365).toFixed(2)} / year
                                  </span>
                                </div>
                              </>
                            )}
                          </div>
                        )}

                      </div>
                      </React.Fragment>
                    );
                  })}
              </section>

            </div>

          </div>
        )}

        {/* Gas-quote email popup: shown when live gas packages cannot be
            fetched for this meter (domestic-address case). */}
        {gasLeadPopupOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gas quote request"
            onClick={() => setGasLeadPopupOpen(false)}
            style={{
              position: 'fixed', inset: 0, zIndex: 1200,
              background: 'rgba(0, 15, 35, 0.55)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              padding: '16px'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: '#ffffff', borderRadius: '16px', width: '100%', maxWidth: '520px',
                maxHeight: '90vh', overflowY: 'auto', padding: '14px 14px 4px',
                boxShadow: '0 24px 60px rgba(0,0,0,0.35)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setGasLeadPopupOpen(false)}
                  style={{
                    background: 'transparent', border: 'none', cursor: 'pointer',
                    color: '#64748b', padding: '4px', display: 'inline-flex'
                  }}
                >
                  <X size={20} />
                </button>
              </div>
              {renderGasLeadCard()}
              {gasLeadDone && (
                <button
                  type="button"
                  onClick={() => setGasLeadPopupOpen(false)}
                  className="btn-primary"
                  style={{ padding: '11px 22px', fontSize: '0.92rem', marginBottom: '14px' }}
                >
                  Continue to deals
                </button>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* SWITCH CONFIRMATION MODAL (JELLYFISH CONTRACT INTEGRATION) */}
        {/* ========================================================================= */}
        {switchModalDeal && (
          <div className="modal-overlay" onClick={() => setSwitchModalDeal(null)}>
            <div className="modal-content" ref={modalContentRef} style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header-sticky">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                  <div>
                    <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--brand-primary)', marginBottom: '4px' }}>
                      {!switchSuccess && modalStep === 2
                        ? 'Your details'
                        : !switchSuccess && modalStep === 3
                          ? 'Sign & confirm'
                          : `Confirm Switch to ${switchModalDeal.supplierName}`}
                    </h3>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      {!switchSuccess && modalStep === 2
                        ? `${switchModalDeal.supplierName} · ${switchModalDeal.planName} · £${switchModalDeal.costMonthly}/mo`
                        : !switchSuccess && modalStep === 3
                          ? 'Review what you are agreeing to, then sign'
                          : 'Regulated Energy Supply Contract & Letter of Authority (LOA)'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSwitchModalDeal(null)}
                    className="modal-close-btn"
                    aria-label="Close"
                  >
                    <X size={24} />
                  </button>
                </div>
                {!switchSuccess && (
                  <ol className="modal-step-indicator" aria-label="Switch progress">
                    {([
                      { n: 1 as const, label: 'Review deal' },
                      { n: 2 as const, label: 'Your details' },
                      { n: 3 as const, label: 'Sign & confirm' },
                    ]).map((s) => (
                      <li key={s.n} className={`modal-step ${modalStep === s.n ? 'active' : ''} ${modalStep > s.n ? 'completed' : ''}`}>
                        <button
                          type="button"
                          className="modal-step-btn"
                          disabled={modalStep <= s.n}
                          onClick={() => setModalStep(s.n)}
                          aria-current={modalStep === s.n ? 'step' : undefined}
                        >
                          <span className="modal-step-dot">{modalStep > s.n ? <Check size={14} strokeWidth={3} /> : s.n}</span>
                          <span className="modal-step-label">{s.label}</span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {!switchSuccess ? (
                <form onSubmit={handleConfirmSwitch}>
                  {modalStep === 1 && (
                  <>
                  {/* Selected Plan Summary Banner */}
                  <div style={{ background: '#f0fdf4', border: '1.5px solid #bbf7d0', borderRadius: '14px', padding: '16px', marginBottom: '18px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontWeight: 800, color: '#166534', fontSize: '1.05rem' }}>{switchModalDeal.planName}</span>
                      <span style={{ fontWeight: 900, color: '#166534', fontSize: '1.15rem' }}>£{switchModalDeal.costMonthly}/mo</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#15803d', flexWrap: 'wrap', gap: '8px' }}>
                      <span>Estimated Annual Savings: <strong>Save £{switchModalDeal.savingAnnual}/year</strong></span>
                      {switchModalDeal.costAnnual ? (<span>Annual Cost: <strong>£{switchModalDeal.costAnnual}/year</strong></span>) : null}
                      <span>Contract Term: <strong>{switchModalDeal.contractLength ? `${switchModalDeal.contractLength} Months` : 'Variable'} {switchModalDeal.fixed === false ? '' : 'Fixed'}</strong></span>
                    </div>
                    {(() => {
                      const familyName = String(switchModalDeal.planName || '').replace(/\b\d+\s*Months?\b/i, '').replace(/\(.*?\)/g, '').trim().toLowerCase();
                      const siblingTerms = (comparisonResults?.results?.deals || [])
                        .filter((d: any) => {
                          const dFam = String(d.planName || '').replace(/\b\d+\s*Months?\b/i, '').replace(/\(.*?\)/g, '').trim().toLowerCase();
                          return d.fuel === switchModalDeal.fuel && d.contractLength && dFam === familyName;
                        })
                        .sort((a: any, b: any) => Number(a.contractLength) - Number(b.contractLength));

                      if (siblingTerms.length <= 1) return null;
                      return (
                        <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #bbf7d0' }}>
                          <span style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#166534', marginBottom: '6px' }}>
                            Switch Contract Duration (change between 3M – 36M):
                          </span>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {siblingTerms.map((alt: any) => {
                              const isCurrent = alt.id === switchModalDeal.id;
                              return (
                                <button
                                  key={String(alt.id)}
                                  type="button"
                                  onClick={() => setSwitchModalDeal(alt)}
                                  style={{
                                    padding: '5px 11px',
                                    borderRadius: '999px',
                                    border: isCurrent ? '1.5px solid #166534' : '1px solid #86efac',
                                    background: isCurrent ? '#166534' : '#ffffff',
                                    color: isCurrent ? '#ffffff' : '#166534',
                                    fontWeight: 700,
                                    fontSize: '0.78rem',
                                    cursor: 'pointer'
                                  }}
                                >
                                  {alt.contractLength}M (£{alt.costMonthly}/mo)
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                  </>
                  )}
                  {modalStep === 2 && (
                  <>
                  <h4 className="modal-section-title">Supply address</h4>
                  {/* Supply Address */}
                  <div className="form-group" style={{ marginBottom: '14px' }}>
                    <label className="form-label" style={{ fontSize: '0.85rem' }}>Supply Address</label>
                    <input 
                      type="text" 
                      className="form-control" 
                      value={`${selectedAddress}, ${postcode}`} 
                      readOnly 
                      style={{ background: '#f8fafc', fontSize: '0.9rem' }}
                    />
                  </div>

                  <h4 className="modal-section-title">About you</h4>
                  {/* Business or Residential Details */}
                  {customerType === 'business' ? (
                    <>
                      <div className="modal-form-grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px', marginBottom: '14px' }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.85rem' }}>Trading / Business Name *</label>
                          <input 
                            type="text" 
                            className="form-control" 
                            value={businessName} 
                            onChange={(e) => setBusinessName(e.target.value)} 
                            placeholder="e.g. Acme Trading Ltd"
                            required 
                          />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.85rem' }}>Company Number (CRN)</label>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                              type="text"
                              className="form-control"
                              value={companyNumber}
                              onChange={(e) => { setCompanyNumber(e.target.value); setCreditCheckResult(null); setCreditCheckConfirmed(false); setCreditCheckError(null); setCreditPricesApplied(false); setAppliedCreditsafeId(''); }}
                              placeholder="e.g. 12345678 (optional)"
                              style={{ flex: 1 }}
                            />
                            <button
                              type="button"
                              onClick={handleCreditCheck}
                              disabled={creditCheckLoading || !companyNumber.trim()}
                              style={{
                                whiteSpace: 'nowrap',
                                padding: '0 14px',
                                borderRadius: '8px',
                                border: '1px solid #1e40af',
                                background: creditCheckLoading || !companyNumber.trim() ? '#e2e8f0' : '#1e40af',
                                color: creditCheckLoading || !companyNumber.trim() ? '#64748b' : '#fff',
                                fontWeight: 700,
                                fontSize: '0.82rem',
                                cursor: creditCheckLoading || !companyNumber.trim() ? 'not-allowed' : 'pointer'
                              }}
                            >
                              {creditCheckLoading ? 'Checking…' : 'Check company'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Credit check result — Companies House lookup + "Is this your company?" */}
                      {(creditCheckError || creditCheckResult) && (
                        <div style={{
                          marginBottom: '14px',
                          padding: '12px 14px',
                          borderRadius: '10px',
                          border: creditCheckConfirmed ? '1px solid #86efac' : creditCheckError ? '1px solid #fca5a5' : '1px solid #bfdbfe',
                          background: creditCheckConfirmed ? '#f0fdf4' : creditCheckError ? '#fef2f2' : '#eff6ff'
                        }}>
                          {creditCheckError && (
                            <p style={{ margin: 0, fontSize: '0.85rem', color: '#b91c1c' }}>{creditCheckError}</p>
                          )}
                          {creditCheckResult && !creditCheckConfirmed && creditCheckResult.companyStatus === 'active' && (
                            <>
                              <p style={{ margin: '0 0 4px', fontSize: '0.9rem', fontWeight: 800, color: '#0f172a' }}>{creditCheckResult.companyName}</p>
                              <p style={{ margin: '0 0 4px', fontSize: '0.82rem', color: '#475569' }}>
                                {creditCheckResult.registeredOfficeAddress || 'No registered address on file'}
                              </p>
                              <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: '#475569' }}>
                                Company No. {creditCheckResult.companyNumber}
                                {' · '}Incorporated {creditCheckResult.dateOfCreation || '—'}
                              </p>
                              {businessName.trim() && businessName.trim().toLowerCase() !== creditCheckResult.companyName.toLowerCase() && (
                                <p style={{ margin: '0 0 10px', fontSize: '0.78rem', color: '#64748b' }}>
                                  Note: your trading name differs from the registered name — fine if you trade under a different name.
                                </p>
                              )}
                              <p style={{ margin: '0 0 8px', fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>Is this your company?</p>
                              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  onClick={() => setCreditCheckConfirmed(true)}
                                  style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#15803d', color: '#fff', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer' }}
                                >
                                  Yes, this is my company
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setCreditCheckResult(null); setCreditCheckCheckedAt(null); }}
                                  style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer' }}
                                >
                                  No, wrong company
                                </button>
                              </div>
                            </>
                          )}
                          {creditCheckResult && !creditCheckConfirmed && creditCheckResult.companyStatus !== 'active' && (
                            <p style={{ margin: 0, fontSize: '0.85rem', color: '#b45309' }}>
                              {creditCheckResult.companyName} is {creditCheckResult.companyStatus} at Companies House, so it cannot pass the credit check. Check the company number and try again.
                            </p>
                          )}
                          {creditCheckResult && creditCheckConfirmed && (
                            <>
                              <p style={{ margin: '0 0 4px', fontSize: '0.9rem', fontWeight: 800, color: '#15803d' }}>✓ Company confirmed — {creditCheckResult.companyName}</p>
                              <p style={{ margin: '0 0 10px', fontSize: '0.8rem', color: '#475569' }}>
                                Credit check passed at Companies House. A confirmed active LTD skips the one-month pre-live upfront payment and gets the credit-checked price.
                              </p>
                              <div className="form-group" style={{ marginBottom: 0 }}>
                                <label className="form-label" style={{ fontSize: '0.8rem' }}>Creditsafe ID (optional)</label>
                                <input
                                  type="text"
                                  className="form-control"
                                  value={creditsafeId}
                                  onChange={(e) => setCreditsafeId(e.target.value)}
                                  placeholder="e.g. GB12345678 — only if you have a Creditsafe account"
                                  style={{ fontSize: '0.85rem' }}
                                />
                                <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '3px', display: 'block' }}>
                                  If you have a Creditsafe ID for this company, Medusa uses it for the credit-checked price. Leave blank otherwise — the supplier still runs its own check on submission.
                                </span>
                              </div>
                            </>
                          )}
                        </div>
                      )}

                      <div className="modal-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.85rem' }}>Authorized Signatory Name *</label>
                          <input 
                            type="text" 
                            className="form-control" 
                            value={signatoryName} 
                            onChange={(e) => {
                              setSignatoryName(e.target.value);
                              if (signatureMode === 'type') setTypedSignature(e.target.value);
                            }} 
                            placeholder="Full Legal Name"
                            required 
                          />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label" style={{ fontSize: '0.85rem' }}>Signatory Role / Position *</label>
                          <input 
                            type="text" 
                            className="form-control" 
                            value={signatoryRole} 
                            onChange={(e) => setSignatoryRole(e.target.value)} 
                            placeholder="e.g. Director, Partner, Owner"
                            required 
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="modal-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: '0.85rem' }}>First Name *</label>
                        <input 
                          type="text" 
                          className="form-control" 
                          value={resFirstName}
                          placeholder="First Name (e.g. John)"
                          required 
                          onChange={(e) => {
                            setResFirstName(e.target.value);
                            const full = `${e.target.value} ${resLastName}`.trim();
                            setSignatoryName(full);
                            if (signatureMode === 'type') setTypedSignature(full);
                          }}
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: '0.85rem' }}>Last Name *</label>
                        <input 
                          type="text" 
                          className="form-control" 
                          value={resLastName}
                          placeholder="Last Name (e.g. Smith)"
                          required 
                          onChange={(e) => {
                            setResLastName(e.target.value);
                            const full = `${resFirstName} ${e.target.value}`.trim();
                            setSignatoryName(full);
                            if (signatureMode === 'type') setTypedSignature(full);
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <h4 className="modal-section-title">Contact details</h4>
                  {/* Mandatory Customer Email & Phone */}
                  <div className="modal-form-grid" style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '12px', marginBottom: '16px' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.85rem' }}>
                        Customer Email (for LOA & Contract) *
                      </label>
                      <div style={{ position: 'relative' }}>
                        <Mail size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: '#94a3b8' }} />
                        <input 
                          type="email" 
                          className="form-control" 
                          style={{ paddingLeft: '36px' }}
                          value={switchEmail} 
                          onChange={(e) => setSwitchEmail(e.target.value)} 
                          placeholder="e.g. director@company.co.uk"
                          required 
                        />
                      </div>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '3px', display: 'block' }}>
                        Signed contract package & LOA will be sent to this email.
                      </span>
                    </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: '0.85rem' }}>Contact Phone *</label>
                        <div style={{ position: 'relative' }}>
                          <Phone size={16} style={{ position: 'absolute', left: '12px', top: '14px', color: '#94a3b8' }} />
                          <input 
                            type="tel" 
                            className="form-control" 
                            style={{ paddingLeft: '36px' }}
                            value={switchPhone} 
                            onChange={(e) => setSwitchPhone(e.target.value)} 
                            placeholder="e.g. 020 7946 0000 or 07123 456789" 
                            required 
                          />
                        </div>
                      </div>
                    </div>

                  <h4 className="modal-section-title">Contract details</h4>
                  {/* Title, Business Type & Supply Start Date */}
                  <div className="modal-form-grid" style={{ display: 'grid', gridTemplateColumns: customerType === 'business' ? '0.8fr 1.2fr 1fr' : '0.8fr 1.2fr', gap: '12px', marginBottom: '16px' }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.85rem' }}>Title *</label>
                      <select
                        className="form-control"
                        value={contactTitle}
                        onChange={(e) => setContactTitle(e.target.value)}
                      >
                        <option value="Mr">Mr</option>
                        <option value="Mrs">Mrs</option>
                        <option value="Ms">Ms</option>
                        <option value="Miss">Miss</option>
                        <option value="Dr">Dr</option>
                      </select>
                    </div>

                    {customerType === 'business' && (
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: '0.85rem' }}>Company Type *</label>
                        <select
                          className="form-control"
                          value={businessType}
                          onChange={(e) => setBusinessType(e.target.value as any)}
                        >
                          <option value="limited">Limited Company (Ltd)</option>
                          <option value="sole_trader">Sole Trader</option>
                          <option value="partnership">Partnership</option>
                          <option value="charity">Charity / Non-Profit</option>
                        </select>
                      </div>
                    )}

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ fontSize: '0.85rem' }}>Contract Start Date *</label>
                      <input
                        type="date"
                        className="form-control"
                        value={contractStartDate}
                        onChange={(e) => setContractStartDate(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <h4 className="modal-section-title">Payment</h4>
                  {/* Direct Debit Bank Details (Jellyfish Dynamic Contracts API) */}
                  <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '14px', marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                      <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <CreditCard size={15} style={{ color: '#00b050' }} /> Direct Debit Bank Details (Optional — Verified by Jellyfish)
                      </span>
                      <span style={{ fontSize: '0.72rem', color: '#64748b' }}>UK Modulus Checked</span>
                    </div>
                    <div className="modal-form-grid" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.9fr 1fr', gap: '10px' }}>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Account Holder Name"
                        value={bankAccountName}
                        onChange={(e) => setBankAccountName(e.target.value)}
                      />
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Sort Code (6 digits)"
                        maxLength={8}
                        value={bankSortCode}
                        onChange={(e) => setBankSortCode(e.target.value)}
                      />
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Account No (8 digits)"
                        maxLength={8}
                        value={bankAccountNumber}
                        onChange={(e) => setBankAccountNumber(e.target.value)}
                      />
                    </div>
                  </div>
                  </>
                  )}
                  {modalStep === 3 && (
                  <>
                  <h4 className="modal-section-title">What you are agreeing to</h4>
                  <div className="modal-summary">
                    <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.55, color: '#334155' }}>
                      You are switching your {switchModalDeal.fuel === 'electricity' ? 'electricity' : switchModalDeal.fuel === 'gas' ? 'gas' : 'energy'} supply to <strong>{switchModalDeal.supplierName}</strong> on <strong>{switchModalDeal.planName}</strong> at <strong>£{switchModalDeal.costMonthly}/month</strong>
                      {switchModalDeal.contractLength ? (<> for <strong>{switchModalDeal.contractLength} months</strong></>) : null}
                      {switchModalDeal.savingAnnual ? (<>, saving an estimated <strong>£{switchModalDeal.savingAnnual}/year</strong></>) : null}.
                      NexGen Power Solutions will act on your behalf under a Letter of Authority, and your Direct Debit is covered by the Direct Debit Guarantee. Your supply will not be interrupted by the switch.
                    </p>
                  </div>
                  <h4 className="modal-section-title">Supporting document (optional)</h4>
                  {/* Optional Signed Contract PDF Upload (auto-generated if skipped) */}
                  <div style={{ background: '#f8fafc', border: '1px dashed #94a3b8', borderRadius: '12px', padding: '12px 14px', marginBottom: '16px' }}>
                    <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                      Upload Signed Contract / Bill PDF (Optional)
                    </label>
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) {
                          setUploadedContractPdfBase64('');
                          setUploadedContractPdfName('');
                          return;
                        }
                        setUploadedContractPdfName(file.name);
                        const reader = new FileReader();
                        reader.onload = () => {
                          const result = typeof reader.result === 'string' ? reader.result : '';
                          const b64 = result.includes(',') ? result.split(',')[1] : result;
                          setUploadedContractPdfBase64(b64);
                        };
                        reader.readAsDataURL(file);
                      }}
                      style={{ fontSize: '0.82rem' }}
                    />
                    <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b', marginTop: '4px' }}>
                      {uploadedContractPdfName
                        ? `Ready to upload: ${uploadedContractPdfName}`
                        : 'If left empty, a signed contract PDF & LOA is generated and uploaded to Jellyfish automatically.'}
                    </span>
                  </div>

                  <h4 className="modal-section-title">Terms &amp; agreements</h4>
                  {/* LETTER OF AUTHORITY (LOA) & POLICY ACCORDION */}
                  <div className="policy-accordion">
                    {/* Item 1: Letter of Authority (LOA) */}
                    <div 
                      className="policy-accordion-header"
                      onClick={() => setPolicyAccordionOpen(policyAccordionOpen === 'loa' ? null : 'loa')}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FileText size={16} style={{ color: '#00b050' }} />
                        Letter of Authority (LOA) Terms
                      </span>
                      {policyAccordionOpen === 'loa' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                    {policyAccordionOpen === 'loa' && (
                      <div className="policy-accordion-body">
                        <p style={{ margin: '0 0 8px' }}>
                          <strong>LETTER OF AUTHORITY (LOA) DECLARATION:</strong><br />
                          I/We hereby grant full authorization to <strong>NexGen Power Solutions Ltd</strong> to act as our exclusive Third Party Intermediary (TPI) to:
                        </p>
                        <ul style={{ margin: '0 0 8px', paddingLeft: '18px' }}>
                          <li>Request consumption history, half-hourly data, and technical meter details (MPAN / MPRN) from our current suppliers and distribution networks.</li>
                          <li>Issue contractual termination and renewal notices to our incumbent utility suppliers.</li>
                          <li>Negotiate, finalize, and execute energy supply contracts with <strong>{switchModalDeal.supplierName}</strong> on our behalf.</li>
                        </ul>
                        <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                          This authority remains valid for 12 months from the date of electronic signature unless revoked in writing.
                        </p>
                      </div>
                    )}

                    {/* Item 2: Ofgem TPI Broker Fee Transparency */}
                    <div 
                      className="policy-accordion-header"
                      onClick={() => setPolicyAccordionOpen(policyAccordionOpen === 'tpi' ? null : 'tpi')}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <ShieldCheck size={16} style={{ color: '#2563eb' }} />
                        Ofgem TPI Broker Fee Disclosure
                      </span>
                      {policyAccordionOpen === 'tpi' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                    {policyAccordionOpen === 'tpi' && (
                      <div className="policy-accordion-body">
                        <p style={{ margin: '0 0 6px' }}>
                          In compliance with Ofgem supply licence regulations, our broker intermediary fee is built directly into the energy supplier unit rate according to our transparent volume schedule:
                        </p>
                        <div style={{ background: '#f8fafc', padding: '8px 12px', borderRadius: '8px', margin: '6px 0', fontSize: '0.76rem' }}>
                          • Electricity Volume Uplift: <strong>{comparisonResults?.results?.volumeTier?.electricity?.ratePence || comparisonResults?.results?.volumeTier?.elec?.ratePence || 2}p / kWh</strong><br />
                          {fuelType !== 'electricity' && (
                            <>• Gas Volume Uplift: <strong>{comparisonResults?.results?.volumeTier?.gas?.ratePence || 1}p / kWh</strong><br /></>
                          )}
                          • Estimated Annual Broker Commission: <strong>£{((comparisonResults?.results?.volumeTier?.totalBrokerFeeAnnual ?? comparisonResults?.results?.volumeTier?.totalAnnualBrokerFee) || 0).toLocaleString()} / year</strong>
                        </div>
                        <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748b' }}>
                          This commission is paid directly to NexGen Power Solutions by the chosen energy supplier over the duration of your contract. No separate broker invoice will be issued.
                        </p>
                      </div>
                    )}

                    {/* Item 3: Direct Debit & Cooling Off */}
                    <div 
                      className="policy-accordion-header"
                      onClick={() => setPolicyAccordionOpen(policyAccordionOpen === 'dd' ? null : 'dd')}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <CreditCard size={16} style={{ color: '#d97706' }} />
                        Direct Debit Guarantee & Cooling-Off Rights
                      </span>
                      {policyAccordionOpen === 'dd' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                    {policyAccordionOpen === 'dd' && (
                      <div className="policy-accordion-body">
                        <p style={{ margin: '0 0 6px' }}>
                          <strong>Direct Debit Guarantee:</strong> This Guarantee is offered by all banks and building societies that accept instructions to pay Direct Debits. Payments will only commence once your supply switch is fully registered by {switchModalDeal.supplierName}.
                        </p>
                        <p style={{ margin: 0, fontSize: '0.74rem', color: '#64748b' }}>
                          {customerType === 'business'
                            ? 'Commercial Contract Terms: Commercial contracts become legally binding upon electronic signature execution. Statutory 14-day domestic cooling-off does not apply to non-domestic energy contracts.'
                            : 'Domestic Cooling-Off: As a residential consumer, you have a statutory 14-day cooling-off period from contract confirmation.'}
                        </p>
                      </div>
                    )}
                  </div>

                  <h4 className="modal-section-title">Your confirmation</h4>
                  {/* Mandatory Regulatory Checkboxes */}
                  <div style={{ marginBottom: '18px' }}>
                    <label className="policy-checkbox-label">
                      <input 
                        type="checkbox" 
                        checked={loaAgreed} 
                        onChange={(e) => setLoaAgreed(e.target.checked)} 
                        required 
                      />
                      <span>
                        I authorize NexGen Power Solutions to act on my behalf under the <strong>Letter of Authority (LOA)</strong> to complete this switch.
                      </span>
                    </label>

                    <label className="policy-checkbox-label">
                      <input 
                        type="checkbox" 
                        checked={termsAgreed} 
                        onChange={(e) => setTermsAgreed(e.target.checked)} 
                        required 
                      />
                      <span>
                        I accept the <strong>{switchModalDeal.supplierName} supply terms</strong> and confirm I have authority to enter into this contract.
                      </span>
                    </label>

                    <label className="policy-checkbox-label">
                      <input 
                        type="checkbox" 
                        checked={directDebitAgreed} 
                        onChange={(e) => setDirectDebitAgreed(e.target.checked)} 
                        required 
                      />
                      <span>
                        I acknowledge the <strong>Direct Debit Guarantee</strong> and transparent <strong>Ofgem TPI commission structure</strong>.
                      </span>
                    </label>
                  </div>

                  <h4 className="modal-section-title">Your signature</h4>
                  {/* INTERACTIVE DIGITAL SIGNATURE PAD */}
                  <div style={{ marginBottom: '18px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label className="form-label" style={{ marginBottom: 0, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <PenTool size={16} style={{ color: '#00b050' }} />
                        Customer Electronic Signature *
                      </label>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Sign or Type your legal name</span>
                    </div>

                    {/* Mode Tabs */}
                    <div className="signature-tab-group">
                      <button
                        type="button"
                        className={`signature-tab-btn ${signatureMode === 'draw' ? 'active' : ''}`}
                        onClick={() => {
                          setSignatureMode('draw');
                          setTimeout(() => {
                            const canvas = canvasRef.current;
                            if (canvas) {
                              canvas.width = canvas.offsetWidth;
                              canvas.height = canvas.offsetHeight;
                            }
                          }, 50);
                        }}
                      >
                        <PenTool size={14} /> Draw Signature
                      </button>
                      <button
                        type="button"
                        className={`signature-tab-btn ${signatureMode === 'type' ? 'active' : ''}`}
                        onClick={() => {
                          setSignatureMode('type');
                          const sig = customerType === 'business' ? signatoryName : `${resFirstName} ${resLastName}`.trim();
                          if (!typedSignature && sig) setTypedSignature(sig);
                        }}
                      >
                        <Type size={14} /> Type to Sign
                      </button>
                    </div>

                    {/* Signature Area */}
                    {signatureMode === 'draw' ? (
                      <div className="signature-pad-wrapper">
                        <canvas
                          ref={canvasRef}
                          className="signature-canvas"
                          onMouseDown={startDrawing}
                          onMouseMove={draw}
                          onMouseUp={stopDrawing}
                          onMouseLeave={stopDrawing}
                          onTouchStart={startDrawing}
                          onTouchMove={draw}
                          onTouchEnd={stopDrawing}
                        />
                        <div className="signature-guide-line" />
                        <span className="signature-guide-text">Sign on the line above</span>
                        <button
                          type="button"
                          className="signature-clear-btn"
                          onClick={clearCanvas}
                        >
                          Clear
                        </button>
                      </div>
                    ) : (
                      <div className="signature-pad-wrapper">
                        <div style={{ padding: '12px 14px 6px' }}>
                          <input
                            type="text"
                            className="form-control"
                            placeholder="Type full legal name to sign"
                            value={typedSignature}
                            onChange={(e) => setTypedSignature(e.target.value)}
                            style={{ fontSize: '0.95rem' }}
                          />
                        </div>
                        <div className="signature-typed-preview">
                          {typedSignature || (customerType === 'business' ? signatoryName : `${resFirstName} ${resLastName}`.trim()) || 'Your Signature'}
                        </div>
                        <div className="signature-guide-line" />
                        <span className="signature-guide-text">Legally generated digital script</span>
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', color: '#64748b' }}>
                      <Lock size={12} style={{ color: '#00b050' }} />
                      Legally binding digital signature under the UK Electronic Communications Act 2000 & eIDAS Regulation.
                    </div>

                    {/* Preview the exact LOA that will be sent with this switch */}
                    <div style={{ marginTop: '14px' }}>
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={handlePreviewLoa}
                        disabled={loaPreviewLoading}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 16px', textDecoration: 'none' }}
                      >
                        <FileText size={16} /> {loaPreviewLoading ? 'Generating LOA preview…' : 'Preview Letter of Authority (LOA)'}
                      </button>
                      <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '6px' }}>
                        See the exact Letter of Authority that will be sent with your switch, filled with your details and signature.
                      </div>
                      {loaPreviewError && (
                        <div style={{ fontSize: '0.8rem', color: '#b91c1c', marginTop: '6px' }}>{loaPreviewError}</div>
                      )}
                    </div>
                  </div>
                  </>
                  )}

                  {/* Step actions — Back + one primary action per step, with the
                      price repeated on the final step so the cost is visible
                      when the user signs. */}
                  <div className="modal-actions-sticky">
                    {modalStep === 1 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setSwitchModalDeal(null)}
                          className="btn-outline"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalStep(2)}
                          className="btn-primary"
                          style={{ padding: '12px 28px', fontSize: '0.95rem' }}
                        >
                          Continue to your details →
                        </button>
                      </>
                    ) : modalStep === 2 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setModalStep(1)}
                          className="btn-outline"
                        >
                          ← Back
                        </button>
                        <button
                          type="button"
                          onClick={() => { if (validateModalDetails()) setModalStep(3); }}
                          className="btn-primary"
                          style={{ padding: '12px 28px', fontSize: '0.95rem' }}
                        >
                          Continue to sign &amp; confirm →
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setModalStep(2)}
                          className="btn-outline"
                        >
                          ← Back
                        </button>
                        <span className="modal-footer-price">
                          £{switchModalDeal.costMonthly}/mo
                          {switchModalDeal.savingAnnual ? ` · Save £${switchModalDeal.savingAnnual}/yr` : ''}
                        </span>
                        <button
                          type="submit"
                          className="btn-primary"
                          disabled={switchSubmitting}
                          style={{ padding: '12px 28px', fontSize: '0.95rem' }}
                        >
                          {switchSubmitting ? (
                            <>Registering Contract...</>
                          ) : (
                            <>Sign &amp; Submit Energy Switch →</>
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </form>
              ) : (
                /* OFFICIAL SWITCH CONFIRMATION CERTIFICATE */
                <div className="switch-certificate-card">
                  <div style={{ width: '68px', height: '68px', borderRadius: '50%', background: '#dcfce7', color: '#00b050', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', boxShadow: '0 4px 14px rgba(0, 176, 80, 0.2)' }}>
                    <CheckCircle2 size={40} strokeWidth={2.5} />
                  </div>
                  
                  <span style={{ display: 'inline-block', background: '#dcfce7', color: '#166534', padding: '4px 12px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '8px' }}>
                    Official Energy Supply Certificate
                  </span>

                  <h4 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--brand-primary)', marginBottom: '6px' }}>
                    Switch Successfully Executed!
                  </h4>
                  <p style={{ color: '#64748b', fontSize: '0.9rem', maxWidth: '480px', margin: '0 auto 18px' }}>
                    {switchSuccess.jellyfishRegistered ? (
                      <>
                        Your contract <strong>{switchSuccess.reference || switchSuccess.contractId}</strong> with <strong>{switchModalDeal.supplierName}</strong> has been uploaded to Jellyfish Medusa (Stage: <strong>{switchSuccess.jellyfishStage || 'PENDING_APPROVAL'}</strong>{esignStatus === 'signed' || esignStatus === 'completed' ? ' · Signed via e-sign' : switchSuccess.esignUrl ? ' · E-signature pending' : ''}).
                      </>
                    ) : (
                      <>
                        Your switch request for <strong>{switchModalDeal.supplierName}</strong> has been saved locally (reference <strong>{switchSuccess.contractId}</strong>), while live Jellyfish Medusa sync is pending.
                      </>
                    )}
                  </p>

                  {/* E-SIGN: official Medusa contract pad (Dropbox Sign) — the
                      contract is not complete until the customer signs it. */}
                  {switchSuccess.esignUrl ? (
                    <div style={{ background: (esignStatus === 'signed' || esignStatus === 'completed') ? '#f0fdf4' : '#fffbeb', border: (esignStatus === 'signed' || esignStatus === 'completed') ? '1px solid #86efac' : '1px solid #fde68a', borderRadius: '12px', padding: '16px', marginBottom: '16px', textAlign: 'left' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                        <PenTool size={22} style={{ color: '#00b050', flexShrink: 0, marginTop: '2px' }} />
                        <div style={{ fontSize: '0.85rem', color: '#0f172a', flex: 1 }}>
                          <strong style={{ fontSize: '0.95rem' }}>
                            {(esignStatus === 'signed' || esignStatus === 'completed') ? 'Contract signed' : 'One last step — sign your contract'}
                          </strong>
                          <p style={{ margin: '6px 0 12px', color: '#475569', lineHeight: 1.5 }}>
                            {(esignStatus === 'signed' || esignStatus === 'completed')
                              ? 'Your official contract paperwork has been signed and sent to the supplier.'
                              : 'Your contract has been created, but it is not complete until you sign the official contract paperwork. Please sign it now using the button below — the signing link has also been sent to your email.'}
                          </p>
                          {(esignStatus !== 'signed' && esignStatus !== 'completed') && (
                            <a
                              href={switchSuccess.esignUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-primary"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 22px', textDecoration: 'none' }}
                            >
                              Sign your contract <ArrowRight size={16} />
                            </a>
                          )}
                          <div style={{ marginTop: '10px', fontSize: '0.8rem', color: '#64748b' }}>
                            Signature status: <strong>{(esignStatus === 'signed' || esignStatus === 'completed') ? 'Signed' : 'Awaiting signature'}</strong>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : switchSuccess.esignError ? (
                    <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '10px 14px', marginBottom: '12px', fontSize: '0.8rem', color: '#92400e', textAlign: 'left' }}>
                      <strong>Electronic signing:</strong> We could not start the online signing step automatically ({switchSuccess.esignError}). Your contract has still been created — we will send the signing link to <strong>{switchEmail}</strong> separately.
                    </div>
                  ) : null}

                  {switchSuccess.bankWarning && (
                    <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '10px 14px', marginBottom: '12px', fontSize: '0.8rem', color: '#92400e', textAlign: 'left' }}>
                      <strong>Bank Verification Notice:</strong> {switchSuccess.bankWarning}
                    </div>
                  )}

                  {!switchSuccess.jellyfishRegistered && switchSuccess.jellyfishError && (
                    <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '10px 14px', marginBottom: '16px', fontSize: '0.8rem', color: '#92400e', textAlign: 'left' }}>
                      <strong>Medusa API Sync Notice:</strong> {switchSuccess.jellyfishError}
                    </div>
                  )}

                  {/* Contract Details Pill */}
                  <div style={{ background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: '14px', padding: '16px', marginBottom: '20px', textAlign: 'left' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.85rem' }}>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Contract Reference:</span>
                        <strong style={{ color: 'var(--brand-primary)', fontSize: '0.95rem' }}>{switchSuccess.reference || switchSuccess.contractId}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Selected Supplier:</span>
                        <strong style={{ color: 'var(--brand-primary)' }}>{switchModalDeal.supplierName}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Tariff Plan:</span>
                        <strong style={{ color: 'var(--brand-primary)' }}>{switchModalDeal.planName}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Monthly Payment:</span>
                        <strong style={{ color: '#166534' }}>£{switchModalDeal.costMonthly} / month</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Authorized Signatory:</span>
                        <strong style={{ color: 'var(--brand-primary)' }}>{customerType === 'business' ? (signatoryName || 'Authorized Signatory') : (`${resFirstName} ${resLastName}`.trim() || 'Account Holder')}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Execution Timestamp:</span>
                        <strong style={{ color: '#64748b' }}>{new Date().toLocaleDateString('en-GB')}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Email Confirmation Dispatch Notice */}
                  <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '12px', padding: '14px', marginBottom: '22px', display: 'flex', alignItems: 'center', gap: '12px', textAlign: 'left' }}>
                    <Mail size={22} style={{ color: '#2563eb', flexShrink: 0 }} />
                    <div style={{ fontSize: '0.825rem', color: '#1e40af' }}>
                      <strong>Contract created — signature pending:</strong><br />
                      Your contract has been registered and your Letter of Authority (LOA) submitted. It is not fully signed until you complete the electronic signing step above — the signing link has also been sent to <strong>{switchEmail}</strong>.
                    </div>
                  </div>

                  {/* Download PDF & Dashboard Actions */}
                  <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    {switchSuccess.contractId && (
                      <a 
                        href={`${API_BASE}/energy/jellyfish/contract/${switchSuccess.contractId}/document`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-outline"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 20px', textDecoration: 'none' }}
                      >
                        <Download size={16} /> Download your copy (summary) (PDF)
                      </a>
                    )}
                    {switchSuccess.contractId && (
                      <button
                        type="button"
                        onClick={handleDownloadLoa}
                        className="btn-outline"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '12px 20px' }}
                      >
                        <FileText size={16} /> Download LOA (PDF)
                      </button>
                    )}
                    <button 
                      onClick={() => router.push('/dashboard')} 
                      className="btn-primary"
                      style={{ padding: '12px 26px' }}
                    >
                      Go to My Dashboard
                    </button>
                  </div>
                  {loaDownloadError && (
                    <div style={{ fontSize: '0.8rem', color: '#b91c1c', marginTop: '10px', textAlign: 'center' }}>{loaDownloadError}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
