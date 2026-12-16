'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Wifi, Zap, CreditCard, ArrowRight,
  Shield, ChevronRight, Building, Home
} from 'lucide-react';
import PostcodeLocationPicker from '@/components/PostcodeLocationPicker';
import { BUSINESS_TYPE_GROUPS } from '@/lib/businessTypes';

export default function HomePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'energy' | 'broadband' | 'card-machines'>('energy');
  const [postcode, setPostcode] = useState('');
  const [selectedAddress, setSelectedAddress] = useState('');
  const [postcodeError, setPostcodeError] = useState('');
  const [customerType, setCustomerType] = useState<'residential' | 'business'>('business');
  const [cardTurnover, setCardTurnover] = useState(10000);
  const [cardAvgTxn, setCardAvgTxn] = useState(25);
  const [cardBusinessType, setCardBusinessType] = useState('Retail Shop');
  const [cardError, setCardError] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handlePostcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPostcode = postcode.trim().toUpperCase();
    if (!cleanPostcode) {
      setPostcodeError('Please enter your UK postcode first.');
      return;
    }
    if (!selectedAddress.trim()) {
      setPostcodeError('Please select your address from the list below before continuing.');
      return;
    }
    const addressQuery = `&address=${encodeURIComponent(selectedAddress)}`;

    if (activeTab === 'broadband') {
      router.push(`/broadband/results?postcode=${encodeURIComponent(cleanPostcode)}${addressQuery}`);
    } else {
      router.push(`/energy/journey?postcode=${encodeURIComponent(cleanPostcode)}&fuel=both&type=${customerType}${addressQuery}`);
    }
  };

  const handleCardMachinesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardTurnover || cardTurnover <= 0) {
      setCardError('Please enter a monthly card turnover above £0.');
      return;
    }
    if (!cardAvgTxn || cardAvgTxn <= 0) {
      setCardError('Please enter an average transaction value above £0.');
      return;
    }
    setCardError('');
    const params = new URLSearchParams({
      turnover: String(cardTurnover),
      avgTxn: String(cardAvgTxn),
      businessType: cardBusinessType
    });
    router.push(`/card-machines?${params.toString()}`);
  };

  const categories = [
    {
      id: 'energy',
      title: 'Gas & Electricity',
      desc: 'Switch energy suppliers in under 5 minutes and lock in fixed, green rates.',
      icon: <Zap size={28} />,
      badge: 'Fixed & Green Tariffs',
      href: '/energy',
      color: '#00b050'
    },
    {
      id: 'broadband',
      title: 'Broadband & TV',
      desc: 'Compare superfast fibre broadband & TV bundles from Sky, Virgin, BT and more.',
      icon: <Wifi size={28} />,
      badge: 'Save up to £480/yr',
      href: '/broadband',
      color: '#0284c7'
    },
    {
      id: 'card-machines',
      title: 'Card Machines & POS',
      desc: 'Compare low-rate UK card machines, contactless terminals, and merchant accounts with next-day payout.',
      icon: <CreditCard size={28} />,
      badge: 'From 0.29% Transaction Fee',
      href: '/card-machines',
      color: '#8b5cf6'
    }
  ];

  const topDeals = [
    {
      category: 'Broadband',
      provider: 'Virgin Media',
      title: 'M250 Fibre Broadband',
      speed: '264 Mbps',
      contract: '18 Months',
      price: '28.00',
      tag: 'Best Speed Deal'
    },
    {
      category: 'Broadband',
      provider: 'Sky',
      title: 'Ultrafast Fibre + Sky TV',
      speed: '145 Mbps',
      contract: '18 Months',
      price: '39.00',
      tag: 'Popular Bundle'
    }
  ];

  const faqs = [
    {
      q: 'Is NexGen Power Solutions completely free to use?',
      a: 'Yes, NexGen Power Solutions is 100% free for customers. We earn a commission from energy suppliers, broadband providers, and financial institutions when you successfully switch through our site.'
    }, 
    {
      q: 'Will my energy or broadband connection be interrupted when I switch?',
      a: 'No! Your physical supply remains continuous. There is no downtime or loss of power/internet connection during the switching process.'
    },
    {
      q: 'How long does a broadband switch take?',
      a: 'Most broadband switches take around 10 to 14 working days. Your new provider will handle transferring your line and contacting your old provider for you.'
    },
    {
      q: 'What is the NexTrack Energy Tracker?',
      a: 'NexTrack is NexGen Power Solutions’ free smart meter app integration. It securely syncs with your smart meter to show your real-time electricity and gas usage, spot spikes, and recommend personalized lower tariffs.'
    }
  ];

  return (
    <div>
      {/* Hero Section */}
      <section className="hero-wrapper">
        <div className="container">
          <div className="hero-grid">
            {/* Left Content */}
            <div>
              <div className="hero-badge">
                <Shield size={16} /> Ofgem Accredited & UK's Trusted Utilities Comparison Service
              </div>
              <h1 className="hero-title">
                Switch household bills. <span>Save hundreds.</span>
              </h1>
              <p className="hero-subtitle">
                Join thousands of UK businesses and homes who have saved money on Gas, Electricity, Broadband & Card Machines with NexGen Power Solutions.
              </p>

            </div>

            {/* Right Interactive Calculator Card */}
            <div className="hero-calc-card">
              <div className="calc-tab-list">
                <button 
                  type="button"
                  className={`calc-tab-btn ${activeTab === 'energy' ? 'active' : ''}`}
                  onClick={() => setActiveTab('energy')}
                >
                  <Zap size={15} /> Energy
                </button>
                <button 
                  type="button"
                  className={`calc-tab-btn ${activeTab === 'broadband' ? 'active' : ''}`}
                  onClick={() => setActiveTab('broadband')}
                >
                  <Wifi size={15} /> Broadband
                </button>
                <button 
                  type="button"
                  className={`calc-tab-btn ${activeTab === 'card-machines' ? 'active' : ''}`}
                  onClick={() => setActiveTab('card-machines')}
                >
                  <CreditCard size={15} /> Card Machines
                </button>
              </div>

              {/* Energy Customer Type (Business vs Home) */}
              {activeTab === 'energy' && (
                <div className="calc-subtab-list">
                  <button
                    type="button"
                    onClick={() => setCustomerType('business')}
                    className={`calc-subtab-btn ${customerType === 'business' ? 'active-business' : ''}`}
                  >
                    <Building size={14} /> Business Energy
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerType('residential')}
                    className={`calc-subtab-btn ${customerType === 'residential' ? 'active-residential' : ''}`}
                  >
                    <Home size={14} /> Home Energy
                  </button>
                </div>
              )}

              {activeTab === 'card-machines' ? (
                <form onSubmit={handleCardMachinesSubmit} className="postcode-form">
                  <p style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 4px' }}>
                    Enter your card turnover to compare machines
                  </p>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                      Monthly Card Turnover (£)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cardTurnover}
                      onChange={(e) => setCardTurnover(Number(e.target.value) || 0)}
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
                      value={cardAvgTxn}
                      onChange={(e) => setCardAvgTxn(Number(e.target.value) || 1)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>
                      Business Type
                    </label>
                    <select
                      value={cardBusinessType}
                      onChange={(e) => setCardBusinessType(e.target.value)}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                    >
                      {BUSINESS_TYPE_GROUPS.map((group) => (
                        <optgroup key={group.label} label={group.label}>
                          {group.types.map((type) => (
                            <option key={type} value={type}>{type}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  {cardError && (
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#dc2626', fontWeight: 600 }}>{cardError}</p>
                  )}
                  <button type="submit" className="btn-hero-action">
                    Compare Card Machines Deals <ArrowRight size={18} />
                  </button>
                </form>
              ) : (
                <form onSubmit={handlePostcodeSubmit} className="postcode-form">
                  <PostcodeLocationPicker
                    postcode={postcode}
                    onPostcodeChange={setPostcode}
                    selectedAddress={selectedAddress}
                    onAddressChange={setSelectedAddress}
                    customerType={activeTab === 'energy' ? customerType : 'residential'}
                    label="Enter your UK Postcode to compare deals in your area"
                    error={postcodeError}
                    onClearError={() => setPostcodeError('')}
                  />

                  <button type="submit" className="btn-hero-action">
                    Compare {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} Deals <ArrowRight size={18} />
                  </button>
                </form>
              )}

              <div className="calc-guarantee">
                <Shield size={14} color="#00b050" /> Takes under 2 minutes • 100% Free Service
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Category Services Grid */}
      <section className="section-padding">
        <div className="container">
          <div className="section-header">
            <span className="section-tag">Compare Services</span>
            <h2>One platform for all your household bills</h2>
            <p className="section-subtitle">
              Select a service below to start comparing rates, checking availability, and locking in lower prices today.
            </p>
          </div>

          <div className="category-grid">
            {categories.map((cat) => (
              <Link key={cat.id} href={cat.href} className="category-card">
                <div>
                  <div className="category-card-top">
                    <div className="category-icon-wrapper" style={{ color: cat.color, background: `${cat.color}15` }}>
                      {cat.icon}
                    </div>
                    <span className="category-badge" style={{ color: cat.color, background: `${cat.color}15` }}>
                      {cat.badge}
                    </span>
                  </div>
                  <h3 className="category-card-title">{cat.title}</h3>
                  <p className="category-card-desc">{cat.desc}</p>
                </div>
                <div className="category-card-link">
                  Compare Deals <ChevronRight size={16} />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Deals Teaser Section */}
      <section className="section-padding deals-section">
        <div className="container">
          <div className="section-header">
            <span className="section-tag">Popular Deals</span>
            <h2>Top Recommended Household Offers</h2>
            <p className="section-subtitle">Hand-picked broadband and mobile packages with maximum customer satisfaction.</p>
          </div>

          <div>
            {topDeals.map((deal, idx) => (
              <div key={idx} className="deal-card">
                <div className="deal-provider-info">
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--brand-accent)', textTransform: 'uppercase' }}>
                    {deal.category} • {deal.tag}
                  </span>
                  <div className="provider-logo-badge">{deal.provider}</div>
                </div>

                <div className="deal-specs-grid">
                  <div className="spec-item">
                    <span className="spec-label">Package</span>
                    <span className="spec-value">{deal.title}</span>
                  </div>
                  <div className="spec-item">
                    <span className="spec-label">Speed / Data</span>
                    <span className="spec-value">{deal.speed}</span>
                  </div>
                  <div className="spec-item">
                    <span className="spec-label">Contract</span>
                    <span className="spec-value">{deal.contract}</span>
                  </div>
                </div>

                <div className="deal-price-col">
                  <div className="deal-price">
                    £{deal.price} <span>/mo</span>
                  </div>
                  <Link href="/broadband" className="btn-get-deal">
                    View Deal
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust & Provider Logos */}
      <section className="section-padding">
        <div className="container" style={{ textAlign: 'center' }}>
          <h3 className="trust-logos-title">
            Compare leading UK providers in one place
          </h3>
          <div className="trust-logos">
            <span className="trust-logo-item" style={{ color: '#64748b' }}>VIRGIN MEDIA</span>
            <span className="trust-logo-item" style={{ color: '#64748b' }}>SKY</span>
            <span className="trust-logo-item" style={{ color: '#64748b' }}>BT FIBRE</span>
            <span className="trust-logo-item" style={{ color: '#64748b' }}>OCTOPUS ENERGY</span>
          </div>
        </div>
      </section>

      {/* FAQs Section */}
      <section className="section-padding" style={{ background: '#ffffff', borderTop: '1px solid var(--border-color)' }}>
        <div className="container" style={{ maxWidth: '800px' }}>
          <div className="section-header">
            <span className="section-tag">Help & FAQs</span>
            <h2>Frequently Asked Questions</h2>
          </div>

          <div className="faq-list">
            {faqs.map((faq, index) => (
              <div key={index} className="faq-item">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === index ? null : index)}
                  className="faq-button"
                  aria-expanded={openFaq === index}
                >
                  {faq.q}
                  <ChevronRight
                    size={20}
                    style={{
                      transform: openFaq === index ? 'rotate(90deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease',
                      flexShrink: 0
                    }}
                  />
                </button>
                {openFaq === index && (
                  <div className="faq-answer">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
