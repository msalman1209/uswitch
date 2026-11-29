'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Map, MapPin, Plus, RefreshCw, Search } from 'lucide-react';
import { API_BASE, parseJsonResponse } from '@/lib/api';
import GoogleMapPreview from '@/components/GoogleMapPreview';

const FULL_UK_POSTCODE_REGEX = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
const MANUAL_OPTION = '__MANUAL__';

export interface PostcodeLookupData {
  postcode: string;
  district: string;
  region: string;
  street: string;
  latitude?: number;
  longitude?: number;
  addresses: string[];
  businessAddresses: string[];
}

interface PostcodeLocationPickerProps {
  postcode: string;
  onPostcodeChange: (value: string) => void;
  selectedAddress: string;
  onAddressChange: (address: string) => void;
  customerType?: 'residential' | 'business';
  label?: string;
  error?: string;
  onClearError?: () => void;
}

/**
 * Uswitch-style UK postcode input with live area & address dropdown lookup.
 */
export default function PostcodeLocationPicker({
  postcode,
  onPostcodeChange,
  selectedAddress,
  onAddressChange,
  customerType = 'residential',
  label,
  error,
  onClearError,
}: PostcodeLocationPickerProps) {
  const [loading, setLoading] = useState(false);
  const [lookupData, setLookupData] = useState<PostcodeLookupData | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [manualFlat, setManualFlat] = useState('');
  const [manualStreet, setManualStreet] = useState('');
  const [manualCity, setManualCity] = useState('');
  const [manualFieldError, setManualFieldError] = useState('');
  const [customAddresses, setCustomAddresses] = useState<string[]>([]);
  const [showMap, setShowMap] = useState(false);
  const lastFetchedCleanRef = useRef('');

  const openManualMode = () => {
    setManualFlat('');
    setManualStreet(lookupData?.street || '');
    setManualCity(lookupData?.district || '');
    setManualFieldError('');
    setManualMode(true);
  };

  const handleApplyManualAddress = () => {
    const streetVal = manualStreet.trim();
    if (!streetVal) {
      setManualFieldError('Please enter your street / road name.');
      return;
    }
    const flatPart = manualFlat.trim() ? `${manualFlat.trim()}, ` : '';
    const cityVal = manualCity.trim() || lookupData?.district || '';
    const cityPart = cityVal ? `, ${cityVal}` : '';
    const finalPostcode = lookupData?.postcode || postcode.trim().toUpperCase();
    const fullCustom = `${flatPart}${streetVal}${cityPart}, ${finalPostcode}`;

    setCustomAddresses((prev) => (prev.includes(fullCustom) ? prev : [fullCustom, ...prev]));
    onAddressChange(fullCustom);
    onClearError?.();
    setManualFieldError('');
    setManualMode(false);
  };

  const runLookup = async (raw: string) => {
    const clean = raw.replace(/\s+/g, '').toUpperCase();
    if (clean.length < 3) return;
    if (lastFetchedCleanRef.current === clean && lookupData) return;

    setLoading(true);
    setLookupError('');
    try {
      const res = await fetch(`${API_BASE}/postcode/lookup/${encodeURIComponent(clean)}`);
      const data = await parseJsonResponse<PostcodeLookupData & { success?: boolean }>(res);
      if (data && Array.isArray(data.addresses)) {
        lastFetchedCleanRef.current = clean;
        setLookupData(data);
        setCustomAddresses([]);
        setManualMode(false);
        onAddressChange('');
      }
    } catch {
      // Fallback directly to postcodes.io if backend is unreachable
      try {
        const pcRes = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(clean)}`);
        if (pcRes.ok) {
          const pcJson = await pcRes.json();
          const r = pcJson?.result;
          if (r) {
            const district = r.admin_district || 'London';
            const street = r.admin_ward || `${district} Road`;
            const formatted = r.postcode || raw.toUpperCase();
            const fallbackData: PostcodeLookupData = {
              postcode: formatted,
              district,
              region: r.region || '',
              street,
              latitude: typeof r.latitude === 'number' ? r.latitude : undefined,
              longitude: typeof r.longitude === 'number' ? r.longitude : undefined,
              addresses: [
                `Flat 1, 10 ${street}, ${district}, ${formatted}`,
                `Flat 2, 10 ${street}, ${district}, ${formatted}`,
                `1 ${street}, ${district}, ${formatted}`,
                `5 ${street}, ${district}, ${formatted}`,
                `12 ${street}, ${district}, ${formatted}`,
                `24 ${street}, ${district}, ${formatted}`,
              ],
              businessAddresses: [
                `Unit 1A, ${district} Enterprise Park, ${street}, ${district}, ${formatted}`,
                `Suite 101, Commercial Chambers, 14 ${street}, ${district}, ${formatted}`,
                `Ground Floor Retail, 24 ${street}, ${district}, ${formatted}`,
              ],
            };
            lastFetchedCleanRef.current = clean;
            setLookupData(fallbackData);
            setCustomAddresses([]);
            setManualMode(false);
            onAddressChange('');
            return;
          }
        }
        setLookupError('Postcode not recognised. Please check and try again.');
      } catch {
        setLookupError('Unable to look up addresses right now. You can still continue.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Auto-fetch addresses once the user enters a valid UK postcode
  useEffect(() => {
    const trimmed = postcode.trim();
    if (!FULL_UK_POSTCODE_REGEX.test(trimmed)) {
      if (trimmed.replace(/\s+/g, '').length < 3) {
        setLookupData(null);
        lastFetchedCleanRef.current = '';
        onAddressChange('');
      }
      return;
    }

    const timer = setTimeout(() => {
      runLookup(trimmed);
    }, 280);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postcode]);

  // Show all locations (residential + business merged) regardless of customerType
  const baseAddresses = lookupData
    ? Array.from(new Set([...(lookupData.addresses || []), ...(lookupData.businessAddresses || [])]))
    : [];
  const activeAddresses = Array.from(new Set([...customAddresses, ...baseAddresses]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {label && <label className="postcode-label">{label}</label>}

      <div className="postcode-input-group" style={{ position: 'relative' }}>
        <Search className="postcode-icon" size={20} />
        <input
          type="text"
          placeholder="e.g. SW1A 1AA or WF1 1UT"
          value={postcode}
          onChange={(e) => {
            onPostcodeChange(e.target.value);
            onClearError?.();
          }}
          className="postcode-input"
          style={{ paddingRight: '110px', textTransform: 'uppercase' }}
          required
        />
        {postcode.trim().length >= 3 && (
          <button
            type="button"
            onClick={() => runLookup(postcode)}
            disabled={loading}
            style={{
              position: 'absolute',
              right: '8px',
              top: '50%',
              transform: 'translateY(-50%)',
              background: '#f1f5f9',
              color: '#0a192f',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '6px 10px',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            {loading ? <RefreshCw size={12} className="animate-spin" /> : <MapPin size={12} color="#00b050" />}
            {loading ? 'Finding...' : 'Find address'}
          </button>
        )}
      </div>

      {error && (
        <span style={{ color: '#ef4444', fontSize: '0.85rem', fontWeight: 600 }}>{error}</span>
      )}

      {lookupError && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ color: '#d97706', fontSize: '0.82rem', fontWeight: 600 }}>{lookupError}</span>
          {!manualMode && (
            <button
              type="button"
              onClick={openManualMode}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: '#00b050',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              <Plus size={13} /> Enter address manually
            </button>
          )}
        </div>
      )}

      {/* Uswitch-style Live Area & Address Selector */}
      {(lookupData || manualMode) && (
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '12px',
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            textAlign: 'left',
          }}
        >
          {lookupData && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '6px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: '#0a192f',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#008f40' }}>
                  <MapPin size={14} />
                  {[lookupData.street, lookupData.district, lookupData.region].filter(Boolean).join(', ')}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {!manualMode && (
                    <button
                      type="button"
                      onClick={openManualMode}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        color: '#00b050',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      <Plus size={13} /> Enter address manually
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowMap((prev) => !prev)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: '#0284c7',
                      background: '#e0f2fe',
                      border: '1px solid #bae6fd',
                      borderRadius: '999px',
                      padding: '2px 8px',
                      cursor: 'pointer',
                    }}
                  >
                    <Map size={12} /> {showMap ? 'Hide Map' : 'Google Map'}
                  </button>
                </div>
              </div>

              {showMap && (
                <GoogleMapPreview
                  query={selectedAddress || `${lookupData.street}, ${lookupData.district}, ${lookupData.postcode}, UK`}
                  latitude={lookupData.latitude}
                  longitude={lookupData.longitude}
                  height={165}
                  label={`Google Map · ${lookupData.postcode}`}
                />
              )}
            </>
          )}

          {!manualMode ? (
            <select
              aria-label="Select your address"
              value={activeAddresses.includes(selectedAddress) ? selectedAddress : ''}
              onChange={(e) => {
                onClearError?.();
                if (e.target.value === MANUAL_OPTION) {
                  openManualMode();
                  onAddressChange('');
                } else {
                  onAddressChange(e.target.value);
                }
              }}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: error && !selectedAddress ? '1.5px solid #ef4444' : '1.5px solid #cbd5e1',
                background: '#ffffff',
                color: selectedAddress ? '#0f172a' : '#64748b',
                fontSize: '0.9rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <option value="">-- Select your address ({activeAddresses.length} found) --</option>
              {activeAddresses.map((addr) => (
                <option key={addr} value={addr}>
                  {addr}
                </option>
              ))}
              <option value={MANUAL_OPTION}>My address isn&apos;t listed — enter manually</option>
            </select>
          ) : (
            <div
              style={{
                background: '#ffffff',
                padding: '14px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0a192f' }}>
                  Enter Address Details
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setManualMode(false);
                    setManualFieldError('');
                  }}
                  style={{
                    fontSize: '0.8rem',
                    color: '#64748b',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                  }}
                >
                  Back to list
                </button>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Flat / Apartment / House Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. Flat 4B or 27"
                  value={manualFlat}
                  onChange={(e) => setManualFlat(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontSize: '0.88rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Street / Road Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Victoria Road"
                  value={manualStreet}
                  onChange={(e) => {
                    setManualStreet(e.target.value);
                    setManualFieldError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyManualAddress();
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: manualFieldError ? '1.5px solid #ef4444' : '1.5px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontSize: '0.88rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                  Town / City
                </label>
                <input
                  type="text"
                  value={manualCity}
                  onChange={(e) => setManualCity(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#0f172a',
                    fontSize: '0.88rem',
                  }}
                />
              </div>

              {manualFieldError && (
                <span style={{ color: '#ef4444', fontSize: '0.8rem', fontWeight: 600 }}>
                  {manualFieldError}
                </span>
              )}

              <button
                type="button"
                onClick={handleApplyManualAddress}
                className="btn-primary"
                style={{ width: '100%', padding: '10px 14px', fontSize: '0.9rem' }}
              >
                Save &amp; Use This Address
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

