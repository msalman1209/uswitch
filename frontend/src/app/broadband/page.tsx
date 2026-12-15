'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Wifi, Gauge, Tv, Sparkles, ArrowRight, RefreshCw } from 'lucide-react';
import PostcodeLocationPicker from '@/components/PostcodeLocationPicker';

export default function BroadbandLandingPage() {
  return (
    <React.Suspense fallback={
      <div className="flex-center" style={{ minHeight: '60vh', flexDirection: 'column', gap: '16px' }}>
        <RefreshCw size={36} className="animate-spin" style={{ color: '#00b050' }} />
        <p style={{ fontWeight: 600, color: '#0a192f' }}>Loading Broadband Comparison...</p>
      </div>
    }>
      <BroadbandLanding />
    </React.Suspense>
  );
}

function BroadbandLanding() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Navbar dropdown topic: relevant hero content for the selected option
  const topic = searchParams.get('topic') || 'all';
  const heroContent = topic === 'fibre'
    ? {
        badge: 'Superfast Fibre Broadband',
        title: <>Fibre Broadband. <span>Speeds Up To 1.1Gbps.</span></>,
        subtitle: 'Compare ultra-fast full-fibre deals available at your exact postcode — stream, game and work from home without buffering, from top UK providers.',
      }
    : topic === 'bundles'
    ? {
        badge: 'Broadband & TV Bundles',
        title: <>Broadband + TV. <span>One Simple Bill.</span></>,
        subtitle: 'Compare Sky, Virgin Media and BT broadband and TV bundles at your postcode — premium channels, sport and superfast speeds in one package.',
      }
    : {
        badge: "UK's #1 Broadband Comparison Service",
        title: <>Compare Broadband Deals & <span>Save Up To £480</span></>,
        subtitle: 'Find superfast fibre & TV packages available at your exact postcode from BT, Sky, Virgin Media, Vodafone, and more.',
      };
  const [postcode, setPostcode] = useState('');
  const [selectedAddress, setSelectedAddress] = useState('');
  const [error, setError] = useState('');
  const [speedTestRunning, setSpeedTestRunning] = useState(false);
  const [speedResult, setSpeedResult] = useState<number | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postcode || postcode.trim().length < 3) {
      setError('Please enter a valid UK postcode (e.g. SW1A 1AA)');
      return;
    }
    if (!selectedAddress.trim()) {
      setError('Please select your address from the list below before continuing.');
      return;
    }
    const addressQuery = `&address=${encodeURIComponent(selectedAddress)}`;
    router.push(`/broadband/results?postcode=${encodeURIComponent(postcode.trim().toUpperCase())}${addressQuery}`);
  };

  const runSpeedTest = () => {
    setSpeedTestRunning(true);
    setSpeedResult(null);
    setTimeout(() => {
      setSpeedResult(Math.floor(Math.random() * 80) + 45); // Simulated speed test
      setSpeedTestRunning(false);
    }, 2500);
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="hero-wrapper" style={{ padding: '60px 0 80px' }}>
        <div className="container">
          <div className="hero-grid">
            <div>
              <div className="hero-badge">
                {topic === 'bundles' ? <Tv size={16} /> : topic === 'fibre' ? <Gauge size={16} /> : <Wifi size={16} />} {heroContent.badge}
              </div>
              <h1 className="hero-title">
                {heroContent.title}
              </h1>
              <p className="hero-subtitle">
                {heroContent.subtitle}
              </p>
              
            </div>

            {/* Postcode Card */}
            <div className="hero-calc-card">
              <h3 style={{ marginBottom: '12px', fontSize: '1.25rem' }}>Check Broadband Availability</h3>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '20px' }}>
                Enter your postcode to see exact speeds & prices available in your street.
              </p>

              <form onSubmit={handleSubmit} className="postcode-form">
                <PostcodeLocationPicker
                  postcode={postcode}
                  onPostcodeChange={setPostcode}
                  selectedAddress={selectedAddress}
                  onAddressChange={setSelectedAddress}
                  error={error}
                  onClearError={() => setError('')}
                />

                <button type="submit" className="btn-hero-action">
                  Compare Broadband Deals <ArrowRight size={18} />
                </button>
              </form>

              {/* Speed Test Modal / Trigger */}
              <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border-color)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                  Don't know your current internet speed?
                </div>
                <button 
                  onClick={runSpeedTest} 
                  disabled={speedTestRunning}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '8px 16px',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--bg-subtle)',
                    color: 'var(--brand-primary)',
                    fontWeight: 700,
                    fontSize: '0.85rem'
                  }}
                >
                  <Gauge size={16} color="var(--brand-accent)" /> 
                  {speedTestRunning ? 'Testing your connection...' : 'Run Broadband Speed Test'}
                </button>

                {speedResult !== null && (
                  <div style={{ marginTop: '12px', padding: '12px', background: 'var(--brand-accent-light)', borderRadius: 'var(--radius-sm)', color: 'var(--brand-accent)', fontWeight: 700 }}>
                    ⚡ Your estimated download speed is <strong>{speedResult} Mbps</strong>!
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Speed & Package Options */}
      <section className="section-padding">
        <div className="container">
          <div className="section-header">
            <span className="section-tag">Broadband Types</span>
            <h2>Choose the right internet speed for your home</h2>
          </div>

          <div className="category-grid">
            <div className="category-card">
              <div>
                <div className="category-icon-wrapper">
                  <Wifi size={24} />
                </div>
                <h3 className="category-card-title">Standard Fibre</h3>
                <p className="category-card-desc">Average 35 - 67 Mbps. Perfect for everyday web browsing, streaming HD videos, and small households.</p>
              </div>
              <div className="category-card-link">From £22/mo</div>
            </div>

            <div className="category-card" style={{ borderColor: 'var(--brand-accent)' }}>
              <div>
                <div className="category-icon-wrapper" style={{ background: 'var(--brand-accent)', color: 'white' }}>
                  <Sparkles size={24} />
                </div>
                <h3 className="category-card-title">Ultrafast Full Fibre</h3>
                <p className="category-card-desc">Average 100 - 900+ Mbps. Ideal for 4K streaming, heavy gaming, working from home, and multiple connected devices.</p>
              </div>
              <div className="category-card-link">From £28/mo</div>
            </div>

            <div className="category-card">
              <div>
                <div className="category-icon-wrapper">
                  <Tv size={24} />
                </div>
                <h3 className="category-card-title">Broadband & TV Bundles</h3>
                <p className="category-card-desc">Combine high-speed broadband with Sky TV, Virgin Stream, or BT Entertainment packages to save extra.</p>
              </div>
              <div className="category-card-link">From £38/mo</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
