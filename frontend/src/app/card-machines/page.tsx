'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { 
  CreditCard, CheckCircle2, Star, Shield, ArrowRight, 
  Sparkles, Wifi, BatteryCharging, Clock, ChevronDown, Check, Building, RefreshCw
} from 'lucide-react';

import { API_BASE } from '@/lib/api';

interface CardDeal {
  id: string;
  name: string;
  provider: string;
  type: 'Countertop' | 'Portable' | 'Mobile' | 'Virtual';
  typeLabel: string;
  badge?: string;
  rate: string;
  monthlyFee: string;
  // Numeric values used by the cost calculator (headline rates as shown above).
  ratePct: number;
  ratePerTxnPence: number;
  monthlyFeeGbp: number | null; // null = fee on application (not a fixed amount)
  // Optional calculator rules, applied in estimateMonthlyCost.
  minMonthlyGbp?: number; // floor on the estimated monthly cost (e.g. a processing minimum)
  lowVolumeFeeGbp?: number; // extra fee charged when turnover is below lowVolumeThresholdGbp
  lowVolumeThresholdGbp?: number;
  quoteOnly?: boolean; // no published rate — show "quote only", exclude from cheapest ranking
  payoutTime: string;
  contract: string;
  connectivity: string;
  rating?: number; // omitted when no reliable rating is published
  reviews?: string;
  features: string[];
  bestFor: string;
  popular?: boolean;
}

const CARD_DEALS: CardDeal[] = [
  {
    id: 'dojo-go-max',
    name: 'Dojo Go Max',
    provider: 'Dojo',
    type: 'Portable',
    typeLabel: 'Portable & Mobile',
    badge: 'Best Blended Rate',
    popular: true,
    rate: '1.2% blended',
    monthlyFee: '£0/mo',
    ratePct: 1.2,
    ratePerTxnPence: 5,
    monthlyFeeGbp: 0,
    payoutTime: 'Next day, 7 days a week',
    contract: '12 months, then rolling',
    connectivity: 'Free 4G SIM + Wi-Fi',
    rating: 4.2,
    reviews: 'Trustpilot',
    features: [
      'Go Max £149 upfront or £25/mo; Pocket £239 or £20/mo; Wired £179 or £15/mo',
      '1.2% applies under £100k/year card turnover — custom rate above',
      'Accepts Amex, Apple Pay & Google Pay',
      'Essential plan free; Plus plan £11.99/mo for new customers'
    ],
    bestFor: 'Restaurants, Cafes, Pubs, Retail & Mobile Traders'
  },
  {
    id: 'teya-pro',
    name: 'Teya Pro',
    provider: 'Teya',
    type: 'Portable',
    typeLabel: 'Portable & Mobile',
    badge: 'No Monthly Fee',
    rate: 'From 1.59%',
    monthlyFee: '£0/mo',
    ratePct: 1.59,
    ratePerTxnPence: 0,
    monthlyFeeGbp: 0,
    lowVolumeFeeGbp: 29.99,
    lowVolumeThresholdGbp: 2500,
    payoutTime: 'Next day by 9am (incl. weekends)',
    contract: 'No lock-in',
    connectivity: '4G SIM + Wi-Fi',
    rating: 3.9,
    reviews: 'Editor rating',
    features: [
      'Free Teya Business Account included (0.5% cashback on card spending)',
      'Terminals from £89 + VAT (Teya Lite) or £179 + VAT (Teya Pro)',
      '1.90% on business, international & Amex cards',
      '£29.99 fee in months under £2,500 card turnover'
    ],
    bestFor: 'Cafes, salons, market traders & small retailers'
  },
  {
    id: 'paynt-terminal',
    name: 'Paynt Card Terminal',
    provider: 'Paynt',
    type: 'Portable',
    typeLabel: 'Portable & Mobile',
    badge: 'Rates on Application',
    rate: 'Custom rate',
    monthlyFee: 'On application',
    ratePct: 0,
    ratePerTxnPence: 0,
    monthlyFeeGbp: null,
    quoteOnly: true,
    payoutTime: 'Per your agreement',
    contract: 'Per agreement',
    connectivity: '4G + Wi-Fi (terminal dependent)',
    features: [
      'Card terminals, SoftPOS & mobile payments',
      'Virtual terminal, payment links & recurring payments',
      'Payment gateway, APIs & e-commerce plugins',
      'Free setup and support on the e-commerce gateway'
    ],
    bestFor: 'Retail, hospitality & service businesses'
  },
  {
    id: 'shift4-one',
    name: 'Shift4 One (SkyTab Solo)',
    provider: 'Shift4',
    type: 'Portable',
    typeLabel: 'Portable & Mobile',
    badge: 'Free First Terminal',
    rate: '1.25% blended',
    monthlyFee: '£0/mo',
    ratePct: 1.25,
    ratePerTxnPence: 0,
    monthlyFeeGbp: 0,
    minMonthlyGbp: 25,
    payoutTime: 'Next-day payouts',
    contract: '18 months, no early exit fees',
    connectivity: 'Built-in 4G + Wi-Fi',
    rating: 4.5,
    reviews: '1,461 Trustpilot reviews',
    features: [
      'First terminal free; extra terminals £14/mo',
      '1.25% under £10k/mo turnover; Amex 1.9%; custom above £10k',
      '£25 monthly processing minimum (card fees count towards it)',
      'No rental, no PCI charge, no hidden fees'
    ],
    bestFor: 'Takeaways, chippies, showmen & busy counters'
  },
  {
    id: 'zeller-terminal-2',
    name: 'Zeller Terminal 2',
    provider: 'Zeller',
    type: 'Countertop',
    typeLabel: 'Countertop & Portable',
    badge: 'Same-Day Settlement',
    rate: '1.3% flat',
    monthlyFee: '£0/mo',
    ratePct: 1.3,
    ratePerTxnPence: 0,
    monthlyFeeGbp: 0,
    payoutTime: 'Same day to Zeller Account; next business day to bank',
    contract: 'No contract',
    connectivity: 'Wi-Fi, 4G SIM, Ethernet & dock',
    rating: 4.2,
    reviews: 'Editor rating',
    features: [
      'Terminal 2 £149 + VAT; Terminal 1x with printer £99 + VAT',
      '1.99% on Amex, business & international cards; MOTO 1.5%',
      'Free POS Lite, split payments, tipping & digital receipts',
      'No monthly fee, no minimum volume, no chargeback fee'
    ],
    bestFor: 'Cafes, counters, salons & small retailers'
  }
];

export default function CardMachinesPage() {
  return (
    <React.Suspense fallback={
      <div className="flex-center" style={{ minHeight: '60vh', flexDirection: 'column', gap: '16px' }}>
        <RefreshCw size={36} className="animate-spin" style={{ color: '#00b050' }} />
        <p style={{ fontWeight: 600, color: '#0a192f' }}>Loading Card Machines...</p>
      </div>
    }>
      <CardMachinesContent />
    </React.Suspense>
  );
}

function CardMachinesContent() {
  const searchParams = useSearchParams();
  // Navbar dropdown topic: relevant hero content for the selected option
  const topic = searchParams.get('topic') || 'all';
  const heroContent = topic === 'countertop'
    ? {
        badge: 'Countertop Card Terminals',
        title: <>Countertop terminals. <span style={{ color: '#00b050' }}>Fast checkout, lower fees.</span></>,
        subtitle: <>Fixed till-point terminals for shops, cafes and salons — contactless, Apple & Google Pay built in, with rates from <strong style={{ color: '#ffffff' }}>1.2%</strong> and next-day settlement.</>,
      }
    : topic === 'portable'
    ? {
        badge: 'Portable & Mobile Card Readers',
        title: <>Take payments anywhere. <span style={{ color: '#00b050' }}>Wi-Fi & 4G readers.</span></>,
        subtitle: <>Portable readers for tableside, doorstep and on-the-go payments — no wires, no fixed till, with rates from <strong style={{ color: '#ffffff' }}>1.2%</strong> and next-day settlement.</>,
      }
    : topic === 'next-day-payouts'
    ? {
        badge: 'Next-Day Payouts',
        title: <>Get paid tomorrow. <span style={{ color: '#00b050' }}>Every single day.</span></>,
        subtitle: <>Compare card machines with <strong style={{ color: '#ffffff' }}>next-day settlement</strong> — including weekends with selected providers — so your takings hit your account fast, with no hidden merchant fees.</>,
      }
    : topic === 'virtual-pos'
    ? {
        badge: 'Virtual POS & Payment Links',
        title: <>Phone & online payments. <span style={{ color: '#00b050' }}>No terminal needed.</span></>,
        subtitle: <>Take secure card payments over the phone, by payment link or through your website with a virtual terminal — ideal for bookings, deposits and e-commerce.</>,
      }
    : {
        badge: 'UK Merchant Services & POS Comparison',
        title: <>Cut your card machine fees. <span style={{ color: '#00b050' }}>Boost your margins.</span></>,
        subtitle: <>Compare the UK&apos;s top card machines from Teya, Dojo, Paynt, Shift4 and Zeller. Rates from <strong style={{ color: '#ffffff' }}>1.2%</strong> blended, with <strong style={{ color: '#ffffff' }}>next-day settlement</strong> and no hidden merchant fees.</>,
      };
  const [filterType, setFilterType] = useState<string>('All');
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [selectedDealForQuote, setSelectedDealForQuote] = useState<CardDeal | null>(null);
  const [quoteSubmitted, setQuoteSubmitted] = useState(false);

  // Quote Form State
  const [formData, setFormData] = useState({
    businessName: '',
    contactName: '',
    email: '',
    phone: '',
    monthlyTurnover: '£10k - £25k',
    businessType: 'Retail'
  });
  const [quoteError, setQuoteError] = useState('');
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);

  // Comparison calculator — monthly card turnover & average transaction value
  const [turnover, setTurnover] = useState<number>(10000);
  const [avgTxn, setAvgTxn] = useState<number>(25);
  const [calcBusinessType, setCalcBusinessType] = useState('Retail Shop');
  // When the user arrives from the homepage tab, the details are already known —
  // show a compact summary instead of asking for them again.
  const [calcCollapsed, setCalcCollapsed] = useState(false);

  // Pre-fill the calculator from the homepage Card Machines tab (?turnover=&avgTxn=&businessType=)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const t = Number(params.get('turnover'));
    let prefilled = false;
    if (Number.isFinite(t) && t > 0) { setTurnover(t); prefilled = true; }
    const a = Number(params.get('avgTxn'));
    if (Number.isFinite(a) && a > 0) { setAvgTxn(a); prefilled = true; }
    const b = params.get('businessType');
    const businessTypes = ['Retail Shop', 'Restaurant / Cafe / Pub', 'Hair & Beauty Salon', 'Trades & Services', 'Taxi & Transport', 'Online & E-commerce'];
    if (b && businessTypes.includes(b)) { setCalcBusinessType(b); prefilled = true; }
    if (prefilled) setCalcCollapsed(true);
  }, []);

  // Estimated monthly cost from the headline rate + monthly fee.
  // Quote-only deals (no published rate) return null and are ranked last.
  // Teya's £29.99 low-volume fee and Shift4's £25 processing minimum are applied.
  const estimateMonthlyCost = (deal: CardDeal): number | null => {
    if (deal.quoteOnly) return null;
    const t = turnover > 0 ? turnover : 0;
    const a = avgTxn > 0 ? avgTxn : 1;
    const txns = t / a;
    let cost = t * deal.ratePct / 100 + txns * deal.ratePerTxnPence / 100 + (deal.monthlyFeeGbp ?? 0);
    if (deal.lowVolumeFeeGbp != null && deal.lowVolumeThresholdGbp != null && t < deal.lowVolumeThresholdGbp) {
      cost += deal.lowVolumeFeeGbp;
    }
    if (deal.minMonthlyGbp != null) {
      cost = Math.max(cost, deal.minMonthlyGbp);
    }
    return Math.round(cost * 100) / 100;
  };

  const filteredDeals = filterType === 'All'
    ? CARD_DEALS
    : CARD_DEALS.filter(d => d.type === filterType || d.typeLabel.includes(filterType));

  const sortedDeals = [...filteredDeals]
    .map((d) => ({ ...d, estMonthly: estimateMonthlyCost(d) }))
    .sort((a, b) => (a.estMonthly ?? Infinity) - (b.estMonthly ?? Infinity));
  const cheapestId = sortedDeals.find((d) => d.estMonthly !== null)?.id ?? null;

  // Only offer filter buttons for terminal types we actually list.
  const filterTypes = ['All', ...Array.from(new Set(CARD_DEALS.map((d) => d.type)))];

  const handleOpenQuote = (deal?: CardDeal) => {
    setSelectedDealForQuote(deal || null);
    setQuoteSubmitted(false);
    setQuoteError('');
    setFormData((prev) => ({ ...prev, businessType: calcBusinessType }));
    setQuoteModalOpen(true);
  };

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = formData.email.trim();
    const phone = formData.phone.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setQuoteError('Please enter a valid email address.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 7) {
      setQuoteError('Please enter a valid phone number.');
      return;
    }
    setQuoteSubmitting(true);
    setQuoteError('');
    try {
      const response = await fetch(`${API_BASE}/comparisons/card-machines/lead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: formData.businessName.trim(),
          contactName: formData.contactName.trim(),
          customerEmail: email,
          contactPhone: phone,
          businessType: formData.businessType,
          monthlyTurnover: formData.monthlyTurnover,
          monthlyTurnoverValue: turnover,
          avgTransactionValue: avgTxn,
          providerName: selectedDealForQuote?.provider || null,
          terminalName: selectedDealForQuote?.name || null,
          rate: selectedDealForQuote?.rate || null,
          monthlyFee: selectedDealForQuote?.monthlyFee || null,
          estMonthlyCost: selectedDealForQuote ? estimateMonthlyCost(selectedDealForQuote) : null
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setQuoteError(data?.error || 'Could not save your request. Please try again.');
        return;
      }
      setQuoteSubmitted(true);
    } catch {
      setQuoteError('Network error. Please check your connection and try again.');
    } finally {
      setQuoteSubmitting(false);
    }
  };

  return (
    <div style={{ background: '#f8fafc', minHeight: '100vh', paddingBottom: '80px' }}>
      
      {/* Hero Header */}
      <section style={{ 
        background: 'linear-gradient(180deg, #06162c 0%, #0d223f 100%)', 
        color: '#ffffff', 
        padding: '56px 0 64px',
        position: 'relative'
      }}>
        <div className="container" style={{ maxWidth: '1100px' }}>
          <div className="hero-grid" style={calcCollapsed ? { gridTemplateColumns: '1fr' } : undefined}>
            <div style={calcCollapsed ? { maxWidth: '720px' } : undefined}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                background: 'rgba(255, 255, 255, 0.1)',
                padding: '6px 14px',
                borderRadius: '999px',
                fontSize: '0.825rem',
                fontWeight: 600,
                color: '#a78bfa',
                marginBottom: '20px',
                border: '1px solid rgba(255, 255, 255, 0.15)'
              }}>
                <CreditCard size={15} /> {heroContent.badge}
              </div>

              <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3rem)', fontWeight: 800, lineHeight: 1.15, marginBottom: '16px', color: '#ffffff' }}>
                {heroContent.title}
              </h1>

              <p style={{ fontSize: '1.05rem', color: '#cbd5e1', lineHeight: 1.6, marginBottom: '28px' }}>
                {heroContent.subtitle}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', color: '#cbd5e1', fontSize: '0.875rem', fontWeight: 600 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><CheckCircle2 size={16} color="#00b050" /> Next-Day Settlement</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><CheckCircle2 size={16} color="#00b050" /> Contactless, Apple & Google Pay</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><CheckCircle2 size={16} color="#00b050" /> No Hidden PCI / Exit Fees</span>
              </div>
            </div>

            {/* Cost Calculator — in the hero so the comparison starts on the main page.
                Hidden when arriving from the homepage tab with details already added. */}
            {!calcCollapsed && (
            <div className="hero-calc-card">
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
                Work out your cheapest machine
              </h2>
              {calcCollapsed && (
                <>
                  <p style={{ fontSize: '0.875rem', color: '#64748b', marginBottom: '12px' }}>
                    Showing your cheapest machines for:
                  </p>
                  <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '12px 14px', marginBottom: '12px', fontSize: '0.9rem', color: '#0f172a', fontWeight: 600 }}>
                    £{turnover.toLocaleString()} / month turnover · £{avgTxn} average transaction · {calcBusinessType}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCalcCollapsed(false)}
                    style={{ background: 'transparent', border: 'none', padding: 0, color: '#00b050', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer', marginBottom: '6px' }}
                  >
                    Change details →
                  </button>
                </>
              )}
              <p style={{ fontSize: '0.875rem', color: '#64748b', marginBottom: '18px', display: calcCollapsed ? 'none' : 'block' }}>
                Enter your card turnover and we will estimate each terminal&apos;s monthly cost and rank them cheapest first — like MoneySuperMarket&apos;s comparison.
              </p>
              <div style={{ display: calcCollapsed ? 'none' : 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Monthly Card Turnover (£)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={turnover}
                    onChange={(e) => setTurnover(Number(e.target.value) || 0)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Average Transaction Value (£)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={avgTxn}
                    onChange={(e) => setAvgTxn(Number(e.target.value) || 1)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                    Business Type
                  </label>
                  <select
                    value={calcBusinessType}
                    onChange={(e) => setCalcBusinessType(e.target.value)}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  >
                    <option>Retail Shop</option>
                    <option>Restaurant / Cafe / Pub</option>
                    <option>Hair & Beauty Salon</option>
                    <option>Trades & Services</option>
                    <option>Taxi & Transport</option>
                    <option>Online & E-commerce</option>
                  </select>
                </div>
              </div>
              <p style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '12px', marginBottom: 0 }}>
                Estimates use the headline rates shown. Paynt is quote-only, so it has no estimate. Teya adds £29.99 in months under £2,500 turnover; Shift4 has a £25 monthly processing minimum. Your actual rate may vary.
              </p>
            </div>
            )}
          </div>
        </div>
      </section>

      {/* Filter Tabs & Content */}
      <div className="container" style={{ maxWidth: '1100px', marginTop: '-24px', position: 'sticky', top: '84px', zIndex: 10 }}>
        <div style={{
          background: '#ffffff',
          borderRadius: '16px',
          padding: '16px 20px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.06)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          marginBottom: '28px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>Filter by Type:</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {filterTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterType(t)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    fontSize: '0.825rem',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    background: filterType === t ? '#06162c' : '#f1f5f9',
                    color: filterType === t ? '#ffffff' : '#64748b',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {t === 'All' ? 'All Terminals' : t}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleOpenQuote()}
            style={{
              padding: '10px 18px',
              borderRadius: '10px',
              background: '#00b050',
              color: '#ffffff',
              fontSize: '0.85rem',
              fontWeight: 700,
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 4px 12px rgba(0,176,80,0.3)'
            }}
          >
            <Sparkles size={16} /> Get Custom Merchant Quote
          </button>
        </div>

        {/* Deals Cards List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {sortedDeals.map((deal) => (
            <div
              key={deal.id}
              style={{
                background: '#ffffff',
                borderRadius: '16px',
                border: deal.popular ? '2px solid #00b050' : '1px solid #e2e8f0',
                padding: '24px',
                boxShadow: '0 4px 16px rgba(0,0,0,0.04)',
                position: 'relative'
              }}
            >
              {deal.badge && (
                <div style={{
                  position: 'absolute',
                  top: '-12px',
                  left: '24px',
                  background: deal.popular ? '#00b050' : '#06162c',
                  color: '#ffffff',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  padding: '4px 12px',
                  borderRadius: '999px',
                  letterSpacing: '0.04em'
                }}>
                  {deal.badge}
                </div>
              )}

              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '24px',
                alignItems: 'center'
              }}>
                {/* Column 1: Provider & Basic Details */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', marginTop: deal.badge ? '6px' : '0' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#8b5cf6', background: '#f5f3ff', padding: '3px 8px', borderRadius: '6px' }}>
                      {deal.typeLabel}
                    </span>
                    {deal.rating != null && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
                        <Star size={13} fill="#eab308" color="#eab308" /> {deal.rating} ({deal.reviews})
                      </span>
                    )}
                  </div>

                  <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
                    {deal.name}
                  </h3>

                  <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '14px' }}>
                    <strong>Ideal for:</strong> {deal.bestFor}
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.8rem', color: '#475569' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Clock size={14} color="#00b050" /> {deal.payoutTime}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Wifi size={14} color="#0284c7" /> {deal.connectivity}
                    </span>
                  </div>
                </div>

                {/* Column 2: Features list */}
                <div>
                  <div style={{ fontSize: '0.825rem', fontWeight: 700, color: '#0f172a', marginBottom: '8px' }}>
                    Key Features & Inclusions:
                  </div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {deal.features.map((feat, i) => (
                      <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.825rem', color: '#334155' }}>
                        <Check size={14} color="#00b050" style={{ flexShrink: 0 }} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Column 3: Pricing & Action Button */}
                <div style={{
                  background: '#f8fafc',
                  padding: '20px',
                  borderRadius: '12px',
                  border: deal.id === cheapestId ? '2px solid #00b050' : '1px solid #e2e8f0',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: '10px'
                }}>
                  {deal.id === cheapestId && (
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#16a34a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      ★ Cheapest for you
                    </span>
                  )}
                  <div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                      Transaction Fee
                    </span>
                    <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#00b050' }}>
                      {deal.rate}
                    </div>
                  </div>

                  <div style={{ fontSize: '0.85rem', color: '#0f172a', fontWeight: 700 }}>
                    {deal.quoteOnly || deal.estMonthly === null ? (
                      <>Quote only — rate on application</>
                    ) : (
                      <>
                        Est. £{deal.estMonthly.toFixed(2)}/mo at £{turnover.toLocaleString()} turnover
                        {deal.monthlyFeeGbp === null && (
                          <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>+ monthly fee on application</span>
                        )}
                        {deal.lowVolumeFeeGbp != null && turnover < (deal.lowVolumeThresholdGbp ?? 0) && (
                          <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>incl. £{deal.lowVolumeFeeGbp.toFixed(2)} low-volume fee (turnover under £{(deal.lowVolumeThresholdGbp ?? 0).toLocaleString()})</span>
                        )}
                      </>
                    )}
                  </div>

                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    Monthly fee: <strong style={{ color: '#0f172a' }}>{deal.monthlyFee}</strong> • {deal.contract}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenQuote(deal)}
                    style={{
                      width: '100%',
                      padding: '12px',
                      background: '#06162c',
                      color: '#ffffff',
                      fontSize: '0.9rem',
                      fontWeight: 700,
                      borderRadius: '8px',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    Select Terminal <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Informational Guidance Box */}
        <div style={{
          marginTop: '48px',
          background: '#ffffff',
          borderRadius: '16px',
          padding: '32px',
          border: '1px solid #e2e8f0'
        }}>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', marginBottom: '16px' }}>
            Why Compare Card Machines with NexGen Power Solutions?
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '24px' }}>
            <div>
              <div style={{ fontWeight: 700, color: '#00b050', marginBottom: '6px' }}>
                ✓ Low Blended Rates
              </div>
              <p style={{ fontSize: '0.875rem', color: '#64748b', lineHeight: 1.5 }}>
                Rates from 1.2% blended (Dojo) to 1.59% flat (Teya) — a big drop from the 1.75% pay-as-you-go rates most small businesses pay.
              </p>
            </div>
            <div>
              <div style={{ fontWeight: 700, color: '#00b050', marginBottom: '6px' }}>
                ✓ Next-Day Payouts
              </div>
              <p style={{ fontSize: '0.875rem', color: '#64748b', lineHeight: 1.5 }}>
                Most of our suppliers settle the next day, seven days a week — Zeller even settles the same day into its business account.
              </p>
            </div>
            <div>
              <div style={{ fontWeight: 700, color: '#00b050', marginBottom: '6px' }}>
                ✓ No Monthly Fee Options
              </div>
              <p style={{ fontSize: '0.875rem', color: '#64748b', lineHeight: 1.5 }}>
                Teya, Shift4 and Zeller charge £0 a month in plan fees — you only pay when you take a payment, with no rental on most plans.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Quote / Apply Modal */}
      {quoteModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          zIndex: 9999
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '20px',
            maxWidth: '520px',
            width: '100%',
            padding: '28px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            position: 'relative'
          }}>
            <button
              type="button"
              onClick={() => setQuoteModalOpen(false)}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                background: '#f1f5f9',
                border: 'none',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748b'
              }}
            >
              ✕
            </button>

            {!quoteSubmitted ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: '#f5f3ff', color: '#8b5cf6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CreditCard size={20} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                      {selectedDealForQuote ? `Apply for ${selectedDealForQuote.name}` : 'Get Custom Card Machine Quote'}
                    </h3>
                    <p style={{ fontSize: '0.825rem', color: '#64748b' }}>
                      Free comparison with zero obligation. Guaranteed lowest rate.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleQuoteSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '16px' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                      Business Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Manchester Bistro Ltd"
                      value={formData.businessName}
                      onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.9rem'
                      }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                        Business Type
                      </label>
                      <select
                        value={formData.businessType}
                        onChange={(e) => setFormData({ ...formData, businessType: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.85rem'
                        }}
                      >
                        <option>Retail Shop</option>
                        <option>Restaurant / Cafe / Pub</option>
                        <option>Hair & Beauty Salon</option>
                        <option>Trades & Services</option>
                        <option>Taxi & Transport</option>
                        <option>Online & E-commerce</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                        Monthly Card Turnover
                      </label>
                      <select
                        value={formData.monthlyTurnover}
                        onChange={(e) => setFormData({ ...formData, monthlyTurnover: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.85rem'
                        }}
                      >
                        <option>Under £5,000 / mo</option>
                        <option>£5,000 - £15,000 / mo</option>
                        <option>£15,000 - £40,000 / mo</option>
                        <option>£40,000 - £100,000 / mo</option>
                        <option>£100,000+ / mo</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                        Contact Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="John Smith"
                        value={formData.contactName}
                        onChange={(e) => setFormData({ ...formData, contactName: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.9rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="07123 456789"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '10px 14px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.9rem'
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="manager@mybusiness.co.uk"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.9rem'
                      }}
                    />
                  </div>

                  {quoteError && (
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#dc2626', fontWeight: 600 }}>{quoteError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={quoteSubmitting}
                    style={{
                      width: '100%',
                      padding: '14px',
                      background: '#00b050',
                      color: '#ffffff',
                      fontSize: '0.95rem',
                      fontWeight: 700,
                      borderRadius: '10px',
                      border: 'none',
                      cursor: 'pointer',
                      boxShadow: '0 4px 14px rgba(0,176,80,0.3)',
                      marginTop: '6px'
                    }}
                  >
                    {quoteSubmitting ? 'Saving...' : 'Submit & Reveal Custom Rates →'}
                  </button>
                </form>
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                  <CheckCircle2 size={36} />
                </div>
                <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>
                  Quote Request Received!
                </h3>
                <p style={{ fontSize: '0.9rem', color: '#64748b', lineHeight: 1.6, marginBottom: '20px' }}>
                  Thank you, <strong>{formData.contactName}</strong>. Our UK merchant specialist is preparing your bespoke rate comparison for <strong>{formData.businessName}</strong>. We will email your formal quote package to <strong>{formData.email}</strong> shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setQuoteModalOpen(false)}
                  style={{
                    padding: '10px 24px',
                    background: '#06162c',
                    color: '#ffffff',
                    fontSize: '0.875rem',
                    fontWeight: 700,
                    borderRadius: '8px',
                    border: 'none',
                    cursor: 'pointer'
                  }}
                >
                  Close Window
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

