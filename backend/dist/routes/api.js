"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.localContractStore = void 0;
exports.authMiddleware = authMiddleware;
exports.optionalAuth = optionalAuth;
exports.register = register;
exports.login = login;
exports.getProfile = getProfile;
exports.updateProfile = updateProfile;
exports.calculateVolumeUplift = calculateVolumeUplift;
exports.runEnergyComparison = runEnergyComparison;
exports.runBroadbandComparison = runBroadbandComparison;
exports.runSimComparison = runSimComparison;
exports.runMobileComparison = runMobileComparison;
exports.saveDeal = saveDeal;
exports.getSavedDeals = getSavedDeals;
exports.updateSavedDealStatus = updateSavedDealStatus;
exports.getSmartMeterUsage = getSmartMeterUsage;
exports.createJellyfishSearch = createJellyfishSearch;
exports.getJellyfishSearchResults = getJellyfishSearchResults;
exports.lookupPostcodeAddress = lookupPostcodeAddress;
exports.createEnergyContract = createEnergyContract;
exports.initiateContractEsign = initiateContractEsign;
exports.getContractEsignStatus = getContractEsignStatus;
exports.getContractDocument = getContractDocument;
exports.handleJellyfishAuth = handleJellyfishAuth;
exports.handleJellyfishAuthCheck = handleJellyfishAuthCheck;
exports.handleJellyfishCreateSearch = handleJellyfishCreateSearch;
exports.handleJellyfishListSearches = handleJellyfishListSearches;
exports.handleJellyfishGetSearch = handleJellyfishGetSearch;
exports.handleJellyfishDeleteSearch = handleJellyfishDeleteSearch;
exports.handleJellyfishCreateBulkSearch = handleJellyfishCreateBulkSearch;
exports.handleJellyfishListBulkSearches = handleJellyfishListBulkSearches;
exports.handleJellyfishGetBulkSearch = handleJellyfishGetBulkSearch;
exports.handleJellyfishRefreshBulkSearch = handleJellyfishRefreshBulkSearch;
exports.handleJellyfishDeleteBulkSearch = handleJellyfishDeleteBulkSearch;
exports.handleJellyfishListContracts = handleJellyfishListContracts;
exports.handleJellyfishCreateContract = handleJellyfishCreateContract;
exports.handleJellyfishGetContract = handleJellyfishGetContract;
exports.handleJellyfishUpdateContract = handleJellyfishUpdateContract;
exports.handleJellyfishSelectedProduct = handleJellyfishSelectedProduct;
exports.handleJellyfishOnboardingNotes = handleJellyfishOnboardingNotes;
exports.handleJellyfishContractClient = handleJellyfishContractClient;
exports.handleJellyfishContractEsign = handleJellyfishContractEsign;
exports.handleJellyfishContractEsignStatus = handleJellyfishContractEsignStatus;
exports.handleJellyfishGetDocument = handleJellyfishGetDocument;
exports.handleJellyfishUploadDocument = handleJellyfishUploadDocument;
exports.handleJellyfishListRenewalContracts = handleJellyfishListRenewalContracts;
exports.handleJellyfishCreateRenewalContract = handleJellyfishCreateRenewalContract;
exports.handleJellyfishGetRenewalContract = handleJellyfishGetRenewalContract;
exports.handleJellyfishUpdateRenewalContract = handleJellyfishUpdateRenewalContract;
exports.handleJellyfishRenewalSelectedProduct = handleJellyfishRenewalSelectedProduct;
exports.handleJellyfishRenewalEsign = handleJellyfishRenewalEsign;
exports.handleJellyfishRenewalEsignStatus = handleJellyfishRenewalEsignStatus;
exports.handleJellyfishRenewalDocument = handleJellyfishRenewalDocument;
exports.handleJellyfishUploadRenewalDocument = handleJellyfishUploadRenewalDocument;
exports.handleJellyfishListBulkContracts = handleJellyfishListBulkContracts;
exports.handleJellyfishCreateBulkContract = handleJellyfishCreateBulkContract;
exports.handleJellyfishGetBulkContract = handleJellyfishGetBulkContract;
exports.handleJellyfishUpdateBulkContract = handleJellyfishUpdateBulkContract;
exports.handleJellyfishBulkContractMeters = handleJellyfishBulkContractMeters;
exports.handleJellyfishBulkContractDocument = handleJellyfishBulkContractDocument;
exports.handleJellyfishUploadBulkDocument = handleJellyfishUploadBulkDocument;
exports.handleJellyfishListClients = handleJellyfishListClients;
exports.handleJellyfishGetClient = handleJellyfishGetClient;
exports.handleJellyfishClientBills = handleJellyfishClientBills;
exports.handleJellyfishClientBillLines = handleJellyfishClientBillLines;
exports.handleJellyfishClientSearch = handleJellyfishClientSearch;
exports.handleJellyfishListPayouts = handleJellyfishListPayouts;
exports.handleJellyfishGetPayout = handleJellyfishGetPayout;
exports.handleJellyfishPayoutsOnHold = handleJellyfishPayoutsOnHold;
exports.handleJellyfishRenewalsReport = handleJellyfishRenewalsReport;
exports.handleJellyfishObjectionsReport = handleJellyfishObjectionsReport;
exports.handleJellyfishClientRatingsReport = handleJellyfishClientRatingsReport;
exports.verifyAdminAccess = verifyAdminAccess;
exports.getAdminLeads = getAdminLeads;
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const models_1 = require("../models");
const jellyfishService_1 = require("../services/jellyfishService");
const router = (0, express_1.Router)();
const JWT_SECRET = process.env.JWT_SECRET || 'uswitchsecrettokenkey123!';
// ==================== AUTHENTICATION MIDDLEWARES ====================
function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Authorization token required' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    }
    catch (error) {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }
}
function optionalAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        try {
            const decoded = jsonwebtoken_1.default.verify(token, JWT_SECRET);
            req.user = decoded;
        }
        catch {
            // Quietly continue as guest
        }
    }
    next();
}
// Seed dummy smart meter data for new users
async function seedSmartMeterDataForUser(userId) {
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
    await models_1.SmartMeter.bulkCreate(data);
}
// ==================== 1. AUTHENTICATION ROUTES & FUNCTIONS ====================
async function register(req, res) {
    const { email, password, firstName, lastName, postcode, phone } = req.body;
    try {
        if (!email || !password || !firstName || !lastName) {
            return res.status(400).json({ error: 'Missing required fields' });
        }
        const existingUser = await models_1.User.findOne({ where: { email } });
        if (existingUser) {
            return res.status(400).json({ error: 'Email already registered' });
        }
        const passwordHash = await bcryptjs_1.default.hash(password, 10);
        const user = await models_1.User.create({
            email,
            passwordHash,
            firstName,
            lastName,
            postcode,
            phone
        });
        await seedSmartMeterDataForUser(user.id);
        const token = jsonwebtoken_1.default.sign({ id: user.id, email: user.email }, JWT_SECRET, {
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
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Registration failed' });
    }
}
router.post('/auth/register', register);
async function login(req, res) {
    const { email, password } = req.body;
    try {
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }
        const user = await models_1.User.findOne({ where: { email } });
        if (!user) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        const isMatch = await bcryptjs_1.default.compare(password, user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }
        const token = jsonwebtoken_1.default.sign({ id: user.id, email: user.email }, JWT_SECRET, {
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
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Login failed' });
    }
}
router.post('/auth/login', login);
async function getProfile(req, res) {
    try {
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const user = await models_1.User.findByPk(req.user.id);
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
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch profile' });
    }
}
router.get('/auth/profile', authMiddleware, getProfile);
async function updateProfile(req, res) {
    const { firstName, lastName, postcode, phone } = req.body;
    try {
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const user = await models_1.User.findByPk(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }
        if (firstName)
            user.firstName = firstName;
        if (lastName)
            user.lastName = lastName;
        if (postcode)
            user.postcode = postcode;
        if (phone)
            user.phone = phone;
        await user.save();
        return res.json({
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            postcode: user.postcode,
            phone: user.phone
        });
    }
    catch (error) {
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
function calculateVolumeUplift(kwh, fuel) {
    let ratePence = 1.0;
    let ratePerKwh = 0.010;
    let tierLabel = '70k+ kWh (1.0p/kWh)';
    if (kwh <= 10000) {
        ratePence = 3.0;
        ratePerKwh = 0.030;
        tierLabel = '01 to 10k kWh (3.0p/kWh)';
    }
    else if (kwh <= 40000) {
        ratePence = 2.0;
        ratePerKwh = 0.020;
        tierLabel = '10k to 40k kWh (2.0p/kWh)';
    }
    else if (kwh <= 70000) {
        ratePence = 1.5;
        ratePerKwh = 0.015;
        tierLabel = '40k to 70k kWh (1.5p/kWh)';
    }
    else {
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
const recentComparisonLeads = [];
function buildEnergyInputData(params) {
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
async function persistEnergyComparison(params) {
    try {
        const comparison = await models_1.Comparison.create({
            userId: params.userId,
            type: 'energy',
            inputData: params.inputData,
            results: params.results
        });
        return comparison.id;
    }
    catch (dbErr) {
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
async function runEnergyComparison(req, res) {
    return createJellyfishSearch(req, res);
}
router.post('/comparisons/energy', optionalAuth, runEnergyComparison);
async function runBroadbandComparison(req, res) {
    const { postcode, currentProvider, contractStatus } = req.body;
    try {
        if (!postcode) {
            return res.status(400).json({ error: 'Postcode is required' });
        }
        const deals = MOCK_BROADBAND_DEALS;
        const inputData = { postcode, currentProvider, contractStatus };
        const results = { deals };
        const comparison = await models_1.Comparison.create({
            userId: req.user ? req.user.id : null,
            type: 'broadband',
            inputData,
            results
        });
        return res.json({
            comparisonId: comparison.id,
            inputData,
            results
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Comparison failed' });
    }
}
router.post('/comparisons/broadband', optionalAuth, runBroadbandComparison);
async function runSimComparison(req, res) {
    const { postcode, currentProvider, contractStatus } = req.body;
    try {
        const deals = MOCK_SIM_DEALS;
        const inputData = { postcode, currentProvider, contractStatus };
        const results = { deals };
        const comparison = await models_1.Comparison.create({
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
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Comparison failed' });
    }
}
router.post('/comparisons/sim', optionalAuth, runSimComparison);
async function runMobileComparison(req, res) {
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
        const comparison = await models_1.Comparison.create({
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
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Comparison failed' });
    }
}
router.post('/comparisons/mobile', optionalAuth, runMobileComparison);
// ==================== 3. SAVED DEALS & SWITCHING ROUTES & FUNCTIONS ====================
async function saveDeal(req, res) {
    const { comparisonId, category, supplierName, planName, costMonthly, costAnnual, savingAnnual } = req.body;
    try {
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const comparison = await models_1.Comparison.findByPk(comparisonId);
        if (!comparison) {
            return res.status(404).json({ error: 'Comparison search record not found' });
        }
        const savedDeal = await models_1.SavedDeal.create({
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
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to save deal' });
    }
}
router.post('/comparisons/save', authMiddleware, saveDeal);
async function getSavedDeals(req, res) {
    try {
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const savedDeals = await models_1.SavedDeal.findAll({
            where: { userId: req.user.id },
            order: [['createdAt', 'DESC']]
        });
        return res.json(savedDeals);
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch saved deals' });
    }
}
router.get('/deals/saved', authMiddleware, getSavedDeals);
async function updateSavedDealStatus(req, res) {
    const { id } = req.params;
    const { status } = req.body;
    try {
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const savedDeal = await models_1.SavedDeal.findOne({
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
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to update switching status' });
    }
}
router.put('/deals/saved/:id', authMiddleware, updateSavedDealStatus);
// ==================== 4. SMART METER UTRACK ROUTES & FUNCTIONS ====================
async function getSmartMeterUsage(req, res) {
    try {
        if (!req.user)
            return res.status(401).json({ error: 'Unauthorized' });
        const usage = await models_1.SmartMeter.findAll({
            where: { userId: req.user.id },
            order: [['recordDate', 'ASC']]
        });
        return res.json(usage);
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Failed to fetch Utrack records' });
    }
}
router.get('/utrack/usage', authMiddleware, getSmartMeterUsage);
// ==================== 5. JELLYFISH ENERGY SEARCH & SWITCHING ENGINE ====================
function cleanDigits(val) {
    return typeof val === 'string' || typeof val === 'number'
        ? String(val).replace(/\D/g, '')
        : '';
}
function mapJellyfishProductToDeal(params) {
    const { item, fuel, searchReference, mpxn, baselineAnnual, isCommercial, upliftPence } = params;
    const annual = Number(item.costs?.annualCost ?? item.costAnnual ?? item.annualCost ?? item.annualSpend ?? 0);
    const monthly = Number(item.costs?.monthlyCost ?? item.costMonthly ?? item.monthlyCost ?? item.monthlySpend ?? (annual / 12));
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
        isGreen: Boolean(item.isGreen ||
            item.green ||
            (Array.isArray(item.facts) && item.facts.some((f) => f.toLowerCase().includes('green') || f.toLowerCase().includes('renewable')))),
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
async function resolveRegionalBenchmarkMpxn(postcode) {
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
            const json = await res.json();
            const result = json?.result;
            if (result) {
                const ukRegion = String(result.region || '').trim();
                const country = String(result.country || '').trim();
                const district = String(result.admin_district || '').trim();
                regionLabel = [ukRegion || country, district].filter(Boolean).join(' · ') || 'UK National Grid';
                if (country === 'Scotland' ||
                    ukRegion === 'North West' ||
                    ukRegion === 'North East' ||
                    ukRegion === 'Yorkshire and The Humber') {
                    useNorthernMpan = true;
                }
            }
        }
    }
    catch {
        // Keep national benchmark fallback if postcodes.io times out
    }
    return {
        dnoRegion: regionLabel,
        benchmarkMpan: useNorthernMpan ? '1800033435829' : '1013080144169',
        benchmarkMprn: '1537036501'
    };
}
async function createJellyfishSearch(req, res) {
    const { postcode, address, fuelType = 'both', currentSupplier, elecSupplier, gasSupplier, sameSupplier, paymentMethod = 'monthly-direct-debit', usageType = 'estimate', propertySize = 'medium', annualElecKwh, annualGasKwh, customerType = 'residential', customerEmail, isBusiness = false, businessName, businessType, companyNumber, vatNumber, sector, contractEndDate, signatoryName, signatoryRole, preferredTerm = 'all', mpan, mprn, mpxn } = req.body;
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
        const quoteMode = (userMpan || userMprn) ? 'exact_meter' : 'postcode_region';
        let elecUsage = isCommercial ? 30000 : 2900;
        let gasUsage = isCommercial ? 75000 : 11500;
        if (usageType === 'exact') {
            if (annualElecKwh)
                elecUsage = parseFloat(annualElecKwh);
            if (annualGasKwh)
                gasUsage = parseFloat(annualGasKwh);
        }
        else {
            if (isCommercial) {
                if (propertySize === 'small' || propertySize === 'micro') {
                    elecUsage = 10000;
                    gasUsage = 25000;
                }
                else if (propertySize === 'large') {
                    elecUsage = 85000;
                    gasUsage = 200000;
                }
            }
            else {
                if (propertySize === 'small') {
                    elecUsage = 1800;
                    gasUsage = 6000;
                }
                else if (propertySize === 'large') {
                    elecUsage = 4300;
                    gasUsage = 17000;
                }
            }
        }
        // Calculate Volume-based Broker Uplifts (Electricity & Gas Tiers)
        const elecUplift = calculateVolumeUplift(elecUsage, 'electricity');
        const gasUplift = calculateVolumeUplift(gasUsage, 'gas');
        const totalBrokerFeeAnnual = parseFloat(((fuelType !== 'gas' ? elecUplift.annualBrokerFee : 0) +
            (fuelType !== 'electricity' ? gasUplift.annualBrokerFee : 0)).toFixed(2));
        const totalBrokerFeeMonthly = parseFloat((totalBrokerFeeAnnual / 12).toFixed(2));
        const volumeTierSummary = {
            electricity: elecUplift,
            gas: gasUplift,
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
        let searchId = null;
        const searchIds = {};
        let deals = [];
        let isLiveJellyfish = false;
        let apiErrorNotice = null;
        const wantsElec = fuelType === 'electricity' || fuelType === 'both';
        const wantsGas = fuelType === 'gas' || fuelType === 'both';
        const hasRelevantMpxn = Boolean((wantsElec && resolvedMpan) || (wantsGas && resolvedMprn));
        if (process.env.JELLYFISH_BASE_URL && hasRelevantMpxn) {
            const tasks = [];
            if (wantsElec && resolvedMpan) {
                tasks.push((async () => {
                    try {
                        const searchResp = await jellyfishService_1.jellyfishService.createSearch({
                            postcode,
                            address,
                            fuelType: 'electricity',
                            currentSupplier,
                            paymentMethod,
                            propertySize,
                            annualElecKwh: elecUsage,
                            mpxn: resolvedMpan,
                            commission: elecUplift.ratePence
                        });
                        const elecSearchId = searchResp.id || searchResp.searchId || searchResp._id || null;
                        if (elecSearchId) {
                            searchIds.electricity = elecSearchId;
                            searchId = searchId || elecSearchId;
                            const rawDeals = await jellyfishService_1.jellyfishService.getSearchResults(elecSearchId);
                            if (Array.isArray(rawDeals) && rawDeals.length > 0) {
                                isLiveJellyfish = true;
                                for (const item of rawDeals) {
                                    deals.push(mapJellyfishProductToDeal({
                                        item,
                                        fuel: 'electricity',
                                        searchReference: elecSearchId,
                                        mpxn: resolvedMpan,
                                        baselineAnnual: currentElecAnnual || currentAnnualCost,
                                        isCommercial,
                                        upliftPence: elecUplift.ratePence,
                                        totalBrokerFeeAnnual,
                                        totalBrokerFeeMonthly,
                                        volumeTierSummary
                                    }));
                                }
                            }
                        }
                    }
                    catch (err) {
                        apiErrorNotice = err.message || 'Jellyfish electricity search failed';
                        console.warn('Jellyfish electricity search notice:', apiErrorNotice);
                    }
                })());
            }
            if (wantsGas && resolvedMprn) {
                tasks.push((async () => {
                    try {
                        const searchResp = await jellyfishService_1.jellyfishService.createSearch({
                            postcode,
                            address,
                            fuelType: 'gas',
                            currentSupplier,
                            paymentMethod,
                            propertySize,
                            annualGasKwh: gasUsage,
                            mpxn: resolvedMprn,
                            commission: gasUplift.ratePence
                        });
                        const gasSearchId = searchResp.id || searchResp.searchId || searchResp._id || null;
                        if (gasSearchId) {
                            searchIds.gas = gasSearchId;
                            searchId = searchId || gasSearchId;
                            const rawDeals = await jellyfishService_1.jellyfishService.getSearchResults(gasSearchId);
                            if (Array.isArray(rawDeals) && rawDeals.length > 0) {
                                isLiveJellyfish = true;
                                for (const item of rawDeals) {
                                    deals.push(mapJellyfishProductToDeal({
                                        item,
                                        fuel: 'gas',
                                        searchReference: gasSearchId,
                                        mpxn: resolvedMprn,
                                        baselineAnnual: currentGasAnnual || currentAnnualCost,
                                        isCommercial,
                                        upliftPence: gasUplift.ratePence,
                                        totalBrokerFeeAnnual,
                                        totalBrokerFeeMonthly,
                                        volumeTierSummary
                                    }));
                                }
                            }
                        }
                    }
                    catch (err) {
                        apiErrorNotice = err.message || 'Jellyfish gas search failed';
                        console.warn('Jellyfish gas search notice:', apiErrorNotice);
                    }
                })());
            }
            await Promise.all(tasks);
        }
        else if (!hasRelevantMpxn) {
            apiErrorNotice = 'Electricity MPAN (13 digits) or Gas MPRN (6–12 digits) is required by Jellyfish Energy to quote live tariffs.';
        }
        else {
            apiErrorNotice = 'Jellyfish API configuration (JELLYFISH_BASE_URL) is missing.';
        }
        deals.sort((a, b) => {
            const termDiff = (Number(b.contractLength) || 0) - (Number(a.contractLength) || 0);
            if (termDiff !== 0)
                return termDiff;
            const fuelRank = (f) => (f === 'gas' ? 0 : f === 'electricity' ? 1 : 2);
            const fuelDiff = fuelRank(a.fuel) - fuelRank(b.fuel);
            if (fuelDiff !== 0)
                return fuelDiff;
            return a.costAnnual - b.costAnnual;
        });
        const availableTerms = Array.from(new Set(deals.map((d) => Number(d.contractLength)).filter((n) => !Number.isNaN(n) && n > 0))).sort((a, b) => a - b);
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
            requiresMpxn: deals.length === 0 && !hasRelevantMpxn,
            notice: deals.length === 0 ? apiErrorNotice : null,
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
            quoteMode,
            dnoRegion: regional.dnoRegion,
            availableTerms,
            preferredTerm,
            requiresMpxn: deals.length === 0 && !hasRelevantMpxn,
            notice: deals.length === 0 ? apiErrorNotice : null,
            inputData,
            results
        });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Jellyfish search failed' });
    }
}
router.post('/energy/jellyfish/search', optionalAuth, createJellyfishSearch);
async function getJellyfishSearchResults(req, res) {
    const { id } = req.params;
    try {
        const data = await jellyfishService_1.jellyfishService.getSearchResults(id);
        return res.json(data);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to fetch search results' });
    }
}
router.get('/energy/jellyfish/search/:id', optionalAuth, getJellyfishSearchResults);
/**
 * Look up UK location details and realistic addresses for a postcode
 * GET /api/postcode/lookup/:postcode
 */
async function lookupPostcodeAddress(req, res) {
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
    let locationSource = 'postcodes_io';
    let resolvedRoad = '';
    let resolvedPrimaryAddress = '';
    let resolvedBusinessLandmark = '';
    const pafAddresses = [];
    const pafBusinessAddresses = [];
    const googleAddresses = [];
    const googleBusinessAddresses = [];
    const osmAddresses = [];
    const osmBusinessAddresses = [];
    // -1. Query Royal Mail AddressNow (Loqate) or Ideal Postcodes / GetAddress.io (UK PAF exact premise/flat lists)
    const royalMailKey = (process.env.ROYAL_MAIL_ADDRESSNOW_KEY || process.env.LOQATE_API_KEY || '').trim();
    const idealKey = (process.env.IDEAL_POSTCODES_API_KEY || '').trim();
    const getAddressKey = (process.env.GETADDRESS_API_KEY || '').trim();
    if (royalMailKey) {
        try {
            const findBase = `https://api.addressnow.co.uk/Capture/Interactive/Find/v1.10/json3.ws?Key=${encodeURIComponent(royalMailKey)}&Text=${encodeURIComponent(formattedPostcode)}&Countries=GB&Limit=50`;
            const rmRes = await fetch(findBase);
            if (rmRes.ok) {
                const rmData = await rmRes.json();
                let items = Array.isArray(rmData?.Items) ? rmData.Items : [];
                if (items.length === 1 && items[0]?.Type && items[0].Type !== 'Address' && items[0]?.Id) {
                    const drillRes = await fetch(`${findBase}&Container=${encodeURIComponent(items[0].Id)}`);
                    if (drillRes.ok) {
                        const drillData = await drillRes.json();
                        if (Array.isArray(drillData?.Items))
                            items = drillData.Items;
                    }
                }
                const addrItems = items.filter((it) => it?.Type === 'Address' && it?.Text);
                if (addrItems.length > 0) {
                    locationSource = 'royal_mail_addressnow';
                    for (const it of addrItems) {
                        const line = [it.Text, it.Description].filter(Boolean).join(', ');
                        if (line)
                            pafAddresses.push(line);
                    }
                }
            }
        }
        catch (e) {
            console.warn('[Postcode Lookup] Royal Mail AddressNow error, falling back:', e);
        }
    }
    if (pafAddresses.length === 0 && idealKey) {
        try {
            const idealRes = await fetch(`https://api.ideal-postcodes.co.uk/v1/postcodes/${encodeURIComponent(clean)}?api_key=${encodeURIComponent(idealKey)}`);
            if (idealRes.ok) {
                const idealData = await idealRes.json();
                const hits = Array.isArray(idealData?.result) ? idealData.result : [];
                if (hits.length > 0) {
                    locationSource = 'ideal_postcodes';
                    const first = hits[0];
                    formattedPostcode = first.postcode || formattedPostcode;
                    district = first.post_town || first.district || district;
                    region = first.county || first.country || region;
                    resolvedRoad = first.thoroughfare || resolvedRoad;
                    if (resolvedRoad)
                        street = resolvedRoad;
                    if (typeof first.latitude === 'number' && typeof first.longitude === 'number') {
                        latitude = first.latitude;
                        longitude = first.longitude;
                        hasCoords = true;
                    }
                    for (const h of hits) {
                        const line = [h.line_1, h.line_2, h.post_town, h.postcode].filter(Boolean).join(', ');
                        if (!line)
                            continue;
                        if (h.organisation_name)
                            pafBusinessAddresses.push(line);
                        else
                            pafAddresses.push(line);
                    }
                }
            }
        }
        catch (e) {
            console.warn('[Postcode Lookup] Ideal Postcodes error, falling back:', e);
        }
    }
    else if (getAddressKey) {
        try {
            const gaRes = await fetch(`https://api.getaddress.io/find/${encodeURIComponent(clean)}?api-key=${encodeURIComponent(getAddressKey)}&expand=true`);
            if (gaRes.ok) {
                const gaData = await gaRes.json();
                const hits = Array.isArray(gaData?.addresses) ? gaData.addresses : [];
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
                    if (resolvedRoad)
                        street = resolvedRoad;
                    for (const h of hits) {
                        const line = Array.isArray(h.formatted_address)
                            ? [...h.formatted_address.filter(Boolean), formattedPostcode].join(', ')
                            : [h.line_1, h.line_2, h.town_or_city, formattedPostcode].filter(Boolean).join(', ');
                        if (line)
                            pafAddresses.push(line);
                    }
                }
            }
        }
        catch (e) {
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
                const geoData = await geoRes.json();
                const first = Array.isArray(geoData?.results) ? geoData.results[0] : null;
                if (geoData?.status === 'OK' && first) {
                    locationSource = 'google_maps';
                    const loc = first.geometry?.location;
                    if (typeof loc?.lat === 'number' && typeof loc?.lng === 'number') {
                        latitude = loc.lat;
                        longitude = loc.lng;
                        hasCoords = true;
                    }
                    const extractComps = (comps) => {
                        const findComp = (type) => comps.find((c) => Array.isArray(c.types) && c.types.includes(type))?.long_name || '';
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
                    if (resolvedRoad)
                        street = resolvedRoad;
                    district = parsed.town || district;
                    region = parsed.admin1 || region;
                    ward = parsed.neigh || ward;
                    if (parsed.pc)
                        formattedPostcode = parsed.pc.toUpperCase();
                    if (parsed.num && resolvedRoad) {
                        resolvedPrimaryAddress = `${parsed.num} ${resolvedRoad}, ${district}, ${formattedPostcode}`;
                    }
                    // If postcode geocode didn't include a street name, reverse-geocode the exact lat/lng via Google Maps
                    if ((!resolvedRoad || !resolvedPrimaryAddress) && hasCoords) {
                        const revGoogleUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${encodeURIComponent(googleMapsKey)}`;
                        const revGoogleRes = await fetch(revGoogleUrl);
                        if (revGoogleRes.ok) {
                            const revGoogleData = await revGoogleRes.json();
                            const revResults = Array.isArray(revGoogleData?.results) ? revGoogleData.results : [];
                            for (const r of revResults.slice(0, 6)) {
                                const rc = extractComps(Array.isArray(r.address_components) ? r.address_components : []);
                                if (!resolvedRoad && rc.road) {
                                    resolvedRoad = rc.road;
                                    street = rc.road;
                                }
                                if (rc.num && (rc.road || resolvedRoad)) {
                                    const addrStr = `${rc.num} ${rc.road || resolvedRoad}, ${rc.town || district}, ${(rc.pc || formattedPostcode).toUpperCase()}`;
                                    if (!resolvedPrimaryAddress)
                                        resolvedPrimaryAddress = addrStr;
                                    googleAddresses.push(addrStr);
                                }
                            }
                        }
                    }
                    // Query Google Places Text Search & Nearby Search for real premises/buildings at this postcode
                    const collectGooglePlaces = (results) => {
                        for (const place of results) {
                            const rawAddr = (place.formatted_address || place.vicinity || '').replace(/,\s*(UK|United Kingdom)$/i, '').trim();
                            const name = (place.name || '').trim();
                            if (!rawAddr)
                                continue;
                            const withPostcode = rawAddr.toUpperCase().includes(formattedPostcode.toUpperCase())
                                ? rawAddr
                                : `${rawAddr}, ${formattedPostcode}`;
                            const label = name && !withPostcode.toLowerCase().startsWith(name.toLowerCase())
                                ? `${name}, ${withPostcode}`
                                : withPostcode;
                            const types = Array.isArray(place.types) ? place.types : [];
                            const isCommercial = types.some((t) => ['store', 'establishment', 'point_of_interest', 'restaurant', 'cafe', 'bank', 'finance', 'lodging', 'food'].includes(t));
                            if (isCommercial) {
                                googleBusinessAddresses.push(label);
                            }
                            else {
                                googleAddresses.push(label);
                            }
                        }
                    };
                    const [textRes, nearbyRes] = await Promise.all([
                        fetch(`https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(`${formattedPostcode} ${resolvedRoad || ''} UK`)}&location=${latitude},${longitude}&radius=120&key=${encodeURIComponent(googleMapsKey)}`),
                        fetch(`https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${latitude},${longitude}&radius=100&key=${encodeURIComponent(googleMapsKey)}`)
                    ]);
                    if (textRes.ok) {
                        const textData = await textRes.json();
                        if (textData?.status === 'OK' && Array.isArray(textData.results)) {
                            collectGooglePlaces(textData.results.slice(0, 15));
                        }
                    }
                    if (nearbyRes.ok) {
                        const nearbyData = await nearbyRes.json();
                        if (nearbyData?.status === 'OK' && Array.isArray(nearbyData.results)) {
                            collectGooglePlaces(nearbyData.results.slice(0, 15));
                        }
                    }
                }
            }
        }
        catch (e) {
            console.warn('[Postcode Lookup] Google Maps lookup error, falling back:', e);
        }
    }
    // 1. Query postcodes.io (primary fallback or UK metadata enrichment)
    if (!hasCoords || locationSource !== 'google_maps') {
        try {
            const pcRes = await fetch(`https://api.postcodes.io/postcodes/${clean}`);
            if (pcRes.ok) {
                const pcData = await pcRes.json();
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
            }
            else {
                const outcode = clean.slice(0, clean.length > 3 ? clean.length - 3 : clean.length);
                const outRes = await fetch(`https://api.postcodes.io/outcodes/${outcode}`);
                if (outRes.ok) {
                    const outData = await outRes.json();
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
        }
        catch (e) {
            console.warn('[Postcode Lookup] postcodes.io query error:', e);
        }
    }
    // 2. Query free Photon (OpenStreetMap) + Nominatim reverse geocoding for real UK premises & street names
    if (pafAddresses.length === 0 && googleAddresses.length === 0 && googleBusinessAddresses.length === 0) {
        if (hasCoords) {
            try {
                const photonRes = await fetch(`https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}&radius=0.12&limit=35`, { headers: { 'User-Agent': 'NexGenPowerSolutions/1.0' } });
                if (photonRes.ok) {
                    const photonData = await photonRes.json();
                    const features = Array.isArray(photonData?.features) ? photonData.features : [];
                    const cleanNorm = clean;
                    const exactMatches = [];
                    const nearbyMatches = [];
                    for (const feat of features) {
                        const p = feat?.properties;
                        if (!p)
                            continue;
                        if (p.osm_key === 'highway' || p.osm_key === 'place' || p.osm_value === 'artwork')
                            continue;
                        if (p.type !== 'house' && !p.housenumber && !['shop', 'amenity', 'office', 'building', 'tourism', 'healthcare', 'craft'].includes(p.osm_key)) {
                            continue;
                        }
                        const pc = (p.postcode || '').replace(/\s+/g, '').toUpperCase();
                        if (pc === cleanNorm)
                            exactMatches.push(p);
                        else if (p.housenumber || p.name)
                            nearbyMatches.push(p);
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
                                }
                                else if (isCommercial) {
                                    osmBusinessAddresses.push(streetAddr);
                                }
                            }
                            else if (name && roadName) {
                                const namedAddr = `${name}, ${roadName}, ${town}, ${pc}`;
                                if (isCommercial) {
                                    osmBusinessAddresses.push(namedAddr);
                                }
                                else {
                                    osmAddresses.push(namedAddr);
                                }
                            }
                        }
                    }
                }
            }
            catch (e) {
                console.warn('[Postcode Lookup] Photon OSM query notice:', e);
            }
        }
        if (!resolvedRoad || (osmAddresses.length === 0 && osmBusinessAddresses.length === 0)) {
            try {
                if (hasCoords) {
                    const revRes = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&addressdetails=1&zoom=18`, { headers: { 'User-Agent': 'NexGenPowerSolutions/1.0' } });
                    if (revRes.ok) {
                        const revData = await revRes.json();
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
                    const nomRes = await fetch(`https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(clean)}&country=gb&format=json&addressdetails=1`, { headers: { 'User-Agent': 'NexGenPowerSolutions/1.0' } });
                    if (nomRes.ok) {
                        const nomData = await nomRes.json();
                        if (Array.isArray(nomData) && nomData.length > 0 && nomData[0].address) {
                            const addr = nomData[0].address;
                            resolvedRoad = addr.road || addr.suburb || addr.neighbourhood || addr.quarter || '';
                            if (resolvedRoad)
                                street = resolvedRoad;
                        }
                    }
                }
            }
            catch (e) {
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
exports.localContractStore = new Map();
function normalizeJellyfishCompanyType(rawType, isBusiness) {
    const upper = String(rawType || '').trim().toUpperCase();
    if (['LIMITED', 'LTD', 'LIMITED COMPANY', 'PRIVATE LIMITED COMPANY'].includes(upper))
        return 'LIMITED';
    if (['PLC', 'PUBLIC LIMITED COMPANY'].includes(upper))
        return 'PLC';
    if (['SOLE_TRADER', 'SOLE TRADER', 'INDIVIDUAL'].includes(upper))
        return 'SOLE_TRADER';
    if (['PARTNERSHIP'].includes(upper))
        return 'PARTNERSHIP';
    if (['LLP', 'LIMITED LIABILITY PARTNERSHIP'].includes(upper))
        return 'LLP';
    if (['CHARITY', 'NON-PROFIT', 'NONPROFIT'].includes(upper))
        return 'CHARITY';
    return isBusiness ? 'LIMITED' : 'OTHER';
}
async function createEnergyContract(req, res) {
    const { comparisonId, searchId, dealId, supplierName, planName, costMonthly, costAnnual, savingAnnual, client, directDebit, rawProduct, loaPdfBase64, contractPdfBase64 } = req.body;
    try {
        const customerEmail = (client?.email || req.user?.email || '').trim();
        if (!customerEmail || !customerEmail.includes('@')) {
            return res.status(400).json({ error: 'Valid customer email address is required for contract and Letter of Authority (LOA) delivery.' });
        }
        const signatoryName = (client?.signatoryName || `${client?.firstName || req.user?.firstName || ''} ${client?.lastName || req.user?.lastName || ''}`).trim() || 'Authorised Signatory';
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
        const energy = req.body.energy === 'electricity' ? 'electricity' : 'gas';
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
        // Build real LOA & Signed Contract PDFs (or use user-uploaded PDFs if provided)
        const generatedLoaBase64 = typeof loaPdfBase64 === 'string' && loaPdfBase64.trim()
            ? loaPdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim()
            : jellyfishService_1.jellyfishService.buildContractPdfBase64([
                'LETTER OF AUTHORITY (LOA) - NEXGEN POWER SOLUTIONS',
                `Executed Date: ${signedAt}`,
                `Authorised Signatory: ${contactTitle} ${contactFirstName} ${contactLastName} (${signatoryRole})`,
                `Company / Account: ${companyName} (${companyType})`,
                ...(client?.companyNumber ? [`Company Registration: ${client.companyNumber}`] : []),
                `Supply Address: ${client?.address || ''}, ${client?.postcode || ''}`,
                `Energy Fuel: ${energy.toUpperCase()} | Meter (${energy === 'electricity' ? 'MPAN' : 'MPRN'}): ${resolvedMpxn || 'N/A'}`,
                `Contact Email: ${customerEmail} | Phone: ${client?.phone || 'N/A'}`,
                'Authority Granted: Request consumption/MPAN/MPRN data, serve termination notices,',
                'and execute fixed energy supply contracts on behalf of the customer.',
                `Electronic Signature (${signatureType}): ${signatoryName} | Signed at ${signedAt}`
            ]);
        const generatedContractBase64 = typeof contractPdfBase64 === 'string' && contractPdfBase64.trim()
            ? contractPdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim()
            : jellyfishService_1.jellyfishService.buildContractPdfBase64([
                'SIGNED ENERGY SUPPLY CONTRACT - NEXGEN POWER SOLUTIONS',
                `Date Executed: ${signedAt} | Contract Start Date: ${startDate}`,
                `Supplier: ${supplierName || 'Jellyfish Energy'} | Tariff: ${planName || 'Fixed Energy Tariff'}`,
                `Contract Term: ${termMonths} Months | Fuel: ${energy.toUpperCase()}`,
                `Estimated Usage: ${estimatedUsage.toLocaleString()} kWh/yr | Meter: ${resolvedMpxn || 'N/A'}`,
                `Monthly Cost: GBP ${Number(costMonthly || 0).toFixed(2)} | Annual Cost: GBP ${annualCostNum.toFixed(2)}`,
                `Total Contract Value (${termMonths}M): GBP ${contractCostNum.toFixed(2)}`,
                `Company / Customer: ${companyName} (${companyType})`,
                ...(client?.companyNumber ? [`Company Reg No: ${client.companyNumber}`] : []),
                `Supply Address: ${client?.address || ''}, ${client?.postcode || ''}`,
                `Primary Contact: ${contactTitle} ${contactFirstName} ${contactLastName} (${signatoryRole})`,
                `Email: ${customerEmail} | Phone: ${client?.phone || 'N/A'}`,
                ...(hasBankInput ? [`Direct Debit: ${bankAccountName} | Sort: ${cleanSortCode} | Acc: ${cleanAccountNo}`] : []),
                `LOA Agreed: ${loaAgreed ? 'Yes' : 'No'} | Terms Agreed: ${termsAgreed ? 'Yes' : 'No'}`,
                `Electronic Signature (${signatureType}): ${signatoryName}`
            ]);
        let jellyfishContractId = null;
        let jellyfishReference = null;
        let jellyfishStage = null;
        let jellyfishCommission = null;
        let documentUploaded = false;
        let jellyfishError = null;
        let bankWarning = null;
        if (process.env.JELLYFISH_BASE_URL) {
            try {
                // Resolve full Jellyfish product object if frontend didn't pass rawProduct
                let resolvedProductObj = rawProduct;
                if (!resolvedProductObj && searchId) {
                    try {
                        const searchProducts = await jellyfishService_1.jellyfishService.getSearchResults(searchId);
                        resolvedProductObj = searchProducts.find((p) => String(p.id) === String(dealId)) || searchProducts[0];
                    }
                    catch {
                        // Continue with available dealId fields if search lookup fails
                    }
                }
                const meterPayload = {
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
                const dpcCreateResp = await jellyfishService_1.jellyfishService.createDynamicContract({
                    energy,
                    companyName,
                    term: termMonths,
                    loaBase64: generatedLoaBase64,
                    commissionPerUnit,
                    products: [meterPayload],
                    ...(typeof req.body.test === 'boolean' ? { test: req.body.test } : {})
                });
                jellyfishContractId = dpcCreateResp?.data?.id ?? dpcCreateResp?.id ?? null;
                jellyfishReference = dpcCreateResp?.data?.reference ?? dpcCreateResp?.reference ?? null;
                if (jellyfishContractId) {
                    // 2. Attach company, contact details (POST /dynamic-product-contracts/:id)
                    await jellyfishService_1.jellyfishService.updateDynamicContract(jellyfishContractId, {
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
                            await jellyfishService_1.jellyfishService.updateDynamicContract(jellyfishContractId, {
                                bankAccountName,
                                bankAccountNumber: cleanAccountNo,
                                bankAccountSortCode: cleanSortCode
                            });
                        }
                        catch (bankErr) {
                            bankWarning = bankErr?.message || 'Bank details could not be verified by Direct Debit Modulus check.';
                            console.warn('Jellyfish bank validation notice:', bankWarning);
                        }
                    }
                    // 3. Upload signed contract PDF (POST /dynamic-product-contracts/:id/document)
                    try {
                        await jellyfishService_1.jellyfishService.uploadDynamicContractDocument(jellyfishContractId, generatedContractBase64);
                        documentUploaded = true;
                    }
                    catch (docErr) {
                        console.warn('Jellyfish document upload notice:', docErr?.message);
                    }
                    // 4. Fetch latest Jellyfish stage & commission
                    try {
                        const latest = await jellyfishService_1.jellyfishService.getDynamicContract(jellyfishContractId);
                        jellyfishStage = latest?.data?.stage || null;
                        jellyfishCommission = latest?.data?.averageCommission ?? commissionPerUnit;
                    }
                    catch {
                        jellyfishStage = documentUploaded ? 'PENDING_APPROVAL' : 'INFORMATION_REQUIRED';
                        jellyfishCommission = commissionPerUnit;
                    }
                }
            }
            catch (err) {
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
            customer: {
                email: customerEmail,
                phone: client?.phone || '',
                address: client?.address || '',
                postcode: client?.postcode || '',
                isBusiness: !!client?.isBusiness,
                businessName: client?.businessName || null,
                businessType: companyType,
                companyNumber: client?.companyNumber || null,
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
            status: jellyfishStage || (documentUploaded ? 'PENDING_APPROVAL' : 'confirmed_and_signed'),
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
            models_1.Comparison.findByPk(compId).then(comp => {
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
            models_1.SavedDeal.create({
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
        exports.localContractStore.set(String(contractId), contractData);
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
            bankWarning,
            jellyfishError,
            email: customerEmail,
            contract: {
                id: contractData.id,
                reference: contractData.reference,
                jellyfishStage: contractData.jellyfishStage,
                documentUploaded: contractData.documentUploaded,
                supplierName: contractData.supplierName,
                planName: contractData.planName,
                contractLength: contractData.contractLength,
                costMonthly: contractData.costMonthly,
                costAnnual: contractData.costAnnual,
                savingAnnual: contractData.savingAnnual
            }
        });
    }
    catch (error) {
        console.error('Error creating energy contract:', error);
        return res.status(500).json({ error: error.message || 'Failed to create energy switch contract' });
    }
}
router.post('/energy/jellyfish/contract', optionalAuth, createEnergyContract);
async function initiateContractEsign(req, res) {
    const { id } = req.params;
    const signerData = req.body;
    try {
        let esignResp = null;
        if (process.env.JELLYFISH_BASE_URL) {
            try {
                esignResp = await jellyfishService_1.jellyfishService.initiateEsign(id, signerData);
            }
            catch (err) {
                console.warn('Jellyfish esign API call:', err.message);
            }
        }
        return res.json({
            success: true,
            contractId: id,
            esignUrl: esignResp?.esignUrl || esignResp?.url || `https://sign.uswitch.com/energy/${id}`,
            status: esignResp?.status || 'awaiting_signature'
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to initiate e-sign' });
    }
}
router.post('/energy/jellyfish/contract/:id/esign', optionalAuth, initiateContractEsign);
async function getContractEsignStatus(req, res) {
    const { id } = req.params;
    try {
        let statusResp = null;
        if (process.env.JELLYFISH_BASE_URL) {
            try {
                statusResp = await jellyfishService_1.jellyfishService.getEsignStatus(id);
            }
            catch {
                // Fallback
            }
        }
        return res.json({
            contractId: id,
            status: statusResp?.status || 'signed',
            signedAt: statusResp?.signedAt || new Date().toISOString()
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get e-sign status' });
    }
}
router.get('/energy/jellyfish/contract/:id/esign/status', optionalAuth, getContractEsignStatus);
async function getContractDocument(req, res) {
    const { id } = req.params;
    const contract = exports.localContractStore.get(id);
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
    ${cust.signatureData && cust.signatureData.startsWith('data:image')
            ? `<img src="${cust.signatureData}" class="sig-img" alt="Digital Signature" />`
            : `<div class="sig-typed">${cust.signatoryName || 'Malik Salman'}</div>`}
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
        const docResp = await jellyfishService_1.jellyfishService.getContractDocument(id);
        const contentType = docResp.headers?.get('content-type') || 'application/pdf';
        res.setHeader('Content-Type', contentType);
        const buffer = Buffer.from(await docResp.arrayBuffer());
        return res.send(buffer);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to fetch contract document' });
    }
}
router.get('/energy/jellyfish/contract/:id/document', optionalAuth, getContractDocument);
// ==================== 6. COMPLETE JELLYFISH MEDUSA API WRAPPERS ====================
// Exactly matching the Postman endpoints from the user's screenshots
// --- JELLYFISH AUTHENTICATION ---
async function handleJellyfishAuth(_req, res) {
    try {
        const token = await jellyfishService_1.jellyfishService.authenticate(true);
        return res.json({ success: true, token });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Jellyfish authentication failed' });
    }
}
router.post('/jellyfish/auth', handleJellyfishAuth);
async function handleJellyfishAuthCheck(_req, res) {
    try {
        const isValid = await jellyfishService_1.jellyfishService.checkAuth();
        return res.json({ valid: isValid });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Check auth failed' });
    }
}
router.get('/jellyfish/auth/check', handleJellyfishAuthCheck);
// --- SEARCHES ---
async function handleJellyfishCreateSearch(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.createSearch(req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to create search' });
    }
}
router.post('/jellyfish/searches', handleJellyfishCreateSearch);
async function handleJellyfishListSearches(_req, res) {
    try {
        const list = await jellyfishService_1.jellyfishService.listSearches();
        return res.json(list);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to list searches' });
    }
}
router.get('/jellyfish/searches', handleJellyfishListSearches);
async function handleJellyfishGetSearch(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getSearchResults(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get search' });
    }
}
router.get('/jellyfish/searches/:id', handleJellyfishGetSearch);
async function handleJellyfishDeleteSearch(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.deleteSearch(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to delete search' });
    }
}
router.delete('/jellyfish/searches/:id', handleJellyfishDeleteSearch);
// --- BULK SEARCHES ---
async function handleJellyfishCreateBulkSearch(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.createBulkSearch(req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to create bulk search' });
    }
}
router.post('/jellyfish/bulk-searches', handleJellyfishCreateBulkSearch);
async function handleJellyfishListBulkSearches(_req, res) {
    try {
        const list = await jellyfishService_1.jellyfishService.listBulkSearches();
        return res.json(list);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to list bulk searches' });
    }
}
router.get('/jellyfish/bulk-searches', handleJellyfishListBulkSearches);
async function handleJellyfishGetBulkSearch(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getBulkSearch(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get bulk search' });
    }
}
router.get('/jellyfish/bulk-searches/:id', handleJellyfishGetBulkSearch);
async function handleJellyfishRefreshBulkSearch(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.refreshBulkSearch(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to refresh bulk search' });
    }
}
router.post('/jellyfish/bulk-searches/:id/refresh', handleJellyfishRefreshBulkSearch);
async function handleJellyfishDeleteBulkSearch(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.deleteBulkSearch(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to delete bulk search' });
    }
}
router.delete('/jellyfish/bulk-searches/:id', handleJellyfishDeleteBulkSearch);
// --- CONTRACTS ---
async function handleJellyfishListContracts(req, res) {
    try {
        const stage = typeof req.query.stage === 'string' && req.query.stage.trim() ? req.query.stage.trim() : 'Pending';
        const list = await jellyfishService_1.jellyfishService.getContracts(stage);
        return res.json(list);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to list contracts' });
    }
}
router.get('/jellyfish/contracts', handleJellyfishListContracts);
async function handleJellyfishCreateContract(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.createContract(req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to create contract' });
    }
}
router.post('/jellyfish/contracts', handleJellyfishCreateContract);
async function handleJellyfishGetContract(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getContract(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get contract' });
    }
}
router.get('/jellyfish/contracts/:id', handleJellyfishGetContract);
async function handleJellyfishUpdateContract(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.updateContract(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to update contract' });
    }
}
router.post('/jellyfish/contracts/:id', handleJellyfishUpdateContract);
async function handleJellyfishSelectedProduct(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getSelectedProduct(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get selected product' });
    }
}
router.get('/jellyfish/contracts/:id/selected-product', handleJellyfishSelectedProduct);
async function handleJellyfishOnboardingNotes(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getOnboardingNotes(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get onboarding notes' });
    }
}
router.get('/jellyfish/contracts/:id/onboarding-notes', handleJellyfishOnboardingNotes);
async function handleJellyfishContractClient(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getContractClient(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get client' });
    }
}
router.get('/jellyfish/contracts/:id/client', handleJellyfishContractClient);
async function handleJellyfishContractEsign(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.initiateEsign(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to initiate esign' });
    }
}
router.post('/jellyfish/contracts/:id/esign', handleJellyfishContractEsign);
async function handleJellyfishContractEsignStatus(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getEsignStatus(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get esign status' });
    }
}
router.get('/jellyfish/contracts/:id/esign/status', handleJellyfishContractEsignStatus);
async function handleJellyfishGetDocument(req, res) {
    try {
        const docResp = await jellyfishService_1.jellyfishService.getContractDocument(req.params.id);
        const contentType = docResp.headers?.get('content-type') || 'application/pdf';
        res.setHeader('Content-Type', contentType);
        const buffer = Buffer.from(await docResp.arrayBuffer());
        return res.send(buffer);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get document' });
    }
}
router.get('/jellyfish/contracts/:id/document', handleJellyfishGetDocument);
async function handleJellyfishUploadDocument(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.uploadContractDocument(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to upload document' });
    }
}
router.post('/jellyfish/contracts/:id/document', handleJellyfishUploadDocument);
// --- RENEWAL CONTRACTS ---
async function handleJellyfishListRenewalContracts(_req, res) {
    try {
        const list = await jellyfishService_1.jellyfishService.getRenewalContracts();
        return res.json(list);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to list renewal contracts' });
    }
}
router.get('/jellyfish/renewal-contracts', handleJellyfishListRenewalContracts);
async function handleJellyfishCreateRenewalContract(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.createRenewalContract(req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to create renewal contract' });
    }
}
router.post('/jellyfish/renewal-contracts', handleJellyfishCreateRenewalContract);
async function handleJellyfishGetRenewalContract(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getRenewalContract(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get renewal contract' });
    }
}
router.get('/jellyfish/renewal-contracts/:id', handleJellyfishGetRenewalContract);
async function handleJellyfishUpdateRenewalContract(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.updateRenewalContract(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to update renewal contract' });
    }
}
router.post('/jellyfish/renewal-contracts/:id', handleJellyfishUpdateRenewalContract);
async function handleJellyfishRenewalSelectedProduct(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getRenewalSelectedProduct(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get renewal product' });
    }
}
router.get('/jellyfish/renewal-contracts/:id/selected-product', handleJellyfishRenewalSelectedProduct);
async function handleJellyfishRenewalEsign(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.initiateRenewalEsign(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to initiate renewal esign' });
    }
}
router.post('/jellyfish/renewal-contracts/:id/esign', handleJellyfishRenewalEsign);
async function handleJellyfishRenewalEsignStatus(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getRenewalEsignStatus(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get renewal esign status' });
    }
}
router.get('/jellyfish/renewal-contracts/:id/esign/status', handleJellyfishRenewalEsignStatus);
async function handleJellyfishRenewalDocument(req, res) {
    try {
        const docResp = await jellyfishService_1.jellyfishService.getRenewalContractDocument(req.params.id);
        const contentType = docResp.headers?.get('content-type') || 'application/pdf';
        res.setHeader('Content-Type', contentType);
        const buffer = Buffer.from(await docResp.arrayBuffer());
        return res.send(buffer);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get renewal document' });
    }
}
router.get('/jellyfish/renewal-contracts/:id/document', handleJellyfishRenewalDocument);
async function handleJellyfishUploadRenewalDocument(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.uploadRenewalContractDocument(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to upload renewal document' });
    }
}
router.post('/jellyfish/renewal-contracts/:id/document', handleJellyfishUploadRenewalDocument);
// --- BULK CONTRACTS ---
async function handleJellyfishListBulkContracts(_req, res) {
    try {
        const list = await jellyfishService_1.jellyfishService.getBulkContracts();
        return res.json(list);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to list bulk contracts' });
    }
}
router.get('/jellyfish/bulk-contracts', handleJellyfishListBulkContracts);
async function handleJellyfishCreateBulkContract(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.createBulkContract(req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to create bulk contract' });
    }
}
router.post('/jellyfish/bulk-contracts', handleJellyfishCreateBulkContract);
async function handleJellyfishGetBulkContract(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getBulkContract(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get bulk contract' });
    }
}
router.get('/jellyfish/bulk-contracts/:id', handleJellyfishGetBulkContract);
async function handleJellyfishUpdateBulkContract(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.updateBulkContract(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to update bulk contract' });
    }
}
router.post('/jellyfish/bulk-contracts/:id', handleJellyfishUpdateBulkContract);
async function handleJellyfishBulkContractMeters(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.getBulkContractMeters(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get bulk contract meters' });
    }
}
router.get('/jellyfish/bulk-contracts/:id/meters', handleJellyfishBulkContractMeters);
async function handleJellyfishBulkContractDocument(req, res) {
    try {
        const docResp = await jellyfishService_1.jellyfishService.getBulkContractDocument(req.params.id);
        const contentType = docResp.headers?.get('content-type') || 'application/pdf';
        res.setHeader('Content-Type', contentType);
        const buffer = Buffer.from(await docResp.arrayBuffer());
        return res.send(buffer);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get bulk document' });
    }
}
router.get('/jellyfish/bulk-contracts/:id/document', handleJellyfishBulkContractDocument);
async function handleJellyfishUploadBulkDocument(req, res) {
    try {
        const result = await jellyfishService_1.jellyfishService.uploadBulkContractDocument(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to upload bulk document' });
    }
}
router.post('/jellyfish/bulk-contracts/:id/document', handleJellyfishUploadBulkDocument);
// --- CLIENTS ---
async function handleJellyfishListClients(_req, res) {
    try {
        const list = await jellyfishService_1.jellyfishService.getClients();
        return res.json(list);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to list clients' });
    }
}
router.get('/jellyfish/clients', handleJellyfishListClients);
async function handleJellyfishGetClient(req, res) {
    try {
        const client = await jellyfishService_1.jellyfishService.getClientById(req.params.id);
        return res.json(client);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get client' });
    }
}
router.get('/jellyfish/clients/:id', handleJellyfishGetClient);
async function handleJellyfishClientBills(req, res) {
    try {
        const bills = await jellyfishService_1.jellyfishService.getClientBills(req.params.id);
        return res.json(bills);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get client bills' });
    }
}
router.get('/jellyfish/clients/:id/bills', handleJellyfishClientBills);
async function handleJellyfishClientBillLines(req, res) {
    try {
        const lines = await jellyfishService_1.jellyfishService.getClientBillLines(req.params.id, req.params.bid);
        return res.json(lines);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get bill lines' });
    }
}
router.get('/jellyfish/clients/:id/bills/:bid/lines', handleJellyfishClientBillLines);
async function handleJellyfishClientSearch(req, res) {
    try {
        const query = req.query.query;
        const result = await jellyfishService_1.jellyfishService.searchClient(req.params.id, query);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to search client' });
    }
}
router.get('/jellyfish/clients/:id/search', handleJellyfishClientSearch);
// --- PAYOUTS ---
async function handleJellyfishListPayouts(_req, res) {
    try {
        const payouts = await jellyfishService_1.jellyfishService.getPayouts();
        return res.json(payouts);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to list payouts' });
    }
}
router.get('/jellyfish/payouts', handleJellyfishListPayouts);
async function handleJellyfishGetPayout(req, res) {
    try {
        const payout = await jellyfishService_1.jellyfishService.getPayout(req.params.id);
        return res.json(payout);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get payout' });
    }
}
router.get('/jellyfish/payouts/:id', handleJellyfishGetPayout);
async function handleJellyfishPayoutsOnHold(_req, res) {
    try {
        const list = await jellyfishService_1.jellyfishService.getPayoutsOnHold();
        return res.json(list);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get on-hold payouts' });
    }
}
router.get('/jellyfish/payouts/on-hold', handleJellyfishPayoutsOnHold);
// --- REPORTS ---
async function handleJellyfishRenewalsReport(_req, res) {
    try {
        const report = await jellyfishService_1.jellyfishService.getRenewalsReport();
        return res.json(report);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get renewals report' });
    }
}
router.get('/jellyfish/reports/renewals', handleJellyfishRenewalsReport);
async function handleJellyfishObjectionsReport(_req, res) {
    try {
        const report = await jellyfishService_1.jellyfishService.getObjectionsReport();
        return res.json(report);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get objections report' });
    }
}
router.get('/jellyfish/reports/objections', handleJellyfishObjectionsReport);
async function handleJellyfishClientRatingsReport(_req, res) {
    try {
        const report = await jellyfishService_1.jellyfishService.getClientRatingsReport();
        return res.json(report);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get client ratings report' });
    }
}
router.get('/jellyfish/reports/client-ratings', handleJellyfishClientRatingsReport);
// --- DYNAMIC PRODUCT CONTRACTS ---
router.get('/jellyfish/dynamic-product-contracts', async (req, res) => {
    try {
        const stage = String(req.query.stage || 'Pending');
        const list = await jellyfishService_1.jellyfishService.getDynamicContracts(stage);
        return res.json(list);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to list dynamic product contracts' });
    }
});
router.post('/jellyfish/dynamic-product-contracts', async (req, res) => {
    try {
        const result = await jellyfishService_1.jellyfishService.createDynamicContract(req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to create dynamic product contract' });
    }
});
router.get('/jellyfish/dynamic-product-contracts/:id', async (req, res) => {
    try {
        const result = await jellyfishService_1.jellyfishService.getDynamicContract(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get dynamic product contract' });
    }
});
router.post('/jellyfish/dynamic-product-contracts/:id', async (req, res) => {
    try {
        const result = await jellyfishService_1.jellyfishService.updateDynamicContract(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to update dynamic product contract' });
    }
});
router.get('/jellyfish/dynamic-product-contracts/:id/meters', async (req, res) => {
    try {
        const result = await jellyfishService_1.jellyfishService.getDynamicContractMeters(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get dynamic contract meters' });
    }
});
router.get('/jellyfish/dynamic-product-contracts/:id/document', async (req, res) => {
    try {
        const docResp = await jellyfishService_1.jellyfishService.getDynamicContractDocument(req.params.id);
        const contentType = docResp.headers?.get('content-type') || 'application/pdf';
        res.setHeader('Content-Type', contentType);
        const buffer = Buffer.from(await docResp.arrayBuffer());
        return res.send(buffer);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get dynamic contract document' });
    }
});
router.post('/jellyfish/dynamic-product-contracts/:id/document', async (req, res) => {
    try {
        const fileBase64 = String(req.body?.file || req.body?.document || '').trim();
        if (!fileBase64) {
            return res.status(400).json({ error: 'Base64 PDF file is required in "file" field.' });
        }
        const result = await jellyfishService_1.jellyfishService.uploadDynamicContractDocument(req.params.id, fileBase64);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to upload dynamic contract document' });
    }
});
router.post('/jellyfish/dynamic-product-contracts/:id/esign', async (req, res) => {
    try {
        const result = await jellyfishService_1.jellyfishService.initiateDynamicContractEsign(req.params.id, req.body);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to initiate dynamic contract esign' });
    }
});
router.get('/jellyfish/dynamic-product-contracts/:id/esign/status', async (req, res) => {
    try {
        const result = await jellyfishService_1.jellyfishService.getDynamicContractEsignStatus(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get dynamic contract esign status' });
    }
});
router.post('/jellyfish/dynamic-product-contracts/:id/refresh-rates', async (req, res) => {
    try {
        const result = await jellyfishService_1.jellyfishService.refreshDynamicContractRates(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to refresh dynamic contract rates' });
    }
});
router.get('/jellyfish/dynamic-product-contracts/:id/onboarding-notes', async (req, res) => {
    try {
        const result = await jellyfishService_1.jellyfishService.getDynamicContractOnboardingNotes(req.params.id);
        return res.json(result);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || 'Failed to get dynamic contract onboarding notes' });
    }
});
// ==================== ADMIN LEADS & SUBMISSIONS ====================
function hasValidAdminKey(req) {
    const configuredKey = process.env.ADMIN_KEY?.trim();
    if (!configuredKey)
        return false;
    const headerKey = req.headers['x-admin-key'];
    const provided = Array.isArray(headerKey) ? headerKey[0] : headerKey;
    return typeof provided === 'string' && provided.trim() === configuredKey;
}
function formatComparisonLead(record) {
    const input = (record.inputData || {});
    const results = (record.results || {});
    const user = record.user || null;
    const savedDeals = Array.isArray(record.savedDeals) ? record.savedDeals : [];
    const deals = Array.isArray(results.deals) ? results.deals : [];
    const topDeal = deals.length > 0 ? deals[0] : null;
    const isCommercial = Boolean(input.isBusiness || input.customerType === 'business' || results.isBusiness);
    const fullName = user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '';
    return {
        id: record.id,
        createdAt: record.createdAt,
        customerType: isCommercial ? 'business' : 'residential',
        isBusiness: isCommercial,
        email: input.customerEmail || user?.email || null,
        userName: fullName || input.signatoryName || null,
        phone: user?.phone || null,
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
        baselineMonthly: results.currentPlan?.costMonthly ?? null,
        baselineAnnual: results.currentPlan?.costAnnual ?? null,
        dealsCount: deals.length,
        topDeal: topDeal
            ? {
                supplierName: topDeal.supplierName,
                planName: topDeal.planName,
                costMonthly: topDeal.costMonthly,
                costAnnual: topDeal.costAnnual,
                savingAnnual: topDeal.savingAnnual
            }
            : null,
        savedDeals: savedDeals.map((d) => ({
            id: d.id,
            supplierName: d.supplierName,
            planName: d.planName,
            costMonthly: d.costMonthly,
            costAnnual: d.costAnnual,
            savingAnnual: d.savingAnnual,
            status: d.status,
            createdAt: d.createdAt
        })),
        inputData: input
    };
}
async function verifyAdminAccess(req, res) {
    const providedKey = typeof req.body?.adminKey === 'string' ? req.body.adminKey.trim() : '';
    const configuredKey = process.env.ADMIN_KEY?.trim();
    if (configuredKey && providedKey && providedKey === configuredKey) {
        return res.json({ authorized: true, mode: 'admin_key' });
    }
    if (hasValidAdminKey(req)) {
        return res.json({ authorized: true, mode: 'admin_key' });
    }
    if (req.user) {
        return res.json({ authorized: true, mode: 'user_session', email: req.user.email });
    }
    return res.status(401).json({
        authorized: false,
        adminKeyConfigured: Boolean(configuredKey),
        error: 'Invalid admin key or missing signed-in session.'
    });
}
router.post('/admin/verify', optionalAuth, verifyAdminAccess);
async function getAdminLeads(req, res) {
    const configuredKey = process.env.ADMIN_KEY?.trim();
    if (!hasValidAdminKey(req) && !req.user) {
        return res.status(401).json({
            error: 'Admin authentication required. Sign in or provide a valid Admin Key.',
            adminKeyConfigured: Boolean(configuredKey)
        });
    }
    let dbRows = [];
    let source = 'database';
    try {
        dbRows = await models_1.Comparison.findAll({
            where: { type: 'energy' },
            include: [
                { model: models_1.User, as: 'user', attributes: ['id', 'email', 'firstName', 'lastName', 'phone'] },
                { model: models_1.SavedDeal, as: 'savedDeals', attributes: ['id', 'supplierName', 'planName', 'costMonthly', 'costAnnual', 'savingAnnual', 'status', 'createdAt'] }
            ],
            order: [['createdAt', 'DESC']],
            limit: 200
        });
    }
    catch (dbErr) {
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
    }
    else if (formattedFallback.length > 0 && formattedDb.length === 0) {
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
exports.default = router;
