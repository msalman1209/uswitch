import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, Comparison, SavedDeal, SmartMeter } from '../models';
import { jellyfishService } from '../services/jellyfishService';
import { lookupCompany, CompaniesHouseError } from '../services/companiesHouseService';
import { isCloudinaryConfigured, uploadCotDocument, cotDocumentDownloadUrl } from '../services/cloudinaryService';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'uswitchsecrettokenkey123!';

// Extended Request interface for authenticated user info
export interface AuthRequest extends Request {
  user?: {
    id: number;
    email: string;
    [key: string]: any;
  };
}

// ==================== AUTHENTICATION MIDDLEWARES ====================

export function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authorization token required' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: number; email: string };
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function optionalAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as { id: number; email: string };
      req.user = decoded;
    } catch {
      // Quietly continue as guest
    }
  }
  next();
}

// Seed dummy smart meter data for new users
async function seedSmartMeterDataForUser(userId: number) {
  const data = [];
  const now = new Date();
  for (let i = 29; i >= 0; i--) {
    const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dateString = date.toISOString().split('T')[0];
    const elecUsage = 6 + Math.random() * 5;
    const gasUsage = 15 + Math.random() * 20;
    const elecCost = elecUsage * 0.24 + 0.50;
    const gasCost = gasUsage * 0.06 + 0.30;

    data.push({
      userId,
      recordDate: dateString,
      electricityUsageKwh: parseFloat(elecUsage.toFixed(2)),
      gasUsageKwh: parseFloat(gasUsage.toFixed(2)),
      electricityCost: parseFloat(elecCost.toFixed(2)),
      gasCost: parseFloat(gasCost.toFixed(2))
    });
  }
  await SmartMeter.bulkCreate(data);
}

// ==================== 1. AUTHENTICATION ROUTES & FUNCTIONS ====================

export async function register(req: Request, res: Response) {
  const { email, password, firstName, lastName, postcode, phone } = req.body;
  try {
    if (!email || !password || !firstName || !lastName) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      email,
      passwordHash,
      firstName,
      lastName,
      postcode,
      phone
    });

    await seedSmartMeterDataForUser(user.id);

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, {
      expiresIn: '24h'
    });

    return res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        postcode: user.postcode,
        phone: user.phone
      }
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Registration failed' });
  }
}
router.post('/auth/register', register);

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;
  try {
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const user = await User.findOne({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, {
      expiresIn: '24h'
    });

    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        postcode: user.postcode,
        phone: user.phone
      }
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Login failed' });
  }
}
router.post('/auth/login', login);

export async function getProfile(req: AuthRequest, res: Response) {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.json({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      postcode: user.postcode,
      phone: user.phone
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to fetch profile' });
  }
}
router.get('/auth/profile', authMiddleware, getProfile);

export async function updateProfile(req: AuthRequest, res: Response) {
  const { firstName, lastName, postcode, phone } = req.body;
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (firstName) user.firstName = firstName;
    if (lastName) user.lastName = lastName;
    if (postcode) user.postcode = postcode;
    if (phone) user.phone = phone;

    await user.save();

    return res.json({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      postcode: user.postcode,
      phone: user.phone
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to update profile' });
  }
}
router.put('/auth/profile', authMiddleware, updateProfile);


// ==================== 2. COMPARISON ENGINES ROUTES & FUNCTIONS ====================

/**
 * Volume-based Energy Uplift & Broker Intermediary Fee Calculation
 * Electricity & Gas Tiers:
 * 01 to 10k kWh    = 3.0p per kWh (£0.030)
 * 10k to 40k kWh   = 2.0p per kWh (£0.020)
 * 40k to 70k kWh   = 1.5p per kWh (£0.015)
 * 70k to above     = 1.0p per kWh (£0.010)
 */
export function calculateVolumeUplift(kwh: number, fuel: 'electricity' | 'gas') {
  let ratePence = 1.0;
  let ratePerKwh = 0.010;
  let tierLabel = '70k+ kWh (1.0p/kWh)';

  if (kwh <= 10000) {
    ratePence = 3.0;
    ratePerKwh = 0.030;
    tierLabel = '01 to 10k kWh (3.0p/kWh)';
  } else if (kwh <= 40000) {
    ratePence = 2.0;
    ratePerKwh = 0.020;
    tierLabel = '10k to 40k kWh (2.0p/kWh)';
  } else if (kwh <= 70000) {
    ratePence = 1.5;
    ratePerKwh = 0.015;
    tierLabel = '40k to 70k kWh (1.5p/kWh)';
  } else {
    ratePence = 1.0;
    ratePerKwh = 0.010;
    tierLabel = '70k+ kWh (1.0p/kWh)';
  }

  const annualBrokerFee = parseFloat((kwh * ratePerKwh).toFixed(2));
  return {
    fuel,
    kwh,
    ratePence,
    ratePerKwh,
    tierLabel,
    annualBrokerFee
  };
}

const MOCK_BROADBAND_DEALS = [
  {
    providerName: 'Virgin Media',
    planName: 'Bigger Combo Gig1 Fibre',
    speedMbps: 1130,
    costMonthly: 39.00,
    setupCost: 0.00,
    contractLength: 18,
    features: ['Fibre broadband', 'Virgin TV 360 Box', 'Unlimited downloads', 'No activation fee'],
    type: 'fibre'
  },
  {
    providerName: 'Sky Broadband',
    planName: 'Superfast 80 + Sky Stream TV',
    speedMbps: 61,
    costMonthly: 26.00,
    setupCost: 19.95,
    contractLength: 18,
    features: ['Superfast fibre', 'Sky Stream Hub', 'Free standard delivery'],
    type: 'tv-bundle'
  },
  {
    providerName: 'BT Broadband',
    planName: 'Full Fibre 500',
    speedMbps: 500,
    costMonthly: 34.99,
    setupCost: 29.99,
    contractLength: 24,
    features: ['Guaranteed speed', 'Smart Hub 2 included', 'Complete Wi-Fi optional'],
    type: 'fibre'
  },
  {
    providerName: 'TalkTalk',
    planName: 'Fibre 65',
    speedMbps: 67,
    costMonthly: 28.00,
    setupCost: 0.00,
    contractLength: 24,
    features: ['Cheapest standard fibre', 'Fixed price lock', 'Award winning router'],
    type: 'fibre'
  },
  {
    providerName: 'Vodafone',
    planName: 'Pro II Full Fibre 900',
    speedMbps: 910,
    costMonthly: 44.00,
    setupCost: 9.99,
    contractLength: 24,
    features: ['Ultrafast speed', 'Super WiFi booster', '4G backup router included'],
    type: 'fibre'
  }
];

const MOCK_SIM_DEALS = [
  {
    providerName: 'EE Mobile',
    planName: 'Essentials 100GB 5G',
    dataGb: 100,
    costMonthly: 12.00,
    contractLength: 12,
    features: ['Fastest 5G speeds', 'EU Roaming include', 'Unlimited calls & texts'],
    rating: 4.6
  },
  {
    providerName: 'O2 Mobile',
    planName: 'Unlimited Plus 5G',
    dataGb: -1,
    costMonthly: 22.00,
    contractLength: 24,
    features: ['O2 Priority rewards', 'Unlimited data', 'Roam in 75 destinations'],
    rating: 4.4
  },
  {
    providerName: 'Vodafone',
    planName: 'Red 50GB 5G',
    dataGb: 50,
    costMonthly: 10.00,
    contractLength: 12,
    features: ['VeryMe Rewards access', '99% UK coverage', 'Unlimited texts'],
    rating: 4.2
  },
  {
    providerName: 'Three Mobile',
    planName: 'Three Lite Unlimited 5G',
    dataGb: -1,
    costMonthly: 15.00,
    contractLength: 12,
    features: ['Cheapest unlimited data', '5G at no extra cost', 'Go Roam around the world'],
    rating: 4.5
  },
  {
    providerName: 'Smarty',
    planName: '100GB Rolling Sim',
    dataGb: 100,
    costMonthly: 10.00,
    contractLength: 1,
    features: ['Powered by Three network', 'No contract', 'EU Roaming included'],
    rating: 4.7
  }
];

const MOCK_MOBILE_DEALS = [
  {
    handsetName: 'iPhone 15 Pro',
    providerName: 'EE Mobile',
    planName: 'Unlimited Max 5G',
    costMonthly: 45.00,
    upfrontCost: 49.00,
    contractLength: 24,
    features: ['Free Apple Music 6 months', 'Unlimited 5G data', 'Lifetime handset warranty'],
    dataGb: -1
  },
  {
    handsetName: 'iPhone 15 Pro',
    providerName: 'Vodafone',
    planName: 'Red Unlimited 5G',
    costMonthly: 41.00,
    upfrontCost: 29.00,
    contractLength: 24,
    features: ['Secure Net protection', 'Unlimited data', 'Upgrade after 12 months'],
    dataGb: -1
  },
  {
    handsetName: 'Samsung Galaxy S24',
    providerName: 'O2 Mobile',
    planName: '100GB Special Promo',
    costMonthly: 38.00,
    upfrontCost: 19.00,
    contractLength: 24,
    features: ['O2 Priority tickets', '100GB 5G data', 'Disney+ free for 6 months'],
    dataGb: 100
  },
  {
    handsetName: 'Samsung Galaxy S24',
    providerName: 'Three Mobile',
    planName: 'Three Unlimited Handset',
    costMonthly: 35.00,
    upfrontCost: 0.00,
    contractLength: 24,
    features: ['Zero upfront cost', 'Unlimited 5G data', 'Free Galaxy Buds FE'],
    dataGb: -1
  },
  {
    handsetName: 'Google Pixel 8',
    providerName: 'Vodafone',
    planName: '50GB Value Plan',
    costMonthly: 29.00,
    upfrontCost: 0.00,
    contractLength: 24,
    features: ['Best price guarantee', '50GB 5G data', 'Google One membership free'],
    dataGb: 50
  }
];

const recentComparisonLeads: Array<{
  id: string | number;
  userId: number | null;
  type: 'energy' | 'broadband' | 'card-machine' | 'gas-quote' | 'change-of-tenancy';
  inputData: Record<string, any>;
  results: Record<string, any>;
  createdAt: string;
}> = [];

function buildEnergyInputData(params: {
  postcode: string;
  address?: string | null;
  customerType?: string;
  isBusiness?: boolean;
  customerEmail?: string | null;
  fuelType?: string;
  currentSupplier?: string | null;
  currentPlanName?: string | null;
  elecSupplier?: string | null;
  gasSupplier?: string | null;
  sameSupplier?: boolean;
  paymentMethod?: string | null;
  usageType?: string | null;
  propertySize?: string | null;
  elecUsage?: number;
  gasUsage?: number;
  businessName?: string | null;
  businessType?: string | null;
  companyNumber?: string | null;
  vatNumber?: string | null;
  sector?: string | null;
  contractEndDate?: string | null;
  signatoryName?: string | null;
  signatoryRole?: string | null;
  mpan?: string | null;
  mprn?: string | null;
  jellyfishSearchId?: string | number | null;
}) {
  const isCommercial = Boolean(params.isBusiness || params.customerType === 'business');
  const trimmedEmail = typeof params.customerEmail === 'string' && params.customerEmail.trim()
    ? params.customerEmail.trim()
    : null;

  return {
    postcode: params.postcode,
    address: params.address || null,
    customerType: isCommercial ? 'business' : 'residential',
    isBusiness: isCommercial,
    customerEmail: trimmedEmail,
    fuelType: params.fuelType || 'both',
    currentSupplier: params.currentSupplier || null,
    currentPlanName: params.currentPlanName || null,
    elecSupplier: params.elecSupplier || params.currentSupplier || null,
    gasSupplier: params.gasSupplier || params.currentSupplier || null,
    sameSupplier: typeof params.sameSupplier === 'boolean' ? params.sameSupplier : null,
    paymentMethod: params.paymentMethod || 'monthly-direct-debit',
    usageType: params.usageType || 'estimate',
    propertySize: params.propertySize || 'medium',
    elecUsage: params.elecUsage ?? null,
    gasUsage: params.gasUsage ?? null,
    mpan: params.mpan || null,
    mprn: params.mprn || null,
    businessName: isCommercial ? (params.businessName || null) : null,
    businessType: isCommercial ? (params.businessType || null) : null,
    companyNumber: isCommercial ? (params.companyNumber || null) : null,
    vatNumber: isCommercial ? (params.vatNumber || null) : null,
    sector: isCommercial ? (params.sector || null) : null,
    contractEndDate: isCommercial ? (params.contractEndDate || null) : null,
    signatoryName: isCommercial ? (params.signatoryName || null) : null,
    signatoryRole: isCommercial ? (params.signatoryRole || null) : null,
    jellyfishSearchId: params.jellyfishSearchId || null
  };
}

async function persistEnergyComparison(params: {
  userId: number | null;
  inputData: Record<string, any>;
  results: Record<string, any>;
}): Promise<number | string> {
  try {
    const comparison = await Comparison.create({
      userId: params.userId,
      type: 'energy',
      inputData: params.inputData,
      results: params.results
    });
    return comparison.id;
  } catch (dbErr: any) {
    console.warn('Comparison DB save fallback:', dbErr?.message || dbErr);
    const fallbackId = `comp_${Date.now()}`;
    recentComparisonLeads.unshift({
      id: fallbackId,
      userId: params.userId,
      type: 'energy',
      inputData: params.inputData,
      results: params.results,
      createdAt: new Date().toISOString()
    });
    if (recentComparisonLeads.length > 100) {
      recentComparisonLeads.length = 100;
    }
    return fallbackId;
  }
}

async function persistComparison(params: {
  userId: number | null;
  type: 'energy' | 'broadband' | 'card-machine' | 'gas-quote' | 'change-of-tenancy';
  inputData: Record<string, any>;
  results: Record<string, any>;
}): Promise<number | string> {
  try {
    const comparison = await Comparison.create({
      userId: params.userId,
      type: params.type,
      inputData: params.inputData,
      results: params.results
    });
    return comparison.id;
  } catch (dbErr: any) {
    console.warn('Comparison DB save fallback:', dbErr?.message || dbErr);
    const fallbackId = `comp_${Date.now()}`;
    recentComparisonLeads.unshift({
      id: fallbackId,
      userId: params.userId,
      type: params.type,
      inputData: params.inputData,
      results: params.results,
      createdAt: new Date().toISOString()
    });
    if (recentComparisonLeads.length > 100) {
      recentComparisonLeads.length = 100;
    }
    return fallbackId;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidLeadContact(body: any): string | null {
  if (!body || typeof body !== 'object') return 'Lead details are required.';
  if (!body.contactName || !String(body.contactName).trim()) return 'Please enter your name.';
  if (!body.customerEmail || !EMAIL_RE.test(String(body.customerEmail).trim())) return 'Please enter a valid email address.';
  const phoneDigits = String(body.contactPhone || '').replace(/\D/g, '');
  if (phoneDigits.length < 7) return 'Please enter a valid phone number.';
  return null;
}

export async function runEnergyComparison(req: AuthRequest, res: Response) {
  return createJellyfishSearch(req, res);
}
router.post('/comparisons/energy', optionalAuth, runEnergyComparison);

export async function runBroadbandComparison(req: AuthRequest, res: Response) {
  const { postcode, currentProvider, contractStatus } = req.body;
  try {
    if (!postcode) {
      return res.status(400).json({ error: 'Postcode is required' });
    }

    const deals = MOCK_BROADBAND_DEALS;
    const inputData = { postcode, currentProvider, contractStatus };
    const results = { deals };

    const comparisonId = await persistComparison({
      userId: req.user ? req.user.id : null,
      type: 'broadband',
      inputData,
      results
    });

    return res.json({
      comparisonId,
      inputData,
      results
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Comparison failed' });
  }
}
router.post('/comparisons/broadband', optionalAuth, runBroadbandComparison);

// Save a broadband lead (name + email + phone) against the chosen deal.
// Guests can submit — no login required. If comparisonId matches the earlier
// anonymous search row, the contact details are attached to that row instead
// of creating a second one.
export async function saveBroadbandLead(req: AuthRequest, res: Response) {
  const body = req.body || {};
  const contactError = isValidLeadContact(body);
  if (contactError) {
    return res.status(400).json({ error: contactError });
  }
  if (!body.postcode) {
    return res.status(400).json({ error: 'Postcode is required.' });
  }

  const costMonthly = Number(body.costMonthly) || 0;
  const setupCost = Number(body.setupCost) || 0;
  const chosenDeal = {
    providerName: body.providerName || null,
    planName: body.planName || null,
    costMonthly,
    costAnnual: costMonthly * 12 + setupCost,
    savingAnnual: null,
    speedMbps: body.speedMbps != null ? Number(body.speedMbps) : null,
    contractLength: body.contractLength != null ? Number(body.contractLength) : null,
    setupCost
  };
  const inputData = {
    postcode: body.postcode,
    address: body.address || null,
    customerEmail: String(body.customerEmail).trim(),
    contactName: String(body.contactName).trim(),
    contactPhone: String(body.contactPhone).trim(),
    providerName: body.providerName || null,
    planName: body.planName || null,
    costMonthly,
    speedMbps: chosenDeal.speedMbps,
    contractLength: chosenDeal.contractLength,
    setupCost,
    currentProvider: body.currentProvider || null,
    contractStatus: body.contractStatus || null,
    leadSource: 'broadband-results'
  };
  const results = { deals: [chosenDeal], lead: true };

  // Attach to the earlier search row when we can find it.
  const comparisonId = body.comparisonId;
  if (comparisonId != null && String(comparisonId) !== '') {
    try {
      const existing = await Comparison.findByPk(comparisonId as any);
      if (existing) {
        const prevInput = (existing as any).inputData || {};
        const prevResults = (existing as any).results || {};
        await (existing as any).update({
          inputData: { ...prevInput, ...inputData },
          results: { ...prevResults, deals: [chosenDeal], lead: true }
        });
        return res.json({ success: true, comparisonId: (existing as any).id, message: 'Thanks — we will be in touch shortly.' });
      }
    } catch (dbErr: any) {
      console.warn('Broadband lead attach fallback:', dbErr?.message || dbErr);
    }
    const memoryRow = recentComparisonLeads.find((item) => String(item.id) === String(comparisonId));
    if (memoryRow) {
      memoryRow.inputData = { ...memoryRow.inputData, ...inputData };
      memoryRow.results = { ...memoryRow.results, deals: [chosenDeal], lead: true };
      return res.json({ success: true, comparisonId: memoryRow.id, message: 'Thanks — we will be in touch shortly.' });
    }
  }

  const savedId = await persistComparison({
    userId: req.user ? req.user.id : null,
    type: 'broadband',
    inputData,
    results
  });
  return res.json({ success: true, comparisonId: savedId, message: 'Thanks — we will be in touch shortly.' });
}
router.post('/comparisons/broadband/lead', optionalAuth, saveBroadbandLead);

// Save a card-machine lead (name + email + phone) against the chosen terminal.
// Guests can submit — no login required.
export async function saveCardMachineLead(req: AuthRequest, res: Response) {
  const body = req.body || {};
  const contactError = isValidLeadContact(body);
  if (contactError) {
    return res.status(400).json({ error: contactError });
  }
  if (!body.businessName || !String(body.businessName).trim()) {
    return res.status(400).json({ error: 'Please enter your business name.' });
  }

  const estMonthlyCost = body.estMonthlyCost != null ? Number(body.estMonthlyCost) : null;
  const chosenDeal = {
    providerName: body.providerName || null,
    planName: body.terminalName || body.planName || null,
    costMonthly: estMonthlyCost,
    costAnnual: estMonthlyCost != null ? Math.round(estMonthlyCost * 12 * 100) / 100 : null,
    savingAnnual: null,
    estMonthlyCost,
    rate: body.rate || null,
    monthlyFee: body.monthlyFee || null
  };
  const inputData = {
    customerEmail: String(body.customerEmail).trim(),
    contactName: String(body.contactName).trim(),
    contactPhone: String(body.contactPhone).trim(),
    businessName: String(body.businessName).trim(),
    businessType: body.businessType || null,
    monthlyTurnover: body.monthlyTurnover || null,
    monthlyTurnoverValue: body.monthlyTurnoverValue != null ? Number(body.monthlyTurnoverValue) : null,
    avgTransactionValue: body.avgTransactionValue != null ? Number(body.avgTransactionValue) : null,
    providerName: body.providerName || null,
    terminalName: body.terminalName || body.planName || null,
    rate: body.rate || null,
    monthlyFee: body.monthlyFee || null,
    estMonthlyCost,
    leadSource: 'card-machines'
  };
  const results = { deals: [chosenDeal], lead: true };

  const savedId = await persistComparison({
    userId: req.user ? req.user.id : null,
    type: 'card-machine',
    inputData,
    results
  });
  return res.json({ success: true, comparisonId: savedId, message: 'Thanks — we will be in touch shortly.' });
}
router.post('/comparisons/card-machines/lead', optionalAuth, saveCardMachineLead);

// Save a gas-quote lead: when live gas tariffs cannot be fetched for a meter
// (e.g. a business search quoted on the domestic benchmark meter, which
// Medusa refuses at any commission), the results page asks for the
// customer's email instead of showing gas packages, and the lead lands in
// admin under "Gas Quotes" for a manual quote. Name + email required,
// phone optional. Guests can submit — no login required.
export async function saveGasQuoteLead(req: AuthRequest, res: Response) {
  const body = req.body || {};
  if (!body.contactName || !String(body.contactName).trim()) {
    return res.status(400).json({ error: 'Please enter your name.' });
  }
  if (!body.customerEmail || !EMAIL_RE.test(String(body.customerEmail).trim())) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  const phoneRaw = body.contactPhone ? String(body.contactPhone).trim() : '';
  if (phoneRaw && phoneRaw.replace(/\D/g, '').length < 7) {
    return res.status(400).json({ error: 'Please enter a valid phone number, or leave it blank.' });
  }

  const inputData = {
    contactName: String(body.contactName).trim(),
    customerEmail: String(body.customerEmail).trim(),
    contactPhone: phoneRaw || null,
    postcode: body.postcode || null,
    address: body.address || null,
    customerType: body.customerType || null,
    isBusiness: Boolean(body.isBusiness || body.customerType === 'business'),
    businessName: body.businessName || null,
    fuelType: body.fuelType || 'gas',
    gasUsage: body.gasUsage != null ? Number(body.gasUsage) : null,
    elecUsage: body.elecUsage != null ? Number(body.elecUsage) : null,
    currentSupplier: body.currentSupplier || null,
    gasSupplier: body.gasSupplier || null,
    mprn: body.mprn || null,
    notice: body.notice || null,
    searchComparisonId: body.comparisonId ?? null,
    leadSource: 'gas-no-tariffs'
  };
  const results = { deals: [], lead: true, gasQuoteRequest: true };

  const savedId = await persistComparison({
    userId: req.user ? req.user.id : null,
    type: 'gas-quote',
    inputData,
    results
  });
  return res.json({ success: true, comparisonId: savedId, message: 'Thanks — our team will contact you within 1–2 working days.' });
}
router.post('/comparisons/gas-quote/lead', optionalAuth, saveGasQuoteLead);

// Save a Change of Tenancy (COT) request: a customer moving into or out of
// business premises asks NexGen to notify the electricity / gas / broadband
// (and water) suppliers on their behalf and set the account up in their
// name. The form collects contact + property details, meter readings and
// the documents suppliers ask for (photo ID, lease agreement, landlord
// verification, meter photos). Documents arrive as base64 (images are
// compressed in the browser first) and are stored with the lead; admin
// downloads them one by one. Guests can submit — no login required.
const COT_SERVICES = ['electricity', 'gas', 'broadband', 'water'];
const COT_DOC_KINDS = ['id', 'lease', 'landlord-verification', 'meter-photo-electricity', 'meter-photo-gas', 'other'];
const COT_MAX_DOCS = 6;
const COT_MAX_DOC_BASE64 = 2_800_000; // ~2MB binary per document
const COT_MAX_TOTAL_BASE64 = 4_000_000; // stay under the serverless body cap

export async function saveChangeOfTenancyLead(req: AuthRequest, res: Response) {
  const body = req.body || {};
  const moveType = body.moveType === 'move-out' ? 'move-out' : body.moveType === 'move-in' ? 'move-in' : null;
  if (!moveType) return res.status(400).json({ error: 'Please choose whether you are moving in or moving out.' });
  if (!body.contactName || !String(body.contactName).trim()) {
    return res.status(400).json({ error: 'Please enter your name.' });
  }
  if (!body.customerEmail || !EMAIL_RE.test(String(body.customerEmail).trim())) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  const phoneRaw = body.contactPhone ? String(body.contactPhone).trim() : '';
  if (phoneRaw.replace(/\D/g, '').length < 7) {
    return res.status(400).json({ error: 'Please enter a valid phone number so our team can reach you.' });
  }
  if (!body.address || !String(body.address).trim()) {
    return res.status(400).json({ error: 'Please enter the property address.' });
  }
  if (!body.postcode || !String(body.postcode).trim()) {
    return res.status(400).json({ error: 'Please enter the property postcode.' });
  }
  if (!body.moveDate || !String(body.moveDate).trim()) {
    return res.status(400).json({ error: moveType === 'move-in' ? 'Please enter your move-in date.' : 'Please enter your move-out date.' });
  }
  const services = Array.isArray(body.services)
    ? body.services.filter((s: any) => COT_SERVICES.includes(String(s)))
    : [];
  if (services.length === 0) {
    return res.status(400).json({ error: 'Please select at least one service (electricity, gas, broadband or water).' });
  }
  if (!body.authorised) {
    return res.status(400).json({ error: 'Please confirm you authorise NexGen to contact the suppliers on your behalf.' });
  }

  const rawDocs = Array.isArray(body.documents) ? body.documents : [];
  if (rawDocs.length > COT_MAX_DOCS) {
    return res.status(400).json({ error: `Please attach at most ${COT_MAX_DOCS} documents.` });
  }
  const documents: Array<Record<string, any>> = [];
  let totalBase64 = 0;
  for (const doc of rawDocs) {
    const kind = COT_DOC_KINDS.includes(String(doc?.kind)) ? String(doc.kind) : 'other';
    const mimeType = String(doc?.mimeType || '');
    const dataBase64 = String(doc?.dataBase64 || '');
    if (!dataBase64 || !(mimeType.startsWith('image/') || mimeType === 'application/pdf')) {
      return res.status(400).json({ error: 'Documents must be photos (JPG/PNG) or PDF files.' });
    }
    if (dataBase64.length > COT_MAX_DOC_BASE64) {
      return res.status(400).json({ error: 'One of the documents is too large. Please upload a smaller photo or PDF (max 2MB each).' });
    }
    totalBase64 += dataBase64.length;
    const fileName = String(doc?.fileName || `${kind}.jpg`).slice(0, 120);
    const sizeBytes = Math.floor((dataBase64.length * 3) / 4);
    // Prefer Cloudinary (authenticated/private assets) when configured;
    // fall back to storing the file with the lead so submissions never fail
    // because of storage setup.
    const uploaded = isCloudinaryConfigured()
      ? await uploadCotDocument({ kind, fileName, mimeType, dataBase64 })
      : null;
    if (uploaded) {
      documents.push({
        kind,
        fileName,
        mimeType,
        sizeBytes,
        storage: 'cloudinary',
        publicId: uploaded.publicId,
        resourceType: uploaded.resourceType,
        format: uploaded.format
      });
    } else {
      documents.push({ kind, fileName, mimeType, sizeBytes, storage: 'database', dataBase64 });
    }
  }
  if (totalBase64 > COT_MAX_TOTAL_BASE64) {
    return res.status(400).json({ error: 'The documents together are too large. Please upload smaller photos or fewer files.' });
  }

  const inputData = {
    contactName: String(body.contactName).trim(),
    customerEmail: String(body.customerEmail).trim(),
    contactPhone: phoneRaw,
    businessName: body.businessName ? String(body.businessName).trim() : null,
    companyNumber: body.companyNumber ? String(body.companyNumber).trim() : null,
    customerType: 'business',
    isBusiness: true,
    moveType,
    moveDate: String(body.moveDate).trim(),
    address: String(body.address).trim(),
    postcode: String(body.postcode).trim().toUpperCase(),
    services,
    elecReading: body.elecReading ? String(body.elecReading).trim() : null,
    gasReading: body.gasReading ? String(body.gasReading).trim() : null,
    elecSupplier: body.elecSupplier ? String(body.elecSupplier).trim() : null,
    gasSupplier: body.gasSupplier ? String(body.gasSupplier).trim() : null,
    broadbandProvider: body.broadbandProvider ? String(body.broadbandProvider).trim() : null,
    landlordName: body.landlordName ? String(body.landlordName).trim() : null,
    landlordContact: body.landlordContact ? String(body.landlordContact).trim() : null,
    notes: body.notes ? String(body.notes).trim().slice(0, 1000) : null,
    authorised: true,
    documents,
    leadSource: 'change-of-tenancy'
  };
  const results = { deals: [], lead: true, changeOfTenancy: true };

  const savedId = await persistComparison({
    userId: req.user ? req.user.id : null,
    type: 'change-of-tenancy',
    inputData,
    results
  });
  return res.json({
    success: true,
    comparisonId: savedId,
    message: 'Thanks — we have your Change of Tenancy request. Our team will contact you within 1–2 working days.'
  });
}
router.post('/comparisons/change-of-tenancy/lead', optionalAuth, saveChangeOfTenancyLead);

export async function runSimComparison(req: AuthRequest, res: Response) {
  const { postcode, currentProvider, contractStatus } = req.body;
  try {
    const deals = MOCK_SIM_DEALS;
    const inputData = { postcode, currentProvider, contractStatus };
    const results = { deals };

    const comparison = await Comparison.create({
      userId: req.user ? req.user.id : null,
      type: 'sim',
      inputData,
      results
    });

    return res.json({
      comparisonId: comparison.id,
      inputData,
      results
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Comparison failed' });
  }
}
router.post('/comparisons/sim', optionalAuth, runSimComparison);

export async function runMobileComparison(req: AuthRequest, res: Response) {
  const { postcode, handsetName, networkProvider } = req.body;
  try {
    let deals = MOCK_MOBILE_DEALS;
    if (handsetName) {
      deals = MOCK_MOBILE_DEALS.filter(d => d.handsetName.toLowerCase().includes(handsetName.toLowerCase()));
    }
    if (networkProvider) {
      deals = deals.filter(d => d.providerName.toLowerCase().includes(networkProvider.toLowerCase()));
    }

    const inputData = { postcode, handsetName, networkProvider };
    const results = { deals };

    const comparison = await Comparison.create({
      userId: req.user ? req.user.id : null,
      type: 'mobile',
      inputData,
      results
    });

    return res.json({
      comparisonId: comparison.id,
      inputData,
      results
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Comparison failed' });
  }
}
router.post('/comparisons/mobile', optionalAuth, runMobileComparison);


// ==================== 3. SAVED DEALS & SWITCHING ROUTES & FUNCTIONS ====================

export async function saveDeal(req: AuthRequest, res: Response) {
  const { comparisonId, category, supplierName, planName, costMonthly, costAnnual, savingAnnual } = req.body;
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

    const comparison = await Comparison.findByPk(comparisonId);
    if (!comparison) {
      return res.status(404).json({ error: 'Comparison search record not found' });
    }

    const savedDeal = await SavedDeal.create({
      userId: req.user.id,
      comparisonId,
      category,
      supplierName,
      planName,
      costMonthly,
      costAnnual,
      savingAnnual,
      status: 'switching'
    });

    return res.status(201).json(savedDeal);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to save deal' });
  }
}
router.post('/comparisons/save', authMiddleware, saveDeal);

export async function getSavedDeals(req: AuthRequest, res: Response) {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

    const savedDeals = await SavedDeal.findAll({
      where: { userId: req.user.id },
      order: [['createdAt', 'DESC']]
    });

    return res.json(savedDeals);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to fetch saved deals' });
  }
}
router.get('/deals/saved', authMiddleware, getSavedDeals);

export async function updateSavedDealStatus(req: AuthRequest, res: Response) {
  const { id } = req.params;
  const { status } = req.body;
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

    const savedDeal = await SavedDeal.findOne({
      where: { id, userId: req.user.id }
    });

    if (!savedDeal) {
      return res.status(404).json({ error: 'Saved deal not found' });
    }

    if (status) {
      savedDeal.status = status;
      await savedDeal.save();
    }

    return res.json(savedDeal);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to update switching status' });
  }
}
router.put('/deals/saved/:id', authMiddleware, updateSavedDealStatus);


// ==================== 4. SMART METER UTRACK ROUTES & FUNCTIONS ====================

export async function getSmartMeterUsage(req: AuthRequest, res: Response) {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

    const usage = await SmartMeter.findAll({
      where: { userId: req.user.id },
      order: [['recordDate', 'ASC']]
    });

    return res.json(usage);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to fetch Utrack records' });
  }
}
router.get('/utrack/usage', authMiddleware, getSmartMeterUsage);


// ==================== 5. JELLYFISH ENERGY SEARCH & SWITCHING ENGINE ====================

function cleanDigits(val: unknown): string {
  return typeof val === 'string' || typeof val === 'number'
    ? String(val).replace(/\D/g, '')
    : '';
}

function mapJellyfishProductToDeal(params: {
  item: any;
  fuel: 'electricity' | 'gas';
  searchReference: string | number;
  mpxn: string;
  baselineAnnual: number;
  isCommercial: boolean;
  upliftPence: number;
  totalBrokerFeeAnnual: number;
  totalBrokerFeeMonthly: number;
  volumeTierSummary: any;
}) {
  const { item, fuel, searchReference, mpxn, baselineAnnual, isCommercial, upliftPence } = params;
  const annual = Number(
    item.costs?.annualCost ?? item.costAnnual ?? item.annualCost ?? item.annualSpend ?? 0
  );
  const monthly = Number(
    item.costs?.monthlyCost ?? item.costMonthly ?? item.monthlyCost ?? item.monthlySpend ?? (annual / 12)
  );
  const saving = Math.max(0, baselineAnnual - annual);

  const unitRatePence = Number(item.allOrDayUnitRate ?? item.unitRate ?? 0);
  const standingChargePence = Number(item.standingCharge ?? 0);
  const unitRateGbp = unitRatePence > 0 ? parseFloat((unitRatePence / 100).toFixed(4)) : undefined;
  const standingChargeGbp = standingChargePence > 0 ? parseFloat((standingChargePence / 100).toFixed(4)) : 0;

  return {
    id: item.id || item.productId,
    searchReference,
    mpxn,
    fuel,
    supplierName: item.supplierName || item.supplier?.name || 'Jellyfish Energy',
    planName: item.planName || item.tariffName || item.name,
    description: item.description || null,
    costMonthly: parseFloat(monthly.toFixed(2)),
    costAnnual: parseFloat(annual.toFixed(2)),
    savingAnnual: parseFloat(saving.toFixed(2)),
    exitFee: item.exitFee !== undefined ? Number(item.exitFee) : 0,
    isGreen: Boolean(
      item.isGreen ||
      item.green ||
      (Array.isArray(item.facts) && item.facts.some((f: string) => f.toLowerCase().includes('green') || f.toLowerCase().includes('renewable')))
    ),
    rating: item.rating ?? null,
    contractLength: item.term || item.contractLength || item.termMonths || null,
    fixed: Boolean(item.fixed),
    meterType: item.meterType || null,
    features: Array.isArray(item.facts) ? item.facts : (Array.isArray(item.features) ? item.features : []),
    isBusiness: isCommercial,
    ...(fuel === 'electricity'
      ? {
          elecUnitRate: unitRateGbp,
          elecBaseUnitRate: unitRateGbp !== undefined ? parseFloat(Math.max(0, unitRateGbp - upliftPence / 100).toFixed(4)) : undefined,
          elecUpliftPence: upliftPence,
          elecStandingCharge: standingChargeGbp,
        }
      : {
          gasUnitRate: unitRateGbp,
          gasBaseUnitRate: unitRateGbp !== undefined ? parseFloat(Math.max(0, unitRateGbp - upliftPence / 100).toFixed(4)) : undefined,
          gasUpliftPence: upliftPence,
          gasStandingCharge: standingChargeGbp,
        }),
    brokerFeeAnnual: item.costs?.annualCommission ?? params.totalBrokerFeeAnnual,
    brokerFeeMonthly: item.costs?.monthlyCommission ?? params.totalBrokerFeeMonthly,
    volumeTier: params.volumeTierSummary,
    raw: item
  };
}

async function resolveRegionalBenchmarkMpxn(postcode: string): Promise<{
  dnoRegion: string;
  benchmarkMpan: string;
  benchmarkMprn: string;
}> {
  const clean = postcode.replace(/\s+/g, '').toUpperCase();
  let regionLabel = 'UK National Grid';
  let useNorthernMpan = false;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(clean)}`, {
      signal: controller.signal
    });
    clearTimeout(timer);

    if (res.ok) {
      const json: any = await res.json();
      const result = json?.result;
      if (result) {
        const ukRegion = String(result.region || '').trim();
        const country = String(result.country || '').trim();
        const district = String(result.admin_district || '').trim();
        regionLabel = [ukRegion || country, district].filter(Boolean).join(' · ') || 'UK National Grid';

        if (
          country === 'Scotland' ||
          ukRegion === 'North West' ||
          ukRegion === 'North East' ||
          ukRegion === 'Yorkshire and The Humber'
        ) {
          useNorthernMpan = true;
        }
      }
    }
  } catch {
    // Keep national benchmark fallback if postcodes.io times out
  }

  return {
    dnoRegion: regionLabel,
    benchmarkMpan: useNorthernMpan ? '1800033435829' : '1013080144169',
    // Real meter verified via Xoserve Find My Supplier (FLAT B, 121 High Street,
    // Bedford MK40 1NU — Octopus Energy / Cadent). The old demo MPRN 1537036501
    // returned zero products from Medusa, so gas searches using it came back empty.
    benchmarkMprn: '2972617602'
  };
}

export async function createJellyfishSearch(req: AuthRequest, res: Response) {
  const {
    postcode,
    address,
    fuelType = 'both',
    currentSupplier,
    elecSupplier,
    gasSupplier,
    sameSupplier,
    paymentMethod = 'monthly-direct-debit',
    usageType = 'estimate',
    propertySize = 'medium',
    annualElecKwh,
    annualGasKwh,
    customerType = 'residential',
    customerEmail,
    isBusiness = false,
    businessName,
    businessType,
    companyNumber,
    vatNumber,
    sector,
    contractEndDate,
    signatoryName,
    signatoryRole,
    preferredTerm = 'all',
    mpan,
    mprn,
    mpxn,
    creditsafeId,
    creditChecked
  } = req.body;

  // Optional Creditsafe ID from a confirmed credit check (results page
  // "credit-checked prices"). Forwarded to Medusa on POST /searches so
  // the returned products carry the credit-checked price.
  const cleanCreditsafeId = creditsafeId ? String(creditsafeId).trim() : undefined;

  try {
    if (!postcode) {
      return res.status(400).json({ error: 'Postcode is required' });
    }

    const isCommercial = isBusiness === true || customerType === 'business';
    const rawMpxnDigits = cleanDigits(mpxn);
    const userMpan = cleanDigits(mpan) || (rawMpxnDigits.length === 13 ? rawMpxnDigits : '');
    const userMprn = cleanDigits(mprn) || (rawMpxnDigits.length >= 6 && rawMpxnDigits.length <= 12 ? rawMpxnDigits : '');

    const regional = await resolveRegionalBenchmarkMpxn(postcode);
    const resolvedMpan = userMpan || regional.benchmarkMpan;
    const resolvedMprn = userMprn || regional.benchmarkMprn;
    const quoteMode: 'exact_meter' | 'postcode_region' = (userMpan || userMprn) ? 'exact_meter' : 'postcode_region';

    let elecUsage = isCommercial ? 30000 : 2900;
    let gasUsage = isCommercial ? 75000 : 11500;

    if (usageType === 'exact') {
      if (annualElecKwh) elecUsage = parseFloat(annualElecKwh);
      if (annualGasKwh) gasUsage = parseFloat(annualGasKwh);
    } else {
      if (isCommercial) {
        if (propertySize === 'small' || propertySize === 'micro') {
          elecUsage = 10000;
          gasUsage = 25000;
        } else if (propertySize === 'large') {
          elecUsage = 85000;
          gasUsage = 200000;
        }
      } else {
        if (propertySize === 'small') {
          elecUsage = 1800;
          gasUsage = 6000;
        } else if (propertySize === 'large') {
          elecUsage = 4300;
          gasUsage = 17000;
        }
      }
    }

    // Calculate Volume-based Broker Uplifts (Electricity & Gas Tiers)
    const elecUplift = calculateVolumeUplift(elecUsage, 'electricity');
    const gasUplift = calculateVolumeUplift(gasUsage, 'gas');

    // Credit-checked pricing: after a confirmed active-LTD Companies House
    // check (CRN), quote with 0.5p/kWh less commission (minimum 0.5p) so the
    // customer actually sees a lower price. Medusa itself only reduces the
    // supplier price when a Creditsafe ID is supplied, which most customers
    // do not have — this reduction is NexGen's own margin, applied openly.
    const creditCheckedApplied = Boolean(creditChecked) && isCommercial;
    if (creditCheckedApplied) {
      for (const uplift of [elecUplift, gasUplift]) {
        uplift.ratePence = Math.max(0.5, uplift.ratePence - 0.5);
        uplift.ratePerKwh = uplift.ratePence / 100;
        uplift.annualBrokerFee = parseFloat((uplift.kwh * uplift.ratePerKwh).toFixed(2));
        uplift.tierLabel = `${uplift.tierLabel} credit-checked`;
      }
    }

    const totalBrokerFeeAnnual = parseFloat((
      (fuelType !== 'gas' ? elecUplift.annualBrokerFee : 0) +
      (fuelType !== 'electricity' ? gasUplift.annualBrokerFee : 0)
    ).toFixed(2));

    const totalBrokerFeeMonthly = parseFloat((totalBrokerFeeAnnual / 12).toFixed(2));

    const volumeTierSummary = {
      electricity: elecUplift,
      gas: gasUplift,
      creditCheckedApplied,
      totalBrokerFeeAnnual,
      totalBrokerFeeMonthly,
      schedule: [
        { tier: '01 to 10k kWh', ratePence: 3.0, ratePerKwh: 0.030 },
        { tier: '10k to 40k kWh', ratePence: 2.0, ratePerKwh: 0.020 },
        { tier: '40k to 70k kWh', ratePence: 1.5, ratePerKwh: 0.015 },
        { tier: '70k+ kWh', ratePence: 1.0, ratePerKwh: 0.010 }
      ]
    };

    const capElecUnit = isCommercial ? 0.285 : 0.245;
    const capElecStanding = isCommercial ? 0.85 : 0.60;
    const capGasUnit = isCommercial ? 0.075 : 0.062;
    const capGasStanding = isCommercial ? 0.55 : 0.31;

    let currentElecAnnual = 0;
    let currentGasAnnual = 0;

    if (fuelType === 'both' || fuelType === 'electricity') {
      currentElecAnnual = (elecUsage * capElecUnit) + (capElecStanding * 365);
    }
    if (fuelType === 'both' || fuelType === 'gas') {
      currentGasAnnual = (gasUsage * capGasUnit) + (capGasStanding * 365);
    }

    const currentAnnualCost = currentElecAnnual + currentGasAnnual;
    const currentMonthlyCost = currentAnnualCost / 12;

    let searchId: string | number | null = null;
    const searchIds: Record<string, string | number> = {};
    let deals: any[] = [];
    let isLiveJellyfish = false;
    let apiErrorNotice: string | null = null;
    // Per-fuel diagnostics: a fuel that returns nothing must not fail silently
    // (e.g. electricity deals show while gas quietly returns none).
    const fuelStatus: Record<string, { searched: boolean; deals: number; error: string | null }> = {
      electricity: { searched: false, deals: 0, error: null },
      gas: { searched: false, deals: 0, error: null }
    };
    let fuelNotice: string | null = null;

    const wantsElec = fuelType === 'electricity' || fuelType === 'both';
    const wantsGas = fuelType === 'gas' || fuelType === 'both';
    const hasRelevantMpxn = Boolean((wantsElec && resolvedMpan) || (wantsGas && resolvedMprn));

    // Medusa sometimes refuses to price a fuel at all:
    //   LEGACY_PRICING_FAILED "Cannot quote this gas request because no
    //   matching products are available for the supplied meter, usage,
    //   startDate, commission, or eligibility filters."
    // Electricity quoting fine rules out auth/startDate, so for gas the
    // blocker is the meter, the usage, or the commission. Commission is
    // the one we can change: the volume tiers (up to 3.0p/kWh) are a far
    // bigger slice of a ~6p gas unit rate than of a ~25p electricity rate,
    // so a tier that quotes on electricity can filter out every gas
    // product. When a fuel returns no products, retry at lower commission
    // steps before giving up. The commission actually used is threaded
    // into the deal mapping so uplift/base-rate maths stay honest, and
    // customers never see the raw Medusa error JSON.
    const isNoProductsError = (msg: string) => /LEGACY_PRICING_FAILED|no matching products/i.test(msg || '');
    const friendlyFuelError = (msg: string) => {
      if (isNoProductsError(msg)) return 'No tariffs available for this meter right now.';
      if (/Jellyfish API \[|^\s*\{/.test(msg || '')) return 'Live tariff search failed for this fuel.';
      return msg;
    };
    const brokerFeeFor = (fuel: 'electricity' | 'gas', commissionUsed: number) => {
      const annual = parseFloat((
        (fuelType !== 'gas' ? (fuel === 'electricity' ? (elecUsage * commissionUsed) / 100 : elecUplift.annualBrokerFee) : 0) +
        (fuelType !== 'electricity' ? (fuel === 'gas' ? (gasUsage * commissionUsed) / 100 : gasUplift.annualBrokerFee) : 0)
      ).toFixed(2));
      return { annual, monthly: parseFloat((annual / 12).toFixed(2)) };
    };
    const searchFuel = async (
      fuel: 'electricity' | 'gas',
      mpxn: string,
      usage: number,
      tierCommission: number
    ): Promise<{ searchId: string | number | null; rawDeals: any[]; commissionUsed: number }> => {
      const attempts = [tierCommission, ...[1.0, 0.5, 0].filter((c) => c < tierCommission)];
      let lastSearchId: string | number | null = null;
      let lastError: any = null;
      for (let i = 0; i < attempts.length; i++) {
        const commission = attempts[i];
        const isLast = i === attempts.length - 1;
        try {
          const searchResp = await jellyfishService.createSearch({
            postcode,
            address,
            fuelType: fuel,
            currentSupplier,
            paymentMethod,
            propertySize,
            ...(fuel === 'electricity' ? { annualElecKwh: usage } : { annualGasKwh: usage }),
            mpxn,
            commission,
            creditsafeId: cleanCreditsafeId
          });
          const fuelSearchId = searchResp.id || searchResp.searchId || searchResp._id || null;
          if (!fuelSearchId) continue;
          lastSearchId = fuelSearchId;
          const rawDeals = await jellyfishService.getSearchResults(fuelSearchId);
          if (Array.isArray(rawDeals) && rawDeals.length > 0) {
            if (commission !== tierCommission) {
              console.warn(`[Jellyfish] ${fuel}: no products at ${tierCommission}p/kWh commission; quoted at ${commission}p/kWh instead.`);
            }
            return { searchId: fuelSearchId, rawDeals, commissionUsed: commission };
          }
          lastError = null;
          console.warn(`[Jellyfish] ${fuel}: 0 products at ${commission}p/kWh commission${isLast ? '' : ', retrying at lower commission'}.`);
        } catch (err: any) {
          // Only the no-matching-products refusal is worth retrying at a
          // lower commission; auth/network failures would fail every time.
          if (!isNoProductsError(err?.message || '')) throw err;
          lastError = err;
          console.warn(`[Jellyfish] ${fuel}: no matching products at ${commission}p/kWh commission${isLast ? '' : ', retrying at lower commission'}.`);
        }
      }
      if (lastError) throw lastError;
      return { searchId: lastSearchId, rawDeals: [], commissionUsed: tierCommission };
    };

    if (process.env.JELLYFISH_BASE_URL && hasRelevantMpxn) {
      const tasks: Array<Promise<void>> = [];

      if (wantsElec && resolvedMpan) {
        fuelStatus.electricity.searched = true;
        tasks.push((async () => {
          try {
            const { searchId: elecSearchId, rawDeals, commissionUsed } = await searchFuel('electricity', resolvedMpan, elecUsage, elecUplift.ratePence);
            if (elecSearchId) {
              searchIds.electricity = elecSearchId;
              searchId = searchId || elecSearchId;
            }
            fuelStatus.electricity.deals = rawDeals.length;
            if (rawDeals.length > 0) {
              isLiveJellyfish = true;
              const fee = brokerFeeFor('electricity', commissionUsed);
              for (const item of rawDeals) {
                deals.push(mapJellyfishProductToDeal({
                  item,
                  fuel: 'electricity',
                  searchReference: elecSearchId as string | number,
                  mpxn: resolvedMpan,
                  baselineAnnual: currentElecAnnual || currentAnnualCost,
                  isCommercial,
                  upliftPence: commissionUsed,
                  totalBrokerFeeAnnual: fee.annual,
                  totalBrokerFeeMonthly: fee.monthly,
                  volumeTierSummary
                }));
              }
            }
          } catch (err: any) {
            console.warn('Jellyfish electricity search notice:', err.message || err);
            apiErrorNotice = friendlyFuelError(err.message || 'Jellyfish electricity search failed');
            fuelStatus.electricity.error = apiErrorNotice;
          }
        })());
      }

      if (wantsGas && resolvedMprn) {
        fuelStatus.gas.searched = true;
        tasks.push((async () => {
          try {
            const { searchId: gasSearchId, rawDeals, commissionUsed } = await searchFuel('gas', resolvedMprn, gasUsage, gasUplift.ratePence);
            if (gasSearchId) {
              searchIds.gas = gasSearchId;
              searchId = searchId || gasSearchId;
            }
            fuelStatus.gas.deals = rawDeals.length;
            if (rawDeals.length > 0) {
              isLiveJellyfish = true;
              const fee = brokerFeeFor('gas', commissionUsed);
              for (const item of rawDeals) {
                deals.push(mapJellyfishProductToDeal({
                  item,
                  fuel: 'gas',
                  searchReference: gasSearchId as string | number,
                  mpxn: resolvedMprn,
                  baselineAnnual: currentGasAnnual || currentAnnualCost,
                  isCommercial,
                  upliftPence: commissionUsed,
                  totalBrokerFeeAnnual: fee.annual,
                  totalBrokerFeeMonthly: fee.monthly,
                  volumeTierSummary
                }));
              }
            }
          } catch (err: any) {
            console.warn('Jellyfish gas search notice:', err.message || err);
            apiErrorNotice = friendlyFuelError(err.message || 'Jellyfish gas search failed');
            fuelStatus.gas.error = apiErrorNotice;
          }
        })());
      }

      await Promise.all(tasks);
      const fuelNoticeParts: string[] = [];
      if (wantsElec && fuelStatus.electricity.searched && fuelStatus.electricity.deals === 0) {
        fuelNoticeParts.push(fuelStatus.electricity.error ? `Electricity: ${fuelStatus.electricity.error}` : 'Electricity: no tariffs returned for this meter.');
      }
      if (wantsGas && fuelStatus.gas.searched && fuelStatus.gas.deals === 0) {
        fuelNoticeParts.push(fuelStatus.gas.error ? `Gas: ${fuelStatus.gas.error}` : 'Gas: no tariffs returned for this meter.');
      }
      fuelNotice = fuelNoticeParts.length > 0 ? fuelNoticeParts.join(' ') : null;
    } else if (!hasRelevantMpxn) {
      apiErrorNotice = 'Electricity MPAN (13 digits) or Gas MPRN (6–12 digits) is required by Jellyfish Energy to quote live tariffs.';
    } else {
      apiErrorNotice = 'Jellyfish API configuration (JELLYFISH_BASE_URL) is missing.';
    }

    deals.sort((a, b) => {
      const termDiff = (Number(b.contractLength) || 0) - (Number(a.contractLength) || 0);
      if (termDiff !== 0) return termDiff;
      const fuelRank = (f?: string) => (f === 'gas' ? 0 : f === 'electricity' ? 1 : 2);
      const fuelDiff = fuelRank(a.fuel) - fuelRank(b.fuel);
      if (fuelDiff !== 0) return fuelDiff;
      return a.costAnnual - b.costAnnual;
    });

    const availableTerms = Array.from(
      new Set(deals.map((d) => Number(d.contractLength)).filter((n) => !Number.isNaN(n) && n > 0))
    ).sort((a, b) => a - b);

    const resolvedEmail = (typeof customerEmail === 'string' && customerEmail.trim())
      ? customerEmail.trim()
      : (req.user?.email || null);

    const inputData = buildEnergyInputData({
      postcode,
      address,
      customerType,
      isBusiness: isCommercial,
      customerEmail: resolvedEmail,
      fuelType,
      currentSupplier,
      elecSupplier,
      gasSupplier,
      sameSupplier,
      paymentMethod,
      usageType,
      propertySize,
      elecUsage,
      gasUsage,
      mpan: userMpan || null,
      mprn: userMprn || null,
      businessName,
      businessType,
      companyNumber,
      vatNumber,
      sector,
      contractEndDate,
      signatoryName,
      signatoryRole,
      jellyfishSearchId: searchId
    });

    const results = {
      currentPlan: {
        costMonthly: parseFloat(currentMonthlyCost.toFixed(2)),
        costAnnual: parseFloat(currentAnnualCost.toFixed(2))
      },
      deals,
      availableTerms,
      preferredTerm,
      quoteMode,
      dnoRegion: regional.dnoRegion,
      volumeTier: volumeTierSummary,
      isLiveJellyfish,
      fuelStatus,
      requiresMpxn: deals.length === 0 && !hasRelevantMpxn,
      notice: deals.length === 0 ? (apiErrorNotice || fuelNotice) : fuelNotice,
      searchIds,
      isBusiness: isCommercial
    };

    const comparisonId = await persistEnergyComparison({
      userId: req.user ? req.user.id : null,
      inputData,
      results
    });

    return res.json({
      searchId,
      searchIds,
      comparisonId,
      customerType: isCommercial ? 'business' : 'residential',
      isBusiness: isCommercial,
      businessName: businessName || null,
      volumeTier: volumeTierSummary,
      isLiveJellyfish,
      fuelStatus,
      quoteMode,
      dnoRegion: regional.dnoRegion,
      availableTerms,
      preferredTerm,
      requiresMpxn: deals.length === 0 && !hasRelevantMpxn,
      notice: deals.length === 0 ? (apiErrorNotice || fuelNotice) : fuelNotice,
      inputData,
      results
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Jellyfish search failed' });
  }
}
router.post('/energy/jellyfish/search', optionalAuth, createJellyfishSearch);

export async function getJellyfishSearchResults(req: Request, res: Response) {
  const { id } = req.params;
  try {
    const data = await jellyfishService.getSearchResults(id);
    return res.json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch search results' });
  }
}
router.get('/energy/jellyfish/search/:id', optionalAuth, getJellyfishSearchResults);

/**
 * Look up UK location details and realistic addresses for a postcode
 * GET /api/postcode/lookup/:postcode
 */
export async function lookupPostcodeAddress(req: Request, res: Response) {
  const rawPostcode = (req.params.postcode || '').trim();
  if (!rawPostcode) {
    return res.status(400).json({ success: false, error: 'Postcode is required' });
  }

  const clean = rawPostcode.replace(/\s+/g, '').toUpperCase();
  let formattedPostcode = rawPostcode.toUpperCase();
  if (!rawPostcode.includes(' ') && clean.length > 3) {
    formattedPostcode = `${clean.slice(0, clean.length - 3)} ${clean.slice(clean.length - 3)}`;
  }

  let district = 'London';
  let region = 'Greater London';
  let ward = '';
  let street = 'High Street';
  let country = 'United Kingdom';
  let latitude = 51.5074;
  let longitude = -0.1278;

  let hasCoords = false;
  let locationSource: 'royal_mail_addressnow' | 'ideal_postcodes' | 'getaddress' | 'google_maps' | 'photon_osm' | 'postcodes_io' = 'postcodes_io';
  let resolvedRoad = '';
  let resolvedPrimaryAddress = '';
  let resolvedBusinessLandmark = '';
  const pafAddresses: string[] = [];
  const pafBusinessAddresses: string[] = [];
  const googleAddresses: string[] = [];
  const googleBusinessAddresses: string[] = [];
  const osmAddresses: string[] = [];
  const osmBusinessAddresses: string[] = [];

  // -1. Query Royal Mail AddressNow (Loqate) or Ideal Postcodes / GetAddress.io (UK PAF exact premise/flat lists)
  const royalMailKey = (process.env.ROYAL_MAIL_ADDRESSNOW_KEY || process.env.LOQATE_API_KEY || '').trim();
  const idealKey = (process.env.IDEAL_POSTCODES_API_KEY || '').trim();
  const getAddressKey = (process.env.GETADDRESS_API_KEY || '').trim();

  if (royalMailKey) {
    try {
      const findBase = `https://api.addressnow.co.uk/Capture/Interactive/Find/v1.10/json3.ws?Key=${encodeURIComponent(royalMailKey)}&Text=${encodeURIComponent(formattedPostcode)}&Countries=GB&Limit=50`;
      const rmRes = await fetch(findBase);
      if (rmRes.ok) {
        const rmData: any = await rmRes.json();
        let items: any[] = Array.isArray(rmData?.Items) ? rmData.Items : [];
        if (items.length === 1 && items[0]?.Type && items[0].Type !== 'Address' && items[0]?.Id) {
          const drillRes = await fetch(`${findBase}&Container=${encodeURIComponent(items[0].Id)}`);
          if (drillRes.ok) {
            const drillData: any = await drillRes.json();
            if (Array.isArray(drillData?.Items)) items = drillData.Items;
          }
        }
        const addrItems = items.filter((it) => it?.Type === 'Address' && it?.Text);
        if (addrItems.length > 0) {
          locationSource = 'royal_mail_addressnow';
          for (const it of addrItems) {
            const line = [it.Text, it.Description].filter(Boolean).join(', ');
            if (line) pafAddresses.push(line);
          }
        }
      }
    } catch (e) {
      console.warn('[Postcode Lookup] Royal Mail AddressNow error, falling back:', e);
    }
  }

  if (pafAddresses.length === 0 && idealKey) {
    try {
      const idealRes = await fetch(
        `https://api.ideal-postcodes.co.uk/v1/postcodes/${encodeURIComponent(clean)}?api_key=${encodeURIComponent(idealKey)}`
      );
      if (idealRes.ok) {
        const idealData: any = await idealRes.json();
        const hits: any[] = Array.isArray(idealData?.result) ? idealData.result : [];
        if (hits.length > 0) {
          locationSource = 'ideal_postcodes';
          const first = hits[0];
          formattedPostcode = first.postcode || formattedPostcode;
          district = first.post_town || first.district || district;
          region = first.county || first.country || region;
          resolvedRoad = first.thoroughfare || resolvedRoad;
          if (resolvedRoad) street = resolvedRoad;
          if (typeof first.latitude === 'number' && typeof first.longitude === 'number') {
            latitude = first.latitude;
            longitude = first.longitude;
            hasCoords = true;
          }
          for (const h of hits) {
            const line = [h.line_1, h.line_2, h.post_town, h.postcode].filter(Boolean).join(', ');
            if (!line) continue;
            if (h.organisation_name) pafBusinessAddresses.push(line);
            else pafAddresses.push(line);
          }
        }
      }
    } catch (e) {
      console.warn('[Postcode Lookup] Ideal Postcodes error, falling back:', e);
    }
  } else if (getAddressKey) {
    try {
      const gaRes = await fetch(
        `https://api.getaddress.io/find/${encodeURIComponent(clean)}?api-key=${encodeURIComponent(getAddressKey)}&expand=true`
      );
      if (gaRes.ok) {
        const gaData: any = await gaRes.json();
        const hits: any[] = Array.isArray(gaData?.addresses) ? gaData.addresses : [];
        if (hits.length > 0) {
          locationSource = 'getaddress';
          if (typeof gaData.latitude === 'number' && typeof gaData.longitude === 'number') {
            latitude = gaData.latitude;
            longitude = gaData.longitude;
            hasCoords = true;
          }
          const first = hits[0];
          district = first.town_or_city || first.locality || district;
          region = first.county || region;
          resolvedRoad = first.thoroughfare || resolvedRoad;
          if (resolvedRoad) street = resolvedRoad;
          for (const h of hits) {
            const line = Array.isArray(h.formatted_address)
              ? [...h.formatted_address.filter(Boolean), formattedPostcode].join(', ')
              : [h.line_1, h.line_2, h.town_or_city, formattedPostcode].filter(Boolean).join(', ');
            if (line) pafAddresses.push(line);
          }
        }
      }
    } catch (e) {
      console.warn('[Postcode Lookup] GetAddress error, falling back:', e);
    }
  }

  // 0. Query Google Maps Geocoding (forward + reverse latlng) & Places APIs when GOOGLE_MAPS_API_KEY is configured
  const googleMapsKey = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
  if (googleMapsKey && pafAddresses.length === 0) {
    try {
      const geoUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(formattedPostcode)}&components=country:GB&key=${encodeURIComponent(googleMapsKey)}`;
      const geoRes = await fetch(geoUrl);
      if (geoRes.ok) {
        const geoData: any = await geoRes.json();
        const first = Array.isArray(geoData?.results) ? geoData.results[0] : null;
        if (geoData?.status === 'OK' && first) {
          locationSource = 'google_maps';
          const loc = first.geometry?.location;
          if (typeof loc?.lat === 'number' && typeof loc?.lng === 'number') {
            latitude = loc.lat;
            longitude = loc.lng;
            hasCoords = true;
          }
          const extractComps = (comps: any[]) => {
            const findComp = (type: string) =>
              comps.find((c) => Array.isArray(c.types) && c.types.includes(type))?.long_name || '';
            return {
              road: findComp('route'),
              town: findComp('postal_town') || findComp('locality') || findComp('administrative_area_level_2'),
              admin1: findComp('administrative_area_level_1'),
              neigh: findComp('neighborhood') || findComp('sublocality_level_1') || findComp('sublocality'),
              pc: findComp('postal_code'),
              num: findComp('street_number') || findComp('premise'),
            };
          };

          const parsed = extractComps(Array.isArray(first.address_components) ? first.address_components : []);
          resolvedRoad = parsed.road || resolvedRoad;
          if (resolvedRoad) street = resolvedRoad;
          district = parsed.town || district;
          region = parsed.admin1 || region;
          ward = parsed.neigh || ward;
          if (parsed.pc) formattedPostcode = parsed.pc.toUpperCase();
          if (parsed.num && resolvedRoad) {
            resolvedPrimaryAddress = `${parsed.num} ${resolvedRoad}, ${district}, ${formattedPostcode}`;
          }

          // If postcode geocode didn't include a street name, reverse-geocode the exact lat/lng via Google Maps
          if ((!resolvedRoad || !resolvedPrimaryAddress) && hasCoords) {
            const revGoogleUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${encodeURIComponent(googleMapsKey)}`;
            const revGoogleRes = await fetch(revGoogleUrl);
            if (revGoogleRes.ok) {
              const revGoogleData: any = await revGoogleRes.json();
              const revResults: any[] = Array.isArray(revGoogleData?.results) ? revGoogleData.results : [];
              for (const r of revResults.slice(0, 6)) {
                const rc = extractComps(Array.isArray(r.address_components) ? r.address_components : []);
                if (!resolvedRoad && rc.road) {
                  resolvedRoad = rc.road;
                  street = rc.road;
                }
                if (rc.num && (rc.road || resolvedRoad)) {
                  const addrStr = `${rc.num} ${rc.road || resolvedRoad}, ${rc.town || district}, ${(rc.pc || formattedPostcode).toUpperCase()}`;
                  if (!resolvedPrimaryAddress) resolvedPrimaryAddress = addrStr;
                  googleAddresses.push(addrStr);
                }
              }
            }
          }

          // Query Google Places Text Search & Nearby Search for real premises/buildings at this postcode
          const collectGooglePlaces = (results: any[]) => {
            for (const place of results) {
              const rawAddr = (place.formatted_address || place.vicinity || '').replace(/,\s*(UK|United Kingdom)$/i, '').trim();
              const name = (place.name || '').trim();
              if (!rawAddr) continue;
              const withPostcode = rawAddr.toUpperCase().includes(formattedPostcode.toUpperCase())
                ? rawAddr
                : `${rawAddr}, ${formattedPostcode}`;
              const label = name && !withPostcode.toLowerCase().startsWith(name.toLowerCase())
                ? `${name}, ${withPostcode}`
                : withPostcode;
              const types: string[] = Array.isArray(place.types) ? place.types : [];
              const isCommercial = types.some((t) =>
                ['store', 'establishment', 'point_of_interest', 'restaurant', 'cafe', 'bank', 'finance', 'lodging', 'food'].includes(t)
              );
              if (isCommercial) {
                googleBusinessAddresses.push(label);
              } else {
                googleAddresses.push(label);
              }
            }
          };

          const [textRes, nearbyRes] = await Promise.all([
            fetch(`https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(`${formattedPostcode} ${resolvedRoad || ''} UK`)}&location=${latitude},${longitude}&radius=120&key=${encodeURIComponent(googleMapsKey)}`),
            fetch(`https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${latitude},${longitude}&radius=100&key=${encodeURIComponent(googleMapsKey)}`)
          ]);

          if (textRes.ok) {
            const textData: any = await textRes.json();
            if (textData?.status === 'OK' && Array.isArray(textData.results)) {
              collectGooglePlaces(textData.results.slice(0, 15));
            }
          }
          if (nearbyRes.ok) {
            const nearbyData: any = await nearbyRes.json();
            if (nearbyData?.status === 'OK' && Array.isArray(nearbyData.results)) {
              collectGooglePlaces(nearbyData.results.slice(0, 15));
            }
          }
        }
      }
    } catch (e) {
      console.warn('[Postcode Lookup] Google Maps lookup error, falling back:', e);
    }
  }

  // 1. Query postcodes.io (primary fallback or UK metadata enrichment)
  if (!hasCoords || locationSource !== 'google_maps') {
    try {
      const pcRes = await fetch(`https://api.postcodes.io/postcodes/${clean}`);
      if (pcRes.ok) {
        const pcData: any = await pcRes.json();
        if (pcData.result) {
          district = pcData.result.admin_district || district;
          region = pcData.result.region || region;
          ward = pcData.result.admin_ward || ward;
          country = pcData.result.country || country;
          if (typeof pcData.result.latitude === 'number' && typeof pcData.result.longitude === 'number') {
            latitude = pcData.result.latitude;
            longitude = pcData.result.longitude;
            hasCoords = true;
          }
          if (pcData.result.postcode) {
            formattedPostcode = pcData.result.postcode;
          }
        }
      } else {
        const outcode = clean.slice(0, clean.length > 3 ? clean.length - 3 : clean.length);
        const outRes = await fetch(`https://api.postcodes.io/outcodes/${outcode}`);
        if (outRes.ok) {
          const outData: any = await outRes.json();
          if (outData.result) {
            if (outData.result.admin_district && outData.result.admin_district.length > 0) {
              district = outData.result.admin_district[0];
            }
            if (outData.result.country && outData.result.country.length > 0) {
              country = outData.result.country[0];
            }
            if (typeof outData.result.latitude === 'number' && typeof outData.result.longitude === 'number') {
              latitude = outData.result.latitude;
              longitude = outData.result.longitude;
              hasCoords = true;
            }
          }
        }
      }
    } catch (e) {
      console.warn('[Postcode Lookup] postcodes.io query error:', e);
    }
  }

  // 2. Query free Photon (OpenStreetMap) + Nominatim reverse geocoding for real UK premises & street names
  if (pafAddresses.length === 0 && googleAddresses.length === 0 && googleBusinessAddresses.length === 0) {
    if (hasCoords) {
      try {
        const photonRes = await fetch(
          `https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}&radius=0.12&limit=35`,
          { headers: { 'User-Agent': 'NexGenPowerSolutions/1.0' } }
        );
        if (photonRes.ok) {
          const photonData: any = await photonRes.json();
          const features: any[] = Array.isArray(photonData?.features) ? photonData.features : [];
          const cleanNorm = clean;

          const exactMatches: any[] = [];
          const nearbyMatches: any[] = [];
          for (const feat of features) {
            const p = feat?.properties;
            if (!p) continue;
            if (p.osm_key === 'highway' || p.osm_key === 'place' || p.osm_value === 'artwork') continue;
            if (p.type !== 'house' && !p.housenumber && !['shop', 'amenity', 'office', 'building', 'tourism', 'healthcare', 'craft'].includes(p.osm_key)) {
              continue;
            }
            const pc = (p.postcode || '').replace(/\s+/g, '').toUpperCase();
            if (pc === cleanNorm) exactMatches.push(p);
            else if (p.housenumber || p.name) nearbyMatches.push(p);
          }

          const chosen = exactMatches.length > 0 ? exactMatches : nearbyMatches.slice(0, 12);
          if (chosen.length > 0) {
            locationSource = 'photon_osm';
            for (const p of chosen) {
              const roadName = (p.street || resolvedRoad || street || '').trim();
              if (!resolvedRoad && p.street) {
                resolvedRoad = p.street;
                street = p.street;
              }
              const town = (p.city || district || '').trim();
              const pc = (p.postcode || formattedPostcode).toUpperCase();
              const houseNo = (p.housenumber || '').trim();
              const name = (p.name || '').trim();
              const isCommercial = ['shop', 'amenity', 'office', 'tourism', 'healthcare', 'craft'].includes(p.osm_key);

              if (houseNo && roadName) {
                const streetAddr = `${houseNo} ${roadName}, ${town}, ${pc}`;
                osmAddresses.push(streetAddr);
                if (isCommercial && name) {
                  osmBusinessAddresses.push(`${name}, ${streetAddr}`);
                } else if (isCommercial) {
                  osmBusinessAddresses.push(streetAddr);
                }
              } else if (name && roadName) {
                const namedAddr = `${name}, ${roadName}, ${town}, ${pc}`;
                if (isCommercial) {
                  osmBusinessAddresses.push(namedAddr);
                } else {
                  osmAddresses.push(namedAddr);
                }
              }
            }
          }
        }
      } catch (e) {
        console.warn('[Postcode Lookup] Photon OSM query notice:', e);
      }
    }

    if (!resolvedRoad || (osmAddresses.length === 0 && osmBusinessAddresses.length === 0)) {
      try {
        if (hasCoords) {
          const revRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&addressdetails=1&zoom=18`,
            { headers: { 'User-Agent': 'NexGenPowerSolutions/1.0' } }
          );
          if (revRes.ok) {
            const revData: any = await revRes.json();
            const addr = revData?.address;
            if (addr) {
              const foundRoad = addr.road || addr.pedestrian || addr.footway || addr.suburb || addr.neighbourhood || '';
              const placeName = addr.building || addr.shop || addr.amenity || addr.office || revData.name || '';
              const houseNo = addr.house_number || '';
              if (foundRoad) {
                resolvedRoad = resolvedRoad || foundRoad;
                street = resolvedRoad;
                if (houseNo) {
                  resolvedPrimaryAddress = `${houseNo} ${resolvedRoad}, ${district}, ${formattedPostcode}`;
                }
                if (placeName && placeName !== formattedPostcode && placeName !== resolvedRoad) {
                  const prefix = houseNo ? `${placeName}, ${houseNo} ` : `${placeName}, `;
                  resolvedBusinessLandmark = `${prefix}${resolvedRoad}, ${district}, ${formattedPostcode}`;
                }
              }
            }
          }
        }

        if (!resolvedRoad) {
          const nomRes = await fetch(
            `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(clean)}&country=gb&format=json&addressdetails=1`,
            { headers: { 'User-Agent': 'NexGenPowerSolutions/1.0' } }
          );
          if (nomRes.ok) {
            const nomData: any = await nomRes.json();
            if (Array.isArray(nomData) && nomData.length > 0 && nomData[0].address) {
              const addr = nomData[0].address;
              resolvedRoad = addr.road || addr.suburb || addr.neighbourhood || addr.quarter || '';
              if (resolvedRoad) street = resolvedRoad;
            }
          }
        }
      } catch (e) {
        // Graceful fallback
      }
    }
  }

  if (!resolvedRoad) {
    street = ward || `${district} Road`;
  }

  // 3. Merge real resolved locations (PAF / Google Places / OpenStreetMap) without generating synthetic street numbers
  const mergedAddresses = Array.from(new Set([
    ...pafAddresses,
    ...pafBusinessAddresses,
    ...googleAddresses,
    ...googleBusinessAddresses,
    ...osmAddresses,
    ...osmBusinessAddresses,
    ...(resolvedPrimaryAddress ? [resolvedPrimaryAddress] : []),
    ...(resolvedBusinessLandmark ? [resolvedBusinessLandmark] : [])
  ]));

  const addresses = mergedAddresses;
  const businessAddresses = mergedAddresses;

  return res.json({
    success: true,
    source: locationSource,
    postcode: formattedPostcode,
    district,
    region,
    ward,
    street,
    country,
    latitude,
    longitude,
    googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`,
    addresses,
    businessAddresses
  });
}
router.get('/postcode/lookup/:postcode', lookupPostcodeAddress);

// In-memory store for generated supply contracts & Letter of Authority (LOA)
export const localContractStore = new Map<string, any>();

function normalizeJellyfishCompanyType(rawType?: string, isBusiness?: boolean): string {
  const upper = String(rawType || '').trim().toUpperCase();
  if (['LIMITED', 'LTD', 'LIMITED COMPANY', 'PRIVATE LIMITED COMPANY'].includes(upper)) return 'LIMITED';
  if (['PLC', 'PUBLIC LIMITED COMPANY'].includes(upper)) return 'PLC';
  if (['SOLE_TRADER', 'SOLE TRADER', 'INDIVIDUAL'].includes(upper)) return 'SOLE_TRADER';
  if (['PARTNERSHIP'].includes(upper)) return 'PARTNERSHIP';
  if (['LLP', 'LIMITED LIABILITY PARTNERSHIP'].includes(upper)) return 'LLP';
  if (['CHARITY', 'NON-PROFIT', 'NONPROFIT'].includes(upper)) return 'CHARITY';
  return isBusiness ? 'LIMITED' : 'OTHER';
}

/**
 * Derive the Letter of Authority (LOA) template options from the switch
 * form's `client` object — the exact same field names and defaults the
 * contract route uses. Shared by createEnergyContract and the LOA preview
 * endpoint (and the stored-LOA download fallback) so the preview and the
 * downloaded copy are the exact LOA that was sent to Medusa.
 */
function loaOptionsFromClient(client: any, user: any, customerEmail: string) {
  const signatoryName = (client?.signatoryName || `${client?.firstName || user?.firstName || ''} ${client?.lastName || user?.lastName || ''}`).trim() || 'Authorised Signatory';
  const nameParts = signatoryName.split(/\s+/).filter(Boolean);
  const contactFirstName = (client?.firstName || nameParts[0] || 'Customer').trim();
  const contactLastName = (client?.lastName || nameParts.slice(1).join(' ') || contactFirstName).trim();
  const contactTitle = (client?.title || 'Mr').trim();
  const signatoryRole = client?.signatoryRole || (client?.isBusiness ? 'Managing Director' : 'Account Holder');
  const signatureData = client?.signatureData || null;
  const signatureType = client?.signatureType || (signatureData?.startsWith('data:image') ? 'drawn' : 'typed');
  const signedAt = client?.signedAt || new Date().toISOString();
  const companyType = normalizeJellyfishCompanyType(client?.companyType || client?.businessType, Boolean(client?.isBusiness));
  // Company Registration: the company number when on file, else the
  // company type in plain words (e.g. "Sole Trader"), else blank.
  const companyRegistrationDisplay = (() => {
    if (client?.companyNumber) return String(client.companyNumber).trim();
    if (!client?.isBusiness) return '';
    const typeLabels: Record<string, string> = {
      SOLE_TRADER: 'Sole Trader',
      LIMITED: 'Limited Company',
      PLC: 'Public Limited Company',
      PARTNERSHIP: 'Partnership',
      LLP: 'Limited Liability Partnership',
      CHARITY: 'Charity'
    };
    return typeLabels[companyType] || '';
  })();
  return {
    customerName: `${contactTitle} ${contactFirstName} ${contactLastName}`.trim(),
    businessName: (client?.businessName || '').trim(),
    address: [client?.address, client?.postcode].filter(Boolean).join(', '),
    email: customerEmail,
    companyRegistration: companyRegistrationDisplay,
    telephone: (client?.phone || '').trim(),
    agentName: 'NexGen Power Solutions Ltd',
    agentTelephone: '',
    signatureData,
    signatureType,
    signatoryName,
    signatoryRole,
    signedAt
  };
}

export async function createEnergyContract(req: AuthRequest, res: Response) {
  const {
    comparisonId,
    searchId,
    dealId,
    supplierName,
    planName,
    costMonthly,
    costAnnual,
    savingAnnual,
    client,
    directDebit,
    rawProduct,
    loaPdfBase64,
    contractPdfBase64
  } = req.body;

  try {
    const customerEmail = (client?.email || req.user?.email || '').trim();
    if (!customerEmail || !customerEmail.includes('@')) {
      return res.status(400).json({ error: 'Valid customer email address is required for contract and Letter of Authority (LOA) delivery.' });
    }

    const signatoryName = (client?.signatoryName || `${client?.firstName || (req.user as any)?.firstName || ''} ${client?.lastName || (req.user as any)?.lastName || ''}`).trim() || 'Authorised Signatory';
    const nameParts = signatoryName.split(/\s+/).filter(Boolean);
    const contactFirstName = (client?.firstName || nameParts[0] || 'Customer').trim();
    const contactLastName = (client?.lastName || nameParts.slice(1).join(' ') || contactFirstName).trim();
    const contactTitle = (client?.title || 'Mr').trim();
    const signatoryRole = client?.signatoryRole || (client?.isBusiness ? 'Managing Director' : 'Account Holder');
    const signatureData = client?.signatureData || null;
    const signatureType = client?.signatureType || (signatureData?.startsWith('data:image') ? 'drawn' : 'typed');
    const signedAt = client?.signedAt || new Date().toISOString();
    const loaAgreed = client?.loaAgreed !== false;
    const termsAgreed = client?.termsAgreed !== false;

    const energy: 'electricity' | 'gas' = req.body.energy === 'electricity' ? 'electricity' : 'gas';
    const termMonths = Number(req.body.contractLength || rawProduct?.term || 12);
    const resolvedMpxn = String(req.body.mpxn || req.body.mpan || req.body.mprn || '').replace(/\D/g, '');
    const estimatedUsage = Math.max(1, Math.round(Number(req.body.estimatedAnnualUsage || (energy === 'electricity' ? 2900 : 11500))));
    const upliftTier = calculateVolumeUplift(estimatedUsage, energy);
    const commissionPerUnit = (req.body.commissionPerUnit !== undefined && req.body.commissionPerUnit !== null && !Number.isNaN(Number(req.body.commissionPerUnit)))
      ? Number(req.body.commissionPerUnit)
      : upliftTier.ratePence;
    const standingUplift = (req.body.standingUplift !== undefined && req.body.standingUplift !== null && !Number.isNaN(Number(req.body.standingUplift)))
      ? Number(req.body.standingUplift)
      : 0;
    const annualCostNum = parseFloat(Number(costAnnual ?? rawProduct?.costs?.annualCost ?? 0).toFixed(2));
    const contractCostNum = parseFloat((annualCostNum * (termMonths / 12)).toFixed(2));
    const defaultStart = new Date();
    defaultStart.setDate(defaultStart.getDate() + 7);
    const startDate = req.body.startDate || defaultStart.toISOString().split('T')[0];
    const companyName = (client?.businessName || `${signatoryName} Residence`).trim();
    const companyType = normalizeJellyfishCompanyType(client?.companyType || client?.businessType, Boolean(client?.isBusiness));

    const cleanSortCode = String(directDebit?.sortCode || '').replace(/\D/g, '');
    const cleanAccountNo = String(directDebit?.accountNumber || '').replace(/\D/g, '');
    const bankAccountName = String(directDebit?.accountName || companyName).trim();
    const hasBankInput = Boolean(cleanSortCode || cleanAccountNo);

    if (hasBankInput && (cleanSortCode.length !== 6 || cleanAccountNo.length !== 8)) {
      return res.status(400).json({ error: 'Direct Debit Sort Code must be 6 digits and Account Number must be 8 digits.' });
    }

    // Build the LOA PDF from the proven manual LOA template (or use a
    // user-uploaded PDF if provided). The LOA is partner-supplied, so it
    // is sent to Medusa at creation. The contract summary PDF below is
    // kept ONLY as the customer's local copy (stored on the contract
    // record) — it is NOT uploaded to Medusa as the signed contract. The
    // official contract pad is generated by Medusa and signed by the
    // customer via e-sign (step 3).
    const generatedLoaBase64 =
      typeof loaPdfBase64 === 'string' && loaPdfBase64.trim()
        ? loaPdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim()
        : await jellyfishService.buildTemplateLoaPdfBase64(
            loaOptionsFromClient(client, req.user, customerEmail)
          );

    const generatedContractBase64 =
      typeof contractPdfBase64 === 'string' && contractPdfBase64.trim()
        ? contractPdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim()
        : await jellyfishService.buildSignedDocumentPdfBase64({
            title: 'SIGNED ENERGY SUPPLY CONTRACT',
            subtitle: 'NexGen Power Solutions Ltd',
            sections: [
              {
                heading: 'Contract Summary',
                lines: [
                  `Date Executed: ${signedAt} | Contract Start Date: ${startDate}`,
                  `Supplier: ${supplierName || 'Jellyfish Energy'} | Tariff: ${planName || 'Fixed Energy Tariff'}`,
                  `Contract Term: ${termMonths} Months | Fuel: ${energy.toUpperCase()}`,
                  `Estimated Usage: ${estimatedUsage.toLocaleString()} kWh/yr | Meter: ${resolvedMpxn || 'N/A'}`,
                  `Monthly Cost: GBP ${Number(costMonthly || 0).toFixed(2)} | Annual Cost: GBP ${annualCostNum.toFixed(2)}`,
                  `Total Contract Value (${termMonths}M): GBP ${contractCostNum.toFixed(2)}`
                ]
              },
              {
                heading: 'Customer Details',
                lines: [
                  `Company / Customer: ${companyName} (${companyType})`,
                  ...(client?.companyNumber ? [`Company Reg No: ${client.companyNumber}`] : []),
                  `Supply Address: ${client?.address || ''}, ${client?.postcode || ''}`,
                  `Primary Contact: ${contactTitle} ${contactFirstName} ${contactLastName} (${signatoryRole})`,
                  `Email: ${customerEmail} | Phone: ${client?.phone || 'N/A'}`,
                  ...(hasBankInput ? [`Direct Debit: ${bankAccountName} | Sort: ${cleanSortCode} | Acc: ${cleanAccountNo}`] : []),
                  `LOA Agreed: ${loaAgreed ? 'Yes' : 'No'} | Terms Agreed: ${termsAgreed ? 'Yes' : 'No'}`
                ]
              }
            ],
            signatureData,
            signatureType,
            signatoryName,
            signatoryRole,
            companyName,
            signedAt
          });

    let jellyfishContractId: string | number | null = null;
    let jellyfishReference: string | null = null;
    let jellyfishStage: string | null = null;
    let jellyfishCommission: number | string | null = null;
    let documentUploaded = false; // Kept for response compatibility only — our summary PDF is no longer uploaded to Medusa as the signed contract (see step 3).
    let jellyfishError: string | null = null;
    let bankWarning: string | null = null;
    let esignUrl: string | null = null;
    let esignStatus: string | null = null;
    let esignError: string | null = null;

    if (process.env.JELLYFISH_BASE_URL) {
      try {
        // Resolve full Jellyfish product object if frontend didn't pass rawProduct
        let resolvedProductObj = rawProduct;
        if (!resolvedProductObj && searchId) {
          try {
            const searchProducts = await jellyfishService.getSearchResults(searchId);
            resolvedProductObj = searchProducts.find((p: any) => String(p.id) === String(dealId)) || searchProducts[0];
          } catch {
            // Continue with available dealId fields if search lookup fails
          }
        }

        const meterPayload: any = {
          ...(energy === 'electricity'
            ? { mpan: resolvedMpxn, meterType: resolvedProductObj?.meterType || 'DAY' }
            : { mprn: resolvedMpxn, aq: estimatedUsage }),
          eac: estimatedUsage,
          overrideUsage: false,
          commissionPerUnit,
          standingUplift,
          product: resolvedProductObj || { id: Number(dealId), name: planName, term: termMonths },
          productId: Number(resolvedProductObj?.id || dealId),
          term: termMonths,
          startDate,
          annualCost: annualCostNum,
          contractCost: contractCostNum
        };

        // 1. Create Dynamic Product Contract on Jellyfish (POST /dynamic-product-contracts)
        const dpcCreateResp = await jellyfishService.createDynamicContract({
          energy,
          companyName,
          term: termMonths,
          loaBase64: generatedLoaBase64,
          commissionPerUnit,
          products: [meterPayload],
          // Credit-checked company: forward the Creditsafe ID to Medusa
          // when the switch form confirmed the company and supplied one.
          // Medusa uses it for the credit-checked price and the LTD
          // pre-live payment exemption.
          ...(client?.creditCheck?.confirmed && client?.creditCheck?.creditsafeId
            ? { creditsafeId: String(client.creditCheck.creditsafeId).trim() }
            : {}),
          ...(typeof req.body.test === 'boolean' ? { test: req.body.test } : {})
        });

        jellyfishContractId = dpcCreateResp?.data?.id ?? dpcCreateResp?.id ?? null;
        jellyfishReference = dpcCreateResp?.data?.reference ?? dpcCreateResp?.reference ?? null;

        if (jellyfishContractId) {
          // 2. Attach company, contact details (POST /dynamic-product-contracts/:id)
          await jellyfishService.updateDynamicContract(jellyfishContractId, {
            companyName,
            companyType,
            ...(client?.companyNumber ? { companyRegistrationNumber: String(client.companyNumber).trim() } : {}),
            contactTitle,
            contactFirstName,
            contactLastName,
            contactPosition: signatoryRole,
            contactEmail: customerEmail,
            ...(client?.phone ? { contactPhone: String(client.phone).trim() } : {})
          });

          // 2b. Attach Direct Debit bank details if supplied (validated with UK Modulus check by Jellyfish)
          if (hasBankInput) {
            try {
              await jellyfishService.updateDynamicContract(jellyfishContractId, {
                bankAccountName,
                bankAccountNumber: cleanAccountNo,
                bankAccountSortCode: cleanSortCode
              });
            } catch (bankErr: any) {
              bankWarning = bankErr?.message || 'Bank details could not be verified by Direct Debit Modulus check.';
              console.warn('Jellyfish bank validation notice:', bankWarning);
            }
          }

          // 3. Initiate Medusa e-sign (POST /dynamic-product-contracts/:id/esign).
          // Medusa generates the official contract pad and sends it to the
          // customer via Dropbox Sign for signature. Our home-made contract
          // summary PDF is NEVER uploaded as the signed contract document —
          // suppliers reject it ("does not meet the contract pad submission
          // requirements", contract 318). E-sign failure must NOT fail the
          // submission: the contract is created and the signing link can be
          // re-issued afterwards, so we return esignUrl: null + esignError.
          try {
            const esignResp: any = await jellyfishService.initiateDynamicContractEsign(jellyfishContractId, {
              signerEmail: customerEmail,
              signerName: signatoryName,
              signerFirstName: contactFirstName,
              signerLastName: contactLastName,
              email: customerEmail,
              name: signatoryName
            });
            esignUrl = esignResp?.esignUrl || esignResp?.url || esignResp?.data?.esignUrl || esignResp?.data?.url || null;
            esignStatus = esignResp?.status || esignResp?.data?.status || 'awaiting_signature';
          } catch (esignErr: any) {
            esignError = esignErr?.message || 'E-sign could not be initiated.';
            console.warn('Jellyfish e-sign initiation notice:', esignError);
          }

          // 4. Fetch latest Jellyfish stage & commission
          try {
            const latest = await jellyfishService.getDynamicContract(jellyfishContractId);
            jellyfishStage = latest?.data?.stage || null;
            jellyfishCommission = latest?.data?.averageCommission ?? commissionPerUnit;
          } catch {
            jellyfishStage = esignUrl ? 'AWAITING_SIGNATURE' : 'INFORMATION_REQUIRED';
            jellyfishCommission = commissionPerUnit;
          }
        }
      } catch (err: any) {
        jellyfishError = err.message || 'Jellyfish dynamic contract submission failed';
        console.warn('Jellyfish dynamic contract API notice:', jellyfishError);
      }
    }

    const jellyfishRegistered = Boolean(jellyfishContractId);
    const contractId = jellyfishContractId ? String(jellyfishContractId) : `NXG-CONT-${Date.now().toString().slice(-6)}`;

    // Complete contract record including digital signature, email & regulatory declarations
    const contractData = {
      id: contractId,
      reference: jellyfishReference || contractId,
      jellyfishStage,
      documentUploaded,
      commissionPerUnit,
      averageCommission: jellyfishCommission ?? commissionPerUnit,
      comparisonId,
      searchId,
      dealId,
      contractLength: termMonths,
      startDate,
      mpxn: resolvedMpxn || null,
      energy,
      supplierName: supplierName || 'Jellyfish Energy',
      planName: planName || 'Fixed Energy Tariff',
      costMonthly: parseFloat(Number(costMonthly || 0).toFixed(2)),
      costAnnual: annualCostNum,
      contractCost: contractCostNum,
      savingAnnual: parseFloat(Number(savingAnnual || 0).toFixed(2)),
      pdfBase64: generatedContractBase64,
      // The exact LOA PDF sent to Medusa at creation — downloadable via
      // GET /energy/jellyfish/contract/:id/loa so the customer/Muhammad can
      // see precisely what went out.
      loaBase64: generatedLoaBase64,
      customer: {
        email: customerEmail,
        phone: client?.phone || '',
        address: client?.address || '',
        postcode: client?.postcode || '',
        isBusiness: !!client?.isBusiness,
        businessName: client?.businessName || null,
        businessType: companyType,
        companyNumber: client?.companyNumber || null,
        // Credit check confirmation from the switch form (Companies House
        // lookup + "Is this your company?" — see POST
        // /energy/jellyfish/credit-check). Kept on the contract record so
        // the admin/success screen can show the company was verified.
        creditCheck: client?.creditCheck?.confirmed
          ? {
              confirmed: true,
              source: 'companies-house',
              companyNumber: String(client.creditCheck.companyNumber || client?.companyNumber || '').trim(),
              companyName: client.creditCheck.companyName || null,
              companyStatus: client.creditCheck.companyStatus || null,
              checkedAt: client.creditCheck.checkedAt || null,
              ...(client.creditCheck.creditsafeId ? { creditsafeId: String(client.creditCheck.creditsafeId).trim() } : {})
            }
          : null,
        vatNumber: client?.vatNumber || null,
        contactTitle,
        contactFirstName,
        contactLastName,
        signatoryName,
        signatoryRole,
        signatureData,
        signatureType,
        signedAt,
        loaAgreed,
        termsAgreed,
        directDebitProvided: hasBankInput,
        volumeTier: client?.volumeTier || null
      },
      status: jellyfishStage || (esignUrl ? 'awaiting_signature' : 'confirmed_and_signed'),
      regulatoryCompliance: {
        loaVersion: '2026.1-UK-Ofgem',
        loaStatus: 'Letter of Authority Executed',
        ofgemConfidenceCodeAccredited: true,
        coolingOffPeriodDays: client?.isBusiness ? 0 : 14,
        coolingOffNotice: client?.isBusiness 
          ? 'Business energy agreements are legally binding upon execution. No statutory cooling-off applies for commercial premises.' 
          : '14-day statutory domestic cooling off period applies.'
      },
      createdAt: new Date().toISOString()
    };

    // Update Comparison record with contract details asynchronously
    const compId = comparisonId;
    if (compId && typeof compId === 'number') {
      Comparison.findByPk(compId).then(comp => {
        if (comp) {
          const currentResults = comp.results || {};
          currentResults.contract = {
            id: contractData.id,
            reference: contractData.reference,
            jellyfishStage: contractData.jellyfishStage,
            documentUploaded: contractData.documentUploaded,
            supplierName: contractData.supplierName,
            planName: contractData.planName,
            contractLength: contractData.contractLength,
            costMonthly: contractData.costMonthly,
            costAnnual: contractData.costAnnual,
            savingAnnual: contractData.savingAnnual,
            createdAt: contractData.createdAt
          };
          comp.results = currentResults;
          comp.save().catch(e => console.warn('Comp save note:', e.message));
        }
      }).catch(cErr => console.warn('Comparison contract update notice:', cErr.message));
    }

    // Link deal in user's account asynchronously
    const targetUserId = req.user ? req.user.id : null;
    if (targetUserId) {
      SavedDeal.create({
        userId: targetUserId,
        comparisonId: typeof compId === 'number' ? compId : 1,
        category: 'energy',
        supplierName: supplierName || 'Jellyfish Energy',
        planName: planName || 'Fixed Energy Tariff',
        costMonthly: Number(costMonthly || 0),
        costAnnual: annualCostNum,
        savingAnnual: Number(savingAnnual || 0),
        status: 'switching'
      }).catch(dealErr => console.warn('Saved deal record notice:', dealErr.message));
    }

    // Store locally for instant document and PDF generation
    localContractStore.set(String(contractId), contractData);

    return res.json({
      success: true,
      contractId,
      reference: jellyfishReference || contractId,
      jellyfishRegistered,
      jellyfishContractId,
      jellyfishReference,
      jellyfishStage,
      commissionPerUnit,
      averageCommission: jellyfishCommission ?? commissionPerUnit,
      documentUploaded,
      esignUrl,
      esignStatus,
      esignError,
      bankWarning,
      jellyfishError,
      email: customerEmail,
      contract: {
        id: contractData.id,
        reference: contractData.reference,
        jellyfishStage: contractData.jellyfishStage,
        documentUploaded: contractData.documentUploaded,
        esignUrl,
        esignStatus,
        esignError,
        supplierName: contractData.supplierName,
        planName: contractData.planName,
        contractLength: contractData.contractLength,
        costMonthly: contractData.costMonthly,
        costAnnual: contractData.costAnnual,
        savingAnnual: contractData.savingAnnual
      }
    });
  } catch (error: any) {
    console.error('Error creating energy contract:', error);
    return res.status(500).json({ error: error.message || 'Failed to create energy switch contract' });
  }
}
router.post('/energy/jellyfish/contract', optionalAuth, createEnergyContract);

export async function initiateContractEsign(req: Request, res: Response) {
  const { id } = req.params;
  const signerData = req.body;
  try {
    let esignResp: any = null;
    if (process.env.JELLYFISH_BASE_URL) {
      // Energy contracts created here are dynamic product contracts, so
      // initiate e-sign on the dynamic endpoint first; fall back to the
      // legacy contracts endpoint for older contract ids.
      try {
        esignResp = await jellyfishService.initiateDynamicContractEsign(id, signerData);
      } catch (dynamicErr: any) {
        console.warn('Jellyfish dynamic esign API call:', dynamicErr.message);
        try {
          esignResp = await jellyfishService.initiateEsign(id, signerData);
        } catch (err: any) {
          console.warn('Jellyfish esign API call:', err.message);
        }
      }
    }

    return res.json({
      success: true,
      contractId: id,
      esignUrl: esignResp?.esignUrl || esignResp?.url || esignResp?.data?.esignUrl || esignResp?.data?.url || null,
      status: esignResp?.status || esignResp?.data?.status || 'awaiting_signature'
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to initiate e-sign' });
  }
}
router.post('/energy/jellyfish/contract/:id/esign', optionalAuth, initiateContractEsign);

export async function getContractEsignStatus(req: Request, res: Response) {
  const { id } = req.params;
  try {
    let statusResp: any = null;
    if (process.env.JELLYFISH_BASE_URL) {
      // Dynamic product contracts first, legacy contracts as fallback.
      try {
        statusResp = await jellyfishService.getDynamicContractEsignStatus(id);
      } catch {
        try {
          statusResp = await jellyfishService.getEsignStatus(id);
        } catch {
          // Fall through to the honest default below.
        }
      }
    }

    // Default is 'awaiting_signature' — never report 'signed' unless Medusa
    // actually says so.
    return res.json({
      contractId: id,
      status: statusResp?.status || statusResp?.data?.status || 'awaiting_signature',
      signedAt: statusResp?.signedAt || statusResp?.data?.signedAt || null
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get e-sign status' });
  }
}
router.get('/energy/jellyfish/contract/:id/esign/status', optionalAuth, getContractEsignStatus);

export async function getContractDocument(req: Request, res: Response) {
  const { id } = req.params;
  const contract = localContractStore.get(id);

  if (contract) {
    const cust = contract.customer || {};
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Energy Supply Agreement & Letter of Authority (LOA) - ${contract.id}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 40px; color: #0f172a; line-height: 1.6; }
    .header { border-bottom: 3px solid #00b050; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
    .brand { font-size: 24px; font-weight: 800; color: #0a192f; }
    .brand span { color: #00b050; }
    .title { font-size: 18px; font-weight: 700; color: #0a192f; margin-top: 4px; }
    .badge { background: #dcfce7; color: #166534; font-weight: 700; padding: 4px 12px; border-radius: 999px; font-size: 12px; }
    .card { background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 20px; }
    .card-title { font-size: 15px; font-weight: 800; color: #0a192f; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .field label { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 700; display: block; }
    .field span { font-size: 14px; font-weight: 600; color: #0f172a; }
    .sig-section { border: 2px dashed #00b050; background: #f0fdf4; border-radius: 12px; padding: 20px; text-align: center; margin-top: 24px; }
    .sig-img { max-height: 80px; max-width: 260px; margin: 12px auto; display: block; }
    .sig-typed { font-family: 'Caveat', cursive, 'Brush Script MT', 'Segoe Script'; font-size: 32px; color: #1e3a8a; margin: 12px 0; }
    .footer { margin-top: 36px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; text-align: center; }
    @media print { .no-print { display: none; } body { margin: 15px; } }
  </style>
</head>
<body>
  <div class="no-print" style="text-align: right; margin-bottom: 20px;">
    <button onclick="window.print()" style="background: #00b050; color: white; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 700; cursor: pointer;">
      Print / Save Contract (PDF)
    </button>
  </div>

  <div class="header">
    <div>
      <div class="brand">NexGen <span>Power Solutions</span></div>
      <div class="title">Letter of Authority (LOA) & Energy Supply Execution Certificate</div>
    </div>
    <div style="text-align: right;">
      <span class="badge">Official Executed Contract</span>
      <div style="font-size: 12px; color: #64748b; margin-top: 6px;">Ref: <strong>${contract.id}</strong></div>
    </div>
  </div>

  <div class="card">
    <div class="card-title">1. Energy Supply Agreement Details</div>
    <div class="grid">
      <div class="field"><label>Registered Supplier</label><span>${contract.supplierName || 'Octopus Energy for Business'}</span></div>
      <div class="field"><label>Tariff Plan</label><span>${contract.planName || 'Commercial Fixed Tariff'}</span></div>
      <div class="field"><label>Supply Address</label><span>${cust.address || 'Supply Address'}, ${cust.postcode || ''}</span></div>
      <div class="field"><label>Contract Pricing</label><span>£${contract.costMonthly}/month (Est. £${contract.costAnnual}/year)</span></div>
      <div class="field"><label>Customer Email</label><span>${cust.email}</span></div>
      <div class="field"><label>Customer Phone</label><span>${cust.phone || 'N/A'}</span></div>
    </div>
  </div>

  <div class="card">
    <div class="card-title">2. Letter of Authority (LOA) Terms</div>
    <p style="font-size: 13px; margin: 0 0 10px;">
      The Customer hereby grants explicit authority to <strong>NexGen Power Solutions Ltd</strong> to act as their designated Third Party Intermediary (TPI) to:
    </p>
    <ul style="font-size: 12.5px; padding-left: 20px; margin: 0 0 10px;">
      <li>Liaise with the incumbent utility supplier and new supplier (<strong>${contract.supplierName}</strong>) to execute this energy transfer.</li>
      <li>Access MPAN / MPRN technical meter data, historical consumption profiles, and billing records.</li>
      <li>Submit official termination notices and facilitate supply registration.</li>
    </ul>
    <p style="font-size: 11.5px; color: #64748b; margin: 0;">
      Authority valid for 12 months from execution date in compliance with Ofgem supply licence condition 21B.
    </p>
  </div>

  <div class="card">
    <div class="card-title">3. Ofgem TPI Broker Fee Disclosure</div>
    <p style="font-size: 12.5px; margin: 0;">
      Broker commissions are integrated into the supplier unit rate according to NexGen's volume tier schedule (0-10k: 3p/kWh, 10k-40k: 2p/kWh, 40k-70k: 1.5p/kWh, 70k+: 1p/kWh). No separate brokerage invoices will be charged to the customer.
    </p>
  </div>

  <div class="sig-section">
    <div style="font-size: 12px; font-weight: 700; color: #166534; text-transform: uppercase;">
      ✓ Legally Binding Electronic Signature
    </div>
    ${
      cust.signatureData && cust.signatureData.startsWith('data:image')
        ? `<img src="${cust.signatureData}" class="sig-img" alt="Digital Signature" />`
        : `<div class="sig-typed">${cust.signatoryName || 'Malik Salman'}</div>`
    }
    <div style="font-size: 14px; font-weight: 700; color: #0a192f;">${cust.signatoryName || 'Malik Salman'}</div>
    <div style="font-size: 12px; color: #64748b;">${cust.signatoryRole || 'Authorised Signatory'} ${cust.businessName ? `• ${cust.businessName}` : ''}</div>
    <div style="font-size: 11px; color: #64748b; margin-top: 6px;">
      Signed Electronically: ${new Date(cust.signedAt || contract.createdAt).toLocaleString('en-GB')} | UK Electronic Communications Act 2000
    </div>
  </div>

  <div class="footer">
    NexGen Power Solutions Ltd • Registered in England & Wales • Ofgem Accredited Energy Intermediary
  </div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(html);
  }

  // Fallback to Jellyfish live service
  try {
    const docResp = await jellyfishService.getContractDocument(id);
    const contentType = docResp.headers?.get('content-type') || 'application/pdf';
    res.setHeader('Content-Type', contentType);
    const buffer = Buffer.from(await docResp.arrayBuffer());
    return res.send(buffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch contract document' });
  }
}
router.get('/energy/jellyfish/contract/:id/document', optionalAuth, getContractDocument);

/**
 * Download the exact LOA PDF that was sent to Medusa with this contract.
 * Serves the stored copy (the base64 generated at creation). If the
 * contract is in the store but predates LOA storage, the LOA is
 * regenerated from the stored customer record — same inputs, same
 * builder, so it is identical to what was sent. The store is in-memory,
 * so contracts created before the last backend restart are gone and
 * return 404 with a clear message.
 */
export async function getContractLoa(req: Request, res: Response) {
  const { id } = req.params;
  const contract = localContractStore.get(id);

  if (!contract) {
    return res.status(404).json({ error: 'LOA is only available for contracts created since the last backend restart. This contract is not in the current session.' });
  }

  try {
    let loaBase64: string | null = contract.loaBase64 || null;
    if (!loaBase64) {
      const cust = contract.customer || {};
      const clientLike = {
        title: cust.contactTitle,
        firstName: cust.contactFirstName,
        lastName: cust.contactLastName,
        email: cust.email,
        phone: cust.phone,
        address: cust.address,
        postcode: cust.postcode,
        isBusiness: cust.isBusiness,
        businessName: cust.businessName,
        businessType: cust.businessType,
        companyType: cust.businessType,
        companyNumber: cust.companyNumber,
        signatoryName: cust.signatoryName,
        signatoryRole: cust.signatoryRole,
        signatureData: cust.signatureData,
        signatureType: cust.signatureType,
        signedAt: cust.signedAt
      };
      loaBase64 = await jellyfishService.buildTemplateLoaPdfBase64(
        loaOptionsFromClient(clientLike, null, cust.email || '')
      );
    }
    const buf = Buffer.from(loaBase64, 'base64');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="LOA-${id}.pdf"`);
    res.setHeader('Content-Length', String(buf.length));
    return res.send(buf);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch LOA' });
  }
}
router.get('/energy/jellyfish/contract/:id/loa', optionalAuth, getContractLoa);

/**
 * Preview the LOA before submitting: builds the exact LOA PDF from the
 * switch form's `client` object (same fields and defaults as the contract
 * route) and returns it as an inline PDF. Creates no contract and calls
 * no Medusa endpoint. Missing fields render blank, exactly like the
 * real flow.
 */
export async function previewLoa(req: AuthRequest, res: Response) {
  try {
    const client = req.body?.client || {};
    const customerEmail = (client?.email || (req.user as any)?.email || '').trim();
    const loaBase64 = await jellyfishService.buildTemplateLoaPdfBase64(
      loaOptionsFromClient(client, req.user, customerEmail)
    );
    const buf = Buffer.from(loaBase64, 'base64');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="LOA-preview.pdf"');
    res.setHeader('Content-Length', String(buf.length));
    return res.send(buf);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to generate LOA preview' });
  }
}
router.post('/energy/jellyfish/loa/preview', optionalAuth, previewLoa);

/**
 * Credit check — company verification step for business switches.
 * POST /energy/jellyfish/credit-check { companyNumber }
 *
 * Medusa has NO standalone credit-check endpoint (verified against the
 * full partner docs, 2026-12-07). Credit data in Medusa flows through
 * Creditsafe fields (riskScore / creditBand / creditsafeId) and the
 * supplier runs its own check when a contract is submitted with a
 * companyRegistrationNumber. This endpoint does the part we CAN run
 * ourselves: it looks the company up at Companies House (the official
 * UK registry) and returns the registered name, office address, status
 * and incorporation date, so the switch form can ask "Is this your
 * company?" before anything goes to Medusa. Passing that check is what
 * lets LTDs skip the one-month pre-live upfront payment and get the
 * better credit-checked price from the supplier.
 *
 * Creates no contract and calls no Medusa endpoint. The check is
 * optional in the switch flow — a missing Companies House key returns
 * a clear 503 instead of blocking the switch.
 */
export async function creditCheckCompany(req: AuthRequest, res: Response) {
  try {
    const company = await lookupCompany(req.body?.companyNumber);
    return res.json({
      company,
      creditCheck: {
        source: 'companies-house',
        status: company.companyStatus,
        // Only an active company can pass the check.
        passed: company.companyStatus === 'active',
        checkedAt: new Date().toISOString()
      }
    });
  } catch (err: any) {
    if (err instanceof CompaniesHouseError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    return res.status(502).json({ error: err?.message || 'Credit check failed. Please try again.' });
  }
}
router.post('/energy/jellyfish/credit-check', optionalAuth, creditCheckCompany);


// ==================== 6. COMPLETE JELLYFISH MEDUSA API WRAPPERS ====================
// Exactly matching the Postman endpoints from the user's screenshots

// --- JELLYFISH AUTHENTICATION ---
export async function handleJellyfishAuth(_req: Request, res: Response) {
  try {
    const token = await jellyfishService.authenticate(true);
    return res.json({ success: true, token });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Jellyfish authentication failed' });
  }
}
router.post('/jellyfish/auth', handleJellyfishAuth);

export async function handleJellyfishAuthCheck(_req: Request, res: Response) {
  try {
    const isValid = await jellyfishService.checkAuth();
    return res.json({ valid: isValid });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Check auth failed' });
  }
}
router.get('/jellyfish/auth/check', handleJellyfishAuthCheck);

// --- SEARCHES ---
export async function handleJellyfishCreateSearch(req: Request, res: Response) {
  try {
    const result = await jellyfishService.createSearch(req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create search' });
  }
}
router.post('/jellyfish/searches', handleJellyfishCreateSearch);

export async function handleJellyfishListSearches(_req: Request, res: Response) {
  try {
    const list = await jellyfishService.listSearches();
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list searches' });
  }
}
router.get('/jellyfish/searches', handleJellyfishListSearches);

export async function handleJellyfishGetSearch(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getSearchResults(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get search' });
  }
}
router.get('/jellyfish/searches/:id', handleJellyfishGetSearch);

export async function handleJellyfishDeleteSearch(req: Request, res: Response) {
  try {
    const result = await jellyfishService.deleteSearch(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to delete search' });
  }
}
router.delete('/jellyfish/searches/:id', handleJellyfishDeleteSearch);

// --- BULK SEARCHES ---
export async function handleJellyfishCreateBulkSearch(req: Request, res: Response) {
  try {
    const result = await jellyfishService.createBulkSearch(req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create bulk search' });
  }
}
router.post('/jellyfish/bulk-searches', handleJellyfishCreateBulkSearch);

export async function handleJellyfishListBulkSearches(_req: Request, res: Response) {
  try {
    const list = await jellyfishService.listBulkSearches();
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list bulk searches' });
  }
}
router.get('/jellyfish/bulk-searches', handleJellyfishListBulkSearches);

export async function handleJellyfishGetBulkSearch(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getBulkSearch(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get bulk search' });
  }
}
router.get('/jellyfish/bulk-searches/:id', handleJellyfishGetBulkSearch);

export async function handleJellyfishRefreshBulkSearch(req: Request, res: Response) {
  try {
    const result = await jellyfishService.refreshBulkSearch(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to refresh bulk search' });
  }
}
router.post('/jellyfish/bulk-searches/:id/refresh', handleJellyfishRefreshBulkSearch);

export async function handleJellyfishDeleteBulkSearch(req: Request, res: Response) {
  try {
    const result = await jellyfishService.deleteBulkSearch(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to delete bulk search' });
  }
}
router.delete('/jellyfish/bulk-searches/:id', handleJellyfishDeleteBulkSearch);

// --- CONTRACTS ---
export async function handleJellyfishListContracts(req: Request, res: Response) {
  try {
    const stage = typeof req.query.stage === 'string' && req.query.stage.trim() ? req.query.stage.trim() : 'Pending';
    const list = await jellyfishService.getContracts(stage);
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list contracts' });
  }
}
router.get('/jellyfish/contracts', handleJellyfishListContracts);

export async function handleJellyfishCreateContract(req: Request, res: Response) {
  try {
    const result = await jellyfishService.createContract(req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create contract' });
  }
}
router.post('/jellyfish/contracts', handleJellyfishCreateContract);

export async function handleJellyfishGetContract(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getContract(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get contract' });
  }
}
router.get('/jellyfish/contracts/:id', handleJellyfishGetContract);

export async function handleJellyfishUpdateContract(req: Request, res: Response) {
  try {
    const result = await jellyfishService.updateContract(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update contract' });
  }
}
router.post('/jellyfish/contracts/:id', handleJellyfishUpdateContract);

export async function handleJellyfishSelectedProduct(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getSelectedProduct(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get selected product' });
  }
}
router.get('/jellyfish/contracts/:id/selected-product', handleJellyfishSelectedProduct);

export async function handleJellyfishOnboardingNotes(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getOnboardingNotes(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get onboarding notes' });
  }
}
router.get('/jellyfish/contracts/:id/onboarding-notes', handleJellyfishOnboardingNotes);

export async function handleJellyfishContractClient(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getContractClient(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get client' });
  }
}
router.get('/jellyfish/contracts/:id/client', handleJellyfishContractClient);

export async function handleJellyfishContractEsign(req: Request, res: Response) {
  try {
    const result = await jellyfishService.initiateEsign(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to initiate esign' });
  }
}
router.post('/jellyfish/contracts/:id/esign', handleJellyfishContractEsign);

export async function handleJellyfishContractEsignStatus(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getEsignStatus(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get esign status' });
  }
}
router.get('/jellyfish/contracts/:id/esign/status', handleJellyfishContractEsignStatus);

export async function handleJellyfishGetDocument(req: Request, res: Response) {
  try {
    const docResp = await jellyfishService.getContractDocument(req.params.id);
    const contentType = docResp.headers?.get('content-type') || 'application/pdf';
    res.setHeader('Content-Type', contentType);
    const buffer = Buffer.from(await docResp.arrayBuffer());
    return res.send(buffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get document' });
  }
}
router.get('/jellyfish/contracts/:id/document', handleJellyfishGetDocument);

export async function handleJellyfishUploadDocument(req: Request, res: Response) {
  try {
    const result = await jellyfishService.uploadContractDocument(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to upload document' });
  }
}
router.post('/jellyfish/contracts/:id/document', handleJellyfishUploadDocument);

// --- RENEWAL CONTRACTS ---
export async function handleJellyfishListRenewalContracts(_req: Request, res: Response) {
  try {
    const list = await jellyfishService.getRenewalContracts();
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list renewal contracts' });
  }
}
router.get('/jellyfish/renewal-contracts', handleJellyfishListRenewalContracts);

export async function handleJellyfishCreateRenewalContract(req: Request, res: Response) {
  try {
    const result = await jellyfishService.createRenewalContract(req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create renewal contract' });
  }
}
router.post('/jellyfish/renewal-contracts', handleJellyfishCreateRenewalContract);

export async function handleJellyfishGetRenewalContract(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getRenewalContract(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get renewal contract' });
  }
}
router.get('/jellyfish/renewal-contracts/:id', handleJellyfishGetRenewalContract);

export async function handleJellyfishUpdateRenewalContract(req: Request, res: Response) {
  try {
    const result = await jellyfishService.updateRenewalContract(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update renewal contract' });
  }
}
router.post('/jellyfish/renewal-contracts/:id', handleJellyfishUpdateRenewalContract);

export async function handleJellyfishRenewalSelectedProduct(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getRenewalSelectedProduct(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get renewal product' });
  }
}
router.get('/jellyfish/renewal-contracts/:id/selected-product', handleJellyfishRenewalSelectedProduct);

export async function handleJellyfishRenewalEsign(req: Request, res: Response) {
  try {
    const result = await jellyfishService.initiateRenewalEsign(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to initiate renewal esign' });
  }
}
router.post('/jellyfish/renewal-contracts/:id/esign', handleJellyfishRenewalEsign);

export async function handleJellyfishRenewalEsignStatus(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getRenewalEsignStatus(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get renewal esign status' });
  }
}
router.get('/jellyfish/renewal-contracts/:id/esign/status', handleJellyfishRenewalEsignStatus);

export async function handleJellyfishRenewalDocument(req: Request, res: Response) {
  try {
    const docResp = await jellyfishService.getRenewalContractDocument(req.params.id);
    const contentType = docResp.headers?.get('content-type') || 'application/pdf';
    res.setHeader('Content-Type', contentType);
    const buffer = Buffer.from(await docResp.arrayBuffer());
    return res.send(buffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get renewal document' });
  }
}
router.get('/jellyfish/renewal-contracts/:id/document', handleJellyfishRenewalDocument);

export async function handleJellyfishUploadRenewalDocument(req: Request, res: Response) {
  try {
    const result = await jellyfishService.uploadRenewalContractDocument(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to upload renewal document' });
  }
}
router.post('/jellyfish/renewal-contracts/:id/document', handleJellyfishUploadRenewalDocument);

// --- BULK CONTRACTS ---
export async function handleJellyfishListBulkContracts(_req: Request, res: Response) {
  try {
    const list = await jellyfishService.getBulkContracts();
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list bulk contracts' });
  }
}
router.get('/jellyfish/bulk-contracts', handleJellyfishListBulkContracts);

export async function handleJellyfishCreateBulkContract(req: Request, res: Response) {
  try {
    const result = await jellyfishService.createBulkContract(req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create bulk contract' });
  }
}
router.post('/jellyfish/bulk-contracts', handleJellyfishCreateBulkContract);

export async function handleJellyfishGetBulkContract(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getBulkContract(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get bulk contract' });
  }
}
router.get('/jellyfish/bulk-contracts/:id', handleJellyfishGetBulkContract);

export async function handleJellyfishUpdateBulkContract(req: Request, res: Response) {
  try {
    const result = await jellyfishService.updateBulkContract(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update bulk contract' });
  }
}
router.post('/jellyfish/bulk-contracts/:id', handleJellyfishUpdateBulkContract);

export async function handleJellyfishBulkContractMeters(req: Request, res: Response) {
  try {
    const result = await jellyfishService.getBulkContractMeters(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get bulk contract meters' });
  }
}
router.get('/jellyfish/bulk-contracts/:id/meters', handleJellyfishBulkContractMeters);

export async function handleJellyfishBulkContractDocument(req: Request, res: Response) {
  try {
    const docResp = await jellyfishService.getBulkContractDocument(req.params.id);
    const contentType = docResp.headers?.get('content-type') || 'application/pdf';
    res.setHeader('Content-Type', contentType);
    const buffer = Buffer.from(await docResp.arrayBuffer());
    return res.send(buffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get bulk document' });
  }
}
router.get('/jellyfish/bulk-contracts/:id/document', handleJellyfishBulkContractDocument);

export async function handleJellyfishUploadBulkDocument(req: Request, res: Response) {
  try {
    const result = await jellyfishService.uploadBulkContractDocument(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to upload bulk document' });
  }
}
router.post('/jellyfish/bulk-contracts/:id/document', handleJellyfishUploadBulkDocument);

// --- CLIENTS ---
export async function handleJellyfishListClients(_req: Request, res: Response) {
  try {
    const list = await jellyfishService.getClients();
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list clients' });
  }
}
router.get('/jellyfish/clients', handleJellyfishListClients);

export async function handleJellyfishGetClient(req: Request, res: Response) {
  try {
    const client = await jellyfishService.getClientById(req.params.id);
    return res.json(client);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get client' });
  }
}
router.get('/jellyfish/clients/:id', handleJellyfishGetClient);

export async function handleJellyfishClientBills(req: Request, res: Response) {
  try {
    const bills = await jellyfishService.getClientBills(req.params.id);
    return res.json(bills);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get client bills' });
  }
}
router.get('/jellyfish/clients/:id/bills', handleJellyfishClientBills);

export async function handleJellyfishClientBillLines(req: Request, res: Response) {
  try {
    const lines = await jellyfishService.getClientBillLines(req.params.id, req.params.bid);
    return res.json(lines);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get bill lines' });
  }
}
router.get('/jellyfish/clients/:id/bills/:bid/lines', handleJellyfishClientBillLines);

export async function handleJellyfishClientSearch(req: Request, res: Response) {
  try {
    const query = req.query.query as string | undefined;
    const result = await jellyfishService.searchClient(req.params.id, query);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to search client' });
  }
}
router.get('/jellyfish/clients/:id/search', handleJellyfishClientSearch);

// --- PAYOUTS ---
export async function handleJellyfishListPayouts(_req: Request, res: Response) {
  try {
    const payouts = await jellyfishService.getPayouts();
    return res.json(payouts);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list payouts' });
  }
}
router.get('/jellyfish/payouts', handleJellyfishListPayouts);

export async function handleJellyfishGetPayout(req: Request, res: Response) {
  try {
    const payout = await jellyfishService.getPayout(req.params.id);
    return res.json(payout);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get payout' });
  }
}
router.get('/jellyfish/payouts/:id', handleJellyfishGetPayout);

export async function handleJellyfishPayoutsOnHold(_req: Request, res: Response) {
  try {
    const list = await jellyfishService.getPayoutsOnHold();
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get on-hold payouts' });
  }
}
router.get('/jellyfish/payouts/on-hold', handleJellyfishPayoutsOnHold);

// --- REPORTS ---
export async function handleJellyfishRenewalsReport(_req: Request, res: Response) {
  try {
    const report = await jellyfishService.getRenewalsReport();
    return res.json(report);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get renewals report' });
  }
}
router.get('/jellyfish/reports/renewals', handleJellyfishRenewalsReport);

export async function handleJellyfishObjectionsReport(_req: Request, res: Response) {
  try {
    const report = await jellyfishService.getObjectionsReport();
    return res.json(report);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get objections report' });
  }
}
router.get('/jellyfish/reports/objections', handleJellyfishObjectionsReport);

export async function handleJellyfishClientRatingsReport(_req: Request, res: Response) {
  try {
    const report = await jellyfishService.getClientRatingsReport();
    return res.json(report);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get client ratings report' });
  }
}
router.get('/jellyfish/reports/client-ratings', handleJellyfishClientRatingsReport);

// --- DYNAMIC PRODUCT CONTRACTS ---
router.get('/jellyfish/dynamic-product-contracts', async (req: Request, res: Response) => {
  try {
    const stage = String(req.query.stage || 'Pending');
    const list = await jellyfishService.getDynamicContracts(stage);
    return res.json(list);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list dynamic product contracts' });
  }
});

router.post('/jellyfish/dynamic-product-contracts', async (req: Request, res: Response) => {
  try {
    const result = await jellyfishService.createDynamicContract(req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create dynamic product contract' });
  }
});

router.get('/jellyfish/dynamic-product-contracts/:id', async (req: Request, res: Response) => {
  try {
    const result = await jellyfishService.getDynamicContract(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get dynamic product contract' });
  }
});

router.post('/jellyfish/dynamic-product-contracts/:id', async (req: Request, res: Response) => {
  try {
    const result = await jellyfishService.updateDynamicContract(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update dynamic product contract' });
  }
});

router.get('/jellyfish/dynamic-product-contracts/:id/meters', async (req: Request, res: Response) => {
  try {
    const result = await jellyfishService.getDynamicContractMeters(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get dynamic contract meters' });
  }
});

router.get('/jellyfish/dynamic-product-contracts/:id/document', async (req: Request, res: Response) => {
  try {
    const docResp = await jellyfishService.getDynamicContractDocument(req.params.id);
    const contentType = docResp.headers?.get('content-type') || 'application/pdf';
    res.setHeader('Content-Type', contentType);
    const buffer = Buffer.from(await docResp.arrayBuffer());
    return res.send(buffer);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get dynamic contract document' });
  }
});

router.post('/jellyfish/dynamic-product-contracts/:id/document', async (req: Request, res: Response) => {
  try {
    const fileBase64 = String(req.body?.file || req.body?.document || '').trim();
    if (!fileBase64) {
      return res.status(400).json({ error: 'Base64 PDF file is required in "file" field.' });
    }
    const result = await jellyfishService.uploadDynamicContractDocument(req.params.id, fileBase64);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to upload dynamic contract document' });
  }
});

router.post('/jellyfish/dynamic-product-contracts/:id/esign', async (req: Request, res: Response) => {
  try {
    const result = await jellyfishService.initiateDynamicContractEsign(req.params.id, req.body);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to initiate dynamic contract esign' });
  }
});

router.get('/jellyfish/dynamic-product-contracts/:id/esign/status', async (req: Request, res: Response) => {
  try {
    const result = await jellyfishService.getDynamicContractEsignStatus(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get dynamic contract esign status' });
  }
});

router.post('/jellyfish/dynamic-product-contracts/:id/refresh-rates', async (req: Request, res: Response) => {
  try {
    const result = await jellyfishService.refreshDynamicContractRates(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to refresh dynamic contract rates' });
  }
});

router.get('/jellyfish/dynamic-product-contracts/:id/onboarding-notes', async (req: Request, res: Response) => {
  try {
    const result = await jellyfishService.getDynamicContractOnboardingNotes(req.params.id);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to get dynamic contract onboarding notes' });
  }
});

// ==================== ADMIN LEADS & SUBMISSIONS ====================

function hasValidAdminKey(req: Request): boolean {
  const configuredKey = process.env.ADMIN_KEY?.trim();
  if (!configuredKey) return false;
  const headerKey = req.headers['x-admin-key'];
  const provided = Array.isArray(headerKey) ? headerKey[0] : headerKey;
  return typeof provided === 'string' && provided.trim() === configuredKey;
}

// Admin access is the ADMIN_KEY header, or a signed-in account whose email is
// listed in ADMIN_EMAILS (comma-separated, backend env only). A normal
// customer login must never open admin leads or Change of Tenancy documents
// (photo ID / lease files), so req.user alone is not enough.
function hasAdminAccess(req: AuthRequest): boolean {
  if (hasValidAdminKey(req)) return true;
  const email = typeof req.user?.email === 'string' ? req.user.email.trim().toLowerCase() : '';
  if (!email) return false;
  const adminEmails = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return adminEmails.includes(email);
}

function formatComparisonLead(record: any) {
  const input = (record.inputData || {}) as Record<string, any>;
  const results = (record.results || {}) as Record<string, any>;
  const user = record.user || null;
  const savedDeals = Array.isArray(record.savedDeals) ? record.savedDeals : [];
  const deals = Array.isArray(results.deals) ? results.deals : [];
  const topDeal = deals.length > 0 ? deals[0] : null;
  const isCommercial = Boolean(input.isBusiness || input.customerType === 'business' || results.isBusiness);
  const fullName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '';
  // Never ship document file data in the leads list — metadata only;
  // admin downloads each file via /admin/leads/:id/documents/:index.
  const cotDocuments = Array.isArray(input.documents)
    ? input.documents.map((d: any, index: number) => ({
        index,
        kind: d?.kind || 'other',
        fileName: d?.fileName || 'document',
        mimeType: d?.mimeType || 'application/octet-stream',
        sizeBytes: d?.sizeBytes ?? null
      }))
    : [];
  const safeInputData = Array.isArray(input.documents)
    ? { ...input, documents: cotDocuments }
    : input;

  return {
    id: record.id,
    type: record.type || 'energy',
    createdAt: record.createdAt,
    customerType: isCommercial ? 'business' : 'residential',
    isBusiness: isCommercial,
    email: input.customerEmail || input.email || user?.email || null,
    userName: fullName || input.signatoryName || input.contactName || null,
    phone: input.contactPhone || input.phone || user?.phone || null,
    userId: record.userId ?? null,
    postcode: input.postcode || null,
    address: input.address || null,
    fuelType: input.fuelType || 'both',
    currentSupplier: input.currentSupplier || null,
    elecSupplier: input.elecSupplier || input.currentSupplier || null,
    gasSupplier: input.gasSupplier || input.currentSupplier || null,
    sameSupplier: input.sameSupplier ?? null,
    paymentMethod: input.paymentMethod || null,
    usageType: input.usageType || null,
    propertySize: input.propertySize || null,
    elecUsage: input.elecUsage ?? null,
    gasUsage: input.gasUsage ?? null,
    businessName: input.businessName || null,
    businessType: input.businessType || null,
    companyNumber: input.companyNumber || null,
    vatNumber: input.vatNumber || null,
    sector: input.sector || null,
    contractEndDate: input.contractEndDate || null,
    signatoryName: input.signatoryName || null,
    signatoryRole: input.signatoryRole || null,
    mpan: input.mpan || null,
    mprn: input.mprn || null,
    currentPlanName: input.currentPlanName || null,
    currentProvider: input.currentProvider || null,
    contractStatus: input.contractStatus || null,
    setupCost: input.setupCost ?? null,
    providerName: input.providerName || null,
    planName: input.planName || null,
    terminalName: input.terminalName || null,
    monthlyTurnover: input.monthlyTurnover || null,
    monthlyTurnoverValue: input.monthlyTurnoverValue ?? null,
    avgTransactionValue: input.avgTransactionValue ?? null,
    authorised: input.authorised ?? null,
    leadSource: input.leadSource || null,
    gasQuoteReason: input.notice || null,
    moveType: input.moveType || null,
    moveDate: input.moveDate || null,
    services: Array.isArray(input.services) ? input.services : null,
    elecReading: input.elecReading || null,
    gasReading: input.gasReading || null,
    broadbandProvider: input.broadbandProvider || null,
    landlordName: input.landlordName || null,
    landlordContact: input.landlordContact || null,
    cotNotes: input.notes || null,
    cotDocuments,
    baselineMonthly: results.currentPlan?.costMonthly ?? null,
    baselineAnnual: results.currentPlan?.costAnnual ?? null,
    dealsCount: deals.length,
    topDeal: topDeal
      ? {
          supplierName: topDeal.supplierName || topDeal.providerName || null,
          providerName: topDeal.providerName || topDeal.supplierName || null,
          planName: topDeal.planName,
          costMonthly: topDeal.costMonthly,
          costAnnual: topDeal.costAnnual,
          savingAnnual: topDeal.savingAnnual,
          estMonthlyCost: topDeal.estMonthlyCost ?? topDeal.costMonthly ?? null,
          speedMbps: topDeal.speedMbps ?? null,
          contractLength: topDeal.contractLength ?? null,
          rate: topDeal.rate ?? null,
          monthlyFee: topDeal.monthlyFee ?? null
        }
      : null,
    savedDeals: savedDeals.map((d: any) => ({
      id: d.id,
      supplierName: d.supplierName,
      planName: d.planName,
      costMonthly: d.costMonthly,
      costAnnual: d.costAnnual,
      savingAnnual: d.savingAnnual,
      status: d.status,
      createdAt: d.createdAt
    })),
    inputData: safeInputData
  };
}

export async function verifyAdminAccess(req: AuthRequest, res: Response) {
  const providedKey = typeof req.body?.adminKey === 'string' ? req.body.adminKey.trim() : '';
  const configuredKey = process.env.ADMIN_KEY?.trim();

  if (configuredKey && providedKey && providedKey === configuredKey) {
    return res.json({ authorized: true, mode: 'admin_key' });
  }
  if (hasValidAdminKey(req)) {
    return res.json({ authorized: true, mode: 'admin_key' });
  }
  if (hasAdminAccess(req)) {
    return res.json({ authorized: true, mode: 'admin_email', email: req.user?.email });
  }
  return res.status(401).json({
    authorized: false,
    adminKeyConfigured: Boolean(configuredKey),
    error: 'Invalid admin key. A normal customer login does not open the admin panel.'
  });
}
router.post('/admin/verify', optionalAuth, verifyAdminAccess);

export async function getAdminLeads(req: AuthRequest, res: Response) {
  const configuredKey = process.env.ADMIN_KEY?.trim();
  if (!hasAdminAccess(req)) {
    return res.status(401).json({
      error: 'Admin authentication required. Provide a valid Admin Key.',
      adminKeyConfigured: Boolean(configuredKey)
    });
  }

  let dbRows: any[] = [];
  let source: 'database' | 'memory_fallback' | 'hybrid' = 'database';

  try {
    dbRows = await Comparison.findAll({
      where: { type: ['energy', 'broadband', 'card-machine', 'gas-quote', 'change-of-tenancy'] },
      include: [
        { model: User, as: 'user', attributes: ['id', 'email', 'firstName', 'lastName', 'phone'] },
        { model: SavedDeal, as: 'savedDeals', attributes: ['id', 'supplierName', 'planName', 'costMonthly', 'costAnnual', 'savingAnnual', 'status', 'createdAt'] }
      ],
      order: [['createdAt', 'DESC']],
      limit: 200
    });
  } catch (dbErr: any) {
    console.warn('Admin leads DB query fallback:', dbErr?.message || dbErr);
    source = 'memory_fallback';
  }

  const formattedDb = dbRows.map((row) => formatComparisonLead(row.toJSON ? row.toJSON() : row));
  const dbIds = new Set(formattedDb.map((item) => String(item.id)));
  const formattedFallback = recentComparisonLeads
    .filter((item) => !dbIds.has(String(item.id)))
    .map((item) => formatComparisonLead(item));

  if (formattedFallback.length > 0 && formattedDb.length > 0) {
    source = 'hybrid';
  } else if (formattedFallback.length > 0 && formattedDb.length === 0) {
    source = 'memory_fallback';
  }

  const leads = [...formattedFallback, ...formattedDb].sort((a, b) => {
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tB - tA;
  });

  return res.json({
    source,
    total: leads.length,
    leads
  });
}
router.get('/admin/leads', optionalAuth, getAdminLeads);

// Download one document attached to a Change of Tenancy lead. Same admin
// auth as the leads list (admin key header or ADMIN_EMAILS account).
export async function downloadAdminLeadDocument(req: AuthRequest, res: Response) {
  if (!hasAdminAccess(req)) {
    return res.status(401).json({ error: 'Admin authentication required.' });
  }
  const leadId = String(req.params.id || '');
  const index = Number(req.params.index);
  if (!leadId || !Number.isInteger(index) || index < 0) {
    return res.status(400).json({ error: 'Invalid document request.' });
  }

  let inputData: Record<string, any> | null = null;
  try {
    const row: any = await Comparison.findByPk(leadId as any);
    if (row) inputData = (row.toJSON ? row.toJSON() : row).inputData || null;
  } catch {
    // fall through to the in-memory fallback below
  }
  if (!inputData) {
    const fallback = recentComparisonLeads.find((item) => String(item.id) === leadId);
    if (fallback) inputData = fallback.inputData;
  }
  const doc = inputData && Array.isArray(inputData.documents) ? inputData.documents[index] : null;
  if (!doc || (!doc.dataBase64 && !doc.publicId)) {
    return res.status(404).json({ error: 'Document not found.' });
  }
  const safeName = String(doc.fileName || 'document').replace(/[^\w.\- ]+/g, '_');
  res.setHeader('Content-Type', String(doc.mimeType || 'application/octet-stream'));
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  // Cloudinary-stored document: fetch via a signed private download URL and
  // stream it to the admin (the signed URL never reaches the browser).
  if (doc.storage === 'cloudinary' && doc.publicId) {
    const downloadUrl = cotDocumentDownloadUrl(doc);
    if (!downloadUrl) {
      return res.status(503).json({ error: 'Document storage is not configured on the server.' });
    }
    try {
      const upstream = await fetch(downloadUrl);
      if (!upstream.ok) {
        console.warn('Cloudinary COT download failed:', upstream.status);
        return res.status(502).json({ error: 'Could not fetch the document from storage.' });
      }
      const buffer = Buffer.from(await upstream.arrayBuffer());
      return res.send(buffer);
    } catch (err: any) {
      console.warn('Cloudinary COT download error:', err?.message || err);
      return res.status(502).json({ error: 'Could not fetch the document from storage.' });
    }
  }
  const buffer = Buffer.from(String(doc.dataBase64), 'base64');
  return res.send(buffer);
}
router.get('/admin/leads/:id/documents/:index', optionalAuth, downloadAdminLeadDocument);

export default router;
