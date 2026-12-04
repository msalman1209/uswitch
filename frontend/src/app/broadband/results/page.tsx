'use client';

import React, { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Wifi, ArrowRight, Filter } from 'lucide-react';

import { API_BASE } from '@/lib/api';

export default function BroadbandResultsPage() {
  return (
    <React.Suspense fallback={<div className="flex-center animate-pulse" style={{ height: '400px' }}>Loading deals...</div>}>
      <BroadbandResults />
    </React.Suspense>
  );
}

function BroadbandResults() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const postcode = searchParams.get('postcode') || 'SW1A 1AA';
  const address = searchParams.get('address') || '';

  const [loading, setLoading] = useState(true);
  const [deals, setDeals] = useState<any[]>([]);
  const [comparisonId, setComparisonId] = useState<number | null>(null);

  // Filters State
  const [minSpeed, setMinSpeed] = useState<number>(0);
  const [filterTvOnly, setFilterTvOnly] = useState(false);
  const [maxContractLength, setMaxContractLength] = useState<number>(24);
  const [sortBy, setSortBy] = useState<'recommended' | 'price' | 'speed'>('recommended');

  // Lead capture state (name + email + phone for the chosen deal)
  const [leadDeal, setLeadDeal] = useState<any | null>(null);
  const [leadOpen, setLeadOpen] = useState(false);
  const [leadSubmitted, setLeadSubmitted] = useState(false);
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState('');
  const [leadForm, setLeadForm] = useState({ contactName: '', customerEmail: '', contactPhone: '' });

  useEffect(() => {
    window.scrollTo(0, 0);
    async function fetchBroadbandDeals() {
      try {
        const response = await fetch(`${API_BASE}/comparisons/broadband`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${(localStorage.getItem('nexgen_token') || localStorage.getItem('uswitch_token')) || ''}`
          },
          body: JSON.stringify({
            postcode,
            currentProvider: 'BT',
            contractStatus: 'out-of-contract'
          })
        });
        const data = await response.json();
        setDeals(data.results.deals || []);
        setComparisonId(data.comparisonId);
      } catch (error) {
        console.error('Error fetching broadband deals:', error);
      } finally {
        setLoading(false);
      }
    }

    fetchBroadbandDeals();
  }, [postcode]);

  const handleOpenLead = (deal: any) => {
    setLeadDeal(deal);
    setLeadSubmitted(false);
    setLeadError('');
    setLeadOpen(true);
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = leadForm.contactName.trim();
    const email = leadForm.customerEmail.trim();
    const phone = leadForm.contactPhone.trim();
    if (!name) {
      setLeadError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setLeadError('Please enter a valid email address.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 7) {
      setLeadError('Please enter a valid phone number.');
      return;
    }
    setLeadSubmitting(true);
    setLeadError('');
    try {
      const token = (localStorage.getItem('nexgen_token') || localStorage.getItem('uswitch_token')) || '';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const response = await fetch(`${API_BASE}/comparisons/broadband/lead`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          comparisonId,
          postcode,
          address,
          contactName: name,
          customerEmail: email,
          contactPhone: phone,
          providerName: leadDeal?.providerName,
          planName: leadDeal?.planName,
          costMonthly: leadDeal?.costMonthly,
          speedMbps: leadDeal?.speedMbps,
          contractLength: leadDeal?.contractLength,
          setupCost: leadDeal?.setupCost || 0
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setLeadError(data?.error || 'Could not save your request. Please try again.');
        return;
      }
      setLeadSubmitted(true);
    } catch {
      setLeadError('Network error. Please check your connection and try again.');
    } finally {
      setLeadSubmitting(false);
    }
  };

  const filteredDeals = deals.filter(deal => {
    if (minSpeed > 0 && deal.speedMbps < minSpeed) return false;
    if (filterTvOnly && deal.type !== 'tv-bundle') return false;
    if (deal.contractLength > maxContractLength) return false;
    return true;
  });

  const sortedDeals = [...filteredDeals].sort((a, b) => {
    if (sortBy === 'price') return (a.costMonthly || 0) - (b.costMonthly || 0);
    if (sortBy === 'speed') return (b.speedMbps || 0) - (a.speedMbps || 0);
    return 0;
  });

  const bestPrice = filteredDeals.length > 0
    ? Math.min(...filteredDeals.map((d) => Number(d.costMonthly) || 0))
    : null;

  return (
    <div style={{ background: '#f8fafc', minHeight: 'calc(100vh - 76px)', padding: '40px 0' }}>
      <div className="container">
        {/* Results Banner */}
        <div style={{ background: '#ffffff', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '24px', marginBottom: '32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--brand-primary)' }}>
              Broadband packages for <span style={{ color: 'var(--brand-accent)' }}>{address || postcode}</span>
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '4px' }}>
              {address ? `${postcode} · ` : ''}We found {filteredDeals.length} available broadband & TV options in your neighborhood.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button onClick={() => router.push('/broadband')} style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--brand-accent)', padding: '8px 16px', borderRadius: 'var(--radius-full)', border: '1px solid var(--border-color)' }}>
              Change Postcode
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex-center animate-pulse" style={{ height: '300px', flexDirection: 'column', gap: '16px' }}>
            <Wifi size={48} color="var(--brand-accent)" />
            <h3>Checking speed coverage for {postcode}...</h3>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: '32px' }}>
            {/* Sidebar Filters */}
            <aside style={{ background: '#ffffff', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '24px', height: 'fit-content' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '1rem', marginBottom: '20px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
                <Filter size={18} color="var(--brand-accent)" /> Filter Broadband
              </div>

              {/* Speed Filter */}
              <div style={{ marginBottom: '24px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '12px' }}>
                  Minimum Speed
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {[
                    { label: 'Any Speed', val: 0 },
                    { label: 'Fibre (30+ Mbps)', val: 30 },
                    { label: 'Superfast (65+ Mbps)', val: 65 },
                    { label: 'Ultrafast (200+ Mbps)', val: 200 }
                  ].map((s) => (
                    <label key={s.val} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
                      <input type="radio" name="speed" checked={minSpeed === s.val} onChange={() => setMinSpeed(s.val)} />
                      <span>{s.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Package Type Filter */}
              <div style={{ marginBottom: '24px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '12px' }}>
                  Package Features
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600 }}>
                  <input type="checkbox" checked={filterTvOnly} onChange={(e) => setFilterTvOnly(e.target.checked)} />
                  <span>TV & Movie Bundles</span>
                </label>
              </div>

              {/* Contract Length */}
              <div style={{ marginBottom: '24px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>
                  Max Contract Term
                </label>
                <select
                  className="form-control"
                  style={{ width: '100%', padding: '10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', fontWeight: 600 }}
                  value={maxContractLength}
                  onChange={(e) => setMaxContractLength(parseInt(e.target.value))}
                >
                  <option value={24}>Up to 24 months</option>
                  <option value={18}>18 months or less</option>
                  <option value={12}>12 months or less</option>
                </select>
              </div>

              {/* Sort */}
              <div style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '8px' }}>
                  Sort By
                </label>
                <select
                  className="form-control"
                  style={{ width: '100%', padding: '10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', fontWeight: 600 }}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                >
                  <option value="recommended">Recommended</option>
                  <option value="price">Lowest Price First</option>
                  <option value="speed">Fastest Speed First</option>
                </select>
              </div>
            </aside>

            {/* Deals Column */}
            <div>
              {filteredDeals.length === 0 ? (
                <div style={{ background: 'white', padding: '40px', textAlign: 'center', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                  <h3>No deals match your filter criteria</h3>
                  <p style={{ color: 'var(--text-muted)', marginTop: '8px' }}>Try adjusting your speed or contract length filter options.</p>
                  <button onClick={() => { setMinSpeed(0); setFilterTvOnly(false); setMaxContractLength(24); }} className="btn-get-deal" style={{ marginTop: '16px' }}>
                    Reset Filters
                  </button>
                </div>
              ) : (
                sortedDeals.map((deal, idx) => (
                  <div key={idx} className="deal-card" style={bestPrice !== null && Number(deal.costMonthly) === bestPrice ? { border: '2px solid #00b050', position: 'relative' } : undefined}>
                    {bestPrice !== null && Number(deal.costMonthly) === bestPrice && (
                      <span style={{ position: 'absolute', top: '-12px', left: '20px', background: '#00b050', color: '#ffffff', fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', padding: '4px 12px', borderRadius: '999px', letterSpacing: '0.04em' }}>
                        Best Price
                      </span>
                    )}
                    {/* Provider Logo & Features */}
                    <div className="deal-provider-info">
                      <div className="provider-logo-badge">{deal.providerName}</div>
                      <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--brand-primary)' }}>{deal.planName}</span>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                        {deal.features?.map((feat: string, fidx: number) => (
                          <span key={fidx} style={{ fontSize: '0.7rem', padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-subtle)', color: 'var(--text-muted)', fontWeight: 600 }}>
                            ✓ {feat}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Specs Grid */}
                    <div className="deal-specs-grid">
                      <div className="spec-item">
                        <span className="spec-label">Avg Speed</span>
                        <span className="spec-value" style={{ color: 'var(--brand-accent)' }}>{deal.speedMbps} Mbps</span>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Contract</span>
                        <span className="spec-value">{deal.contractLength} Months</span>
                      </div>
                      <div className="spec-item">
                        <span className="spec-label">Setup Fee</span>
                        <span className="spec-value">{deal.setupCost === 0 ? 'FREE' : `£${deal.setupCost}`}</span>
                      </div>
                    </div>

                    {/* Price & Action */}
                    <div className="deal-price-col">
                      <div className="deal-price">
                        £{deal.costMonthly} <span>/mo</span>
                      </div>
                      <button onClick={() => handleOpenLead(deal)} className="btn-get-deal">
                        Get My Quotes <ArrowRight size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Get My Quotes — lead capture modal */}
      {leadOpen && leadDeal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', zIndex: 9999 }}>
          <div style={{ background: '#ffffff', borderRadius: '20px', maxWidth: '520px', width: '100%', padding: '28px', boxShadow: '0 20px 40px rgba(0,0,0,0.2)', position: 'relative' }}>
            <button
              type="button"
              onClick={() => setLeadOpen(false)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: '#f1f5f9', border: 'none', width: '32px', height: '32px', borderRadius: '50%', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}
            >
              ✕
            </button>
            {!leadSubmitted ? (
              <>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>Get my quotes</h3>
                <p style={{ fontSize: '0.9rem', color: '#64748b', marginBottom: '16px' }}>
                  <strong>{leadDeal.providerName} — {leadDeal.planName}</strong> · £{leadDeal.costMonthly}/mo · {leadDeal.speedMbps} Mbps · {postcode}
                </p>
                <form onSubmit={handleLeadSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>Your Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="John Smith"
                      value={leadForm.contactName}
                      onChange={(e) => setLeadForm({ ...leadForm, contactName: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>Email Address *</label>
                    <input
                      type="email"
                      required
                      placeholder="you@example.co.uk"
                      value={leadForm.customerEmail}
                      onChange={(e) => setLeadForm({ ...leadForm, customerEmail: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155', display: 'block', marginBottom: '4px' }}>Phone Number *</label>
                    <input
                      type="tel"
                      required
                      placeholder="07123 456789"
                      value={leadForm.contactPhone}
                      onChange={(e) => setLeadForm({ ...leadForm, contactPhone: e.target.value })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                  {leadError && (
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#dc2626', fontWeight: 600 }}>{leadError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={leadSubmitting}
                    style={{ width: '100%', padding: '14px', background: '#00b050', color: '#ffffff', fontSize: '0.95rem', fontWeight: 700, borderRadius: '10px', border: 'none', cursor: 'pointer', marginTop: '6px' }}
                  >
                    {leadSubmitting ? 'Saving...' : 'Request My Quotes →'}
                  </button>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8', textAlign: 'center' }}>No obligation. We will only contact you about this broadband quote.</p>
                </form>
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', fontSize: '1.8rem', fontWeight: 800 }}>✓</div>
                <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', marginBottom: '8px' }}>Thanks — we&apos;ll be in touch!</h3>
                <p style={{ fontSize: '0.9rem', color: '#64748b', lineHeight: 1.6, marginBottom: '20px' }}>
                  Thank you, <strong>{leadForm.contactName}</strong>. We are preparing your broadband quotes for <strong>{leadDeal.providerName} — {leadDeal.planName}</strong> and will contact you at <strong>{leadForm.customerEmail}</strong> shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setLeadOpen(false)}
                  style={{ padding: '10px 24px', background: '#06162c', color: '#ffffff', fontSize: '0.875rem', fontWeight: 700, borderRadius: '8px', border: 'none', cursor: 'pointer' }}
                >
                  Back to Results
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
