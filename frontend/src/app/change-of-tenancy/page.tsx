'use client';

import React, { useState } from 'react';
import {
  KeyRound, LogIn, LogOut, Zap, Flame, Wifi, Droplets,
  FileUp, CheckCircle2, ShieldCheck, ClipboardList, PhoneCall, FileCheck2
} from 'lucide-react';
import { API_BASE, parseJsonResponse } from '@/lib/api';
import { getAuthToken } from '@/lib/auth';

// Change of Tenancy (COT): when a customer takes over (or leaves) business
// premises in the UK, they must notify the electricity, gas and broadband
// suppliers, who ask for meter readings, photo ID, the lease agreement and
// sometimes landlord verification. NexGen does this on the customer's
// behalf — this page collects everything in one form, documents included,
// and the lead lands in admin under "Change of Tenancy".

type MoveType = 'move-in' | 'move-out';
type DocKind = 'id' | 'lease' | 'landlord-verification' | 'meter-photo-electricity' | 'meter-photo-gas';

interface CotDocument {
  kind: DocKind;
  fileName: string;
  mimeType: string;
  dataBase64: string;
  sizeKb: number;
}

const DOC_FIELDS: Array<{ kind: DocKind; label: string; hint: string; required?: boolean }> = [
  { kind: 'id', label: 'Photo ID', hint: 'Passport or driving licence of the account holder', required: true },
  { kind: 'lease', label: 'Lease agreement', hint: 'Signed tenancy / lease agreement for the premises', required: true },
  { kind: 'landlord-verification', label: 'Landlord verification (if you have it)', hint: 'Letter or email from the landlord / agent confirming the tenancy' },
  { kind: 'meter-photo-electricity', label: 'Electricity meter photo', hint: 'Clear photo showing the meter reading' },
  { kind: 'meter-photo-gas', label: 'Gas meter photo', hint: 'Clear photo showing the meter reading' },
];

const SERVICES = [
  { key: 'electricity', label: 'Electricity', icon: Zap },
  { key: 'gas', label: 'Gas', icon: Flame },
  { key: 'broadband', label: 'Broadband', icon: Wifi },
  { key: 'water', label: 'Water', icon: Droplets },
] as const;

// Compress photos in the browser so uploads stay small enough for the API:
// max 1600px on the longest side, JPEG quality 0.82. PDFs pass through.
async function fileToDocument(kind: DocKind, file: File): Promise<CotDocument> {
  if (file.type === 'application/pdf') {
    if (file.size > 2 * 1024 * 1024) {
      throw new Error(`"${file.name}" is larger than 2MB. Please upload a smaller PDF or a photo instead.`);
    }
    const dataBase64 = await readAsBase64(file);
    return { kind, fileName: file.name, mimeType: file.type, dataBase64, sizeKb: Math.round(file.size / 1024) };
  }
  if (!file.type.startsWith('image/')) {
    throw new Error(`"${file.name}" is not a photo or PDF. Please upload a JPG/PNG photo or a PDF.`);
  }
  const bitmap = await createImageBitmap(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process that photo. Please try another one.');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  const dataBase64 = dataUrl.split(',')[1] || '';
  const baseName = file.name.replace(/\.[^.]+$/, '') || kind;
  return {
    kind,
    fileName: `${baseName}.jpg`,
    mimeType: 'image/jpeg',
    dataBase64,
    sizeKb: Math.round((dataBase64.length * 3) / 4 / 1024),
  };
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
    reader.onerror = () => reject(new Error('Could not read that file. Please try again.'));
    reader.readAsDataURL(file);
  });
}

const labelStyle: React.CSSProperties = { display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' };
const sectionTitleStyle: React.CSSProperties = { fontSize: '1.05rem', fontWeight: 800, color: '#0a192f', margin: '0 0 14px' };

export default function ChangeOfTenancyPage() {
  const [moveType, setMoveType] = useState<MoveType>('move-in');
  const [contactName, setContactName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [companyNumber, setCompanyNumber] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postcode, setPostcode] = useState('');
  const [moveDate, setMoveDate] = useState('');
  const [services, setServices] = useState<string[]>(['electricity', 'gas', 'broadband']);
  const [elecReading, setElecReading] = useState('');
  const [gasReading, setGasReading] = useState('');
  const [elecSupplier, setElecSupplier] = useState('');
  const [gasSupplier, setGasSupplier] = useState('');
  const [broadbandProvider, setBroadbandProvider] = useState('');
  const [landlordName, setLandlordName] = useState('');
  const [landlordContact, setLandlordContact] = useState('');
  const [notes, setNotes] = useState('');
  const [authorised, setAuthorised] = useState(false);
  const [documents, setDocuments] = useState<Partial<Record<DocKind, CotDocument>>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [reference, setReference] = useState<string | number | null>(null);

  const toggleService = (key: string) => {
    setServices((prev) => (prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key]));
  };

  const handleFile = async (kind: DocKind, file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const doc = await fileToDocument(kind, file);
      setDocuments((prev) => ({ ...prev, [kind]: doc }));
    } catch (err: any) {
      setError(err?.message || 'Could not attach that document.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!contactName.trim()) return setError('Please enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) return setError('Please enter a valid email address.');
    if (contactPhone.replace(/\D/g, '').length < 7) return setError('Please enter a valid phone number so our team can reach you.');
    if (!address.trim()) return setError('Please enter the property address.');
    if (!postcode.trim()) return setError('Please enter the property postcode.');
    if (!moveDate) return setError(moveType === 'move-in' ? 'Please enter your move-in date.' : 'Please enter your move-out date.');
    if (services.length === 0) return setError('Please select at least one service (electricity, gas, broadband or water).');
    if (!documents.id) return setError('Please attach your photo ID (passport or driving licence) — suppliers require it.');
    if (!documents.lease) return setError('Please attach your lease agreement — suppliers require it.');
    if (!authorised) return setError('Please confirm you authorise NexGen to contact the suppliers on your behalf.');

    setSubmitting(true);
    try {
      const token = getAuthToken();
      const response = await fetch(`${API_BASE}/comparisons/change-of-tenancy/lead`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          moveType,
          contactName: contactName.trim(),
          businessName: businessName.trim() || undefined,
          companyNumber: companyNumber.trim() || undefined,
          customerEmail: customerEmail.trim(),
          contactPhone: contactPhone.trim(),
          address: address.trim(),
          postcode: postcode.trim().toUpperCase(),
          moveDate,
          services,
          elecReading: elecReading.trim() || undefined,
          gasReading: gasReading.trim() || undefined,
          elecSupplier: elecSupplier.trim() || undefined,
          gasSupplier: gasSupplier.trim() || undefined,
          broadbandProvider: broadbandProvider.trim() || undefined,
          landlordName: landlordName.trim() || undefined,
          landlordContact: landlordContact.trim() || undefined,
          notes: notes.trim() || undefined,
          authorised,
          documents: Object.values(documents).map((d) => ({
            kind: d!.kind,
            fileName: d!.fileName,
            mimeType: d!.mimeType,
            dataBase64: d!.dataBase64,
          })),
        }),
      });
      const data = await parseJsonResponse<any>(response);
      if (!response.ok) throw new Error(data?.error || 'Something went wrong. Please try again.');
      setReference(data?.comparisonId ?? null);
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      {/* Hero */}
      <section className="hero-wrapper" style={{ background: 'linear-gradient(180deg, #071e3d 0%, #0a192f 100%)', padding: '60px 0 70px' }}>
        <div className="container">
          <div style={{ maxWidth: '760px' }}>
            <div className="hero-badge">
              <KeyRound size={16} /> Change of Tenancy (COT)
            </div>
            <h1 className="hero-title">
              Moving in or out? <span>We handle your utilities.</span>
            </h1>
            <p className="hero-subtitle">
              When you take over or leave business premises, the electricity, gas and broadband
              companies must be told — and they ask for meter readings, photo ID, your lease
              agreement and sometimes landlord verification. Send it all to us in one form and
              our team will deal with the suppliers on your behalf and get the account set up
              in your name.
            </p>
          </div>
        </div>
      </section>

      <section style={{ padding: '44px 0 72px', background: '#f8fafc' }}>
        <div className="container">
          {done ? (
            <div style={{ maxWidth: '680px', margin: '0 auto', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '16px', padding: '32px 28px', textAlign: 'center' }}>
              <CheckCircle2 size={44} color="#00b050" style={{ marginBottom: '12px' }} />
              <h2 style={{ margin: '0 0 8px', fontSize: '1.4rem', fontWeight: 800, color: '#166534' }}>
                Thanks — we have your Change of Tenancy request
              </h2>
              <p style={{ margin: 0, color: '#14532d', fontSize: '0.98rem', lineHeight: 1.6 }}>
                Our team will contact you within 1–2 working days and deal with the suppliers
                on your behalf.
                {reference != null ? <> Your reference is <strong>#{reference}</strong>.</> : null}
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '28px', alignItems: 'start' }}>
              {/* Form */}
              <form
                onSubmit={handleSubmit}
                style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '28px', gridColumn: 'span 2', minWidth: 'min(100%, 320px)' }}
              >
                {/* Move in / out */}
                <h2 style={sectionTitleStyle}>Are you moving in or moving out?</h2>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '28px' }}>
                  {([
                    { key: 'move-in', label: 'Moving In', hint: 'I am taking over the premises', icon: LogIn },
                    { key: 'move-out', label: 'Moving Out', hint: 'I am leaving the premises', icon: LogOut },
                  ] as const).map((opt) => {
                    const active = moveType === opt.key;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setMoveType(opt.key)}
                        style={{
                          textAlign: 'left', padding: '16px', borderRadius: '12px', cursor: 'pointer',
                          border: active ? '2px solid #00b050' : '1px solid #e2e8f0',
                          background: active ? '#f0fdf4' : '#ffffff',
                        }}
                      >
                        <Icon size={20} color={active ? '#00b050' : '#64748b'} />
                        <div style={{ fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>{opt.label}</div>
                        <div style={{ fontSize: '0.82rem', color: '#64748b' }}>{opt.hint}</div>
                      </button>
                    );
                  })}
                </div>

                {/* Your details */}
                <h2 style={sectionTitleStyle}>Your details</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '28px' }}>
                  <div>
                    <label style={labelStyle}>Your name *</label>
                    <input className="form-control" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Full name" autoComplete="name" />
                  </div>
                  <div>
                    <label style={labelStyle}>Business name</label>
                    <input className="form-control" value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Trading / company name" autoComplete="organization" />
                  </div>
                  <div>
                    <label style={labelStyle}>Company registration number</label>
                    <input className="form-control" value={companyNumber} onChange={(e) => setCompanyNumber(e.target.value)} placeholder="If LTD company" />
                  </div>
                  <div>
                    <label style={labelStyle}>Email address *</label>
                    <input className="form-control" type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="you@business.co.uk" autoComplete="email" />
                  </div>
                  <div>
                    <label style={labelStyle}>Phone number *</label>
                    <input className="form-control" type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="07xxx xxx xxx" autoComplete="tel" />
                  </div>
                </div>

                {/* Property */}
                <h2 style={sectionTitleStyle}>The property</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '28px' }}>
                  <div style={{ gridColumn: 'span 2', minWidth: 'min(100%, 220px)' }}>
                    <label style={labelStyle}>Property address *</label>
                    <input className="form-control" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Shop / unit address" autoComplete="street-address" />
                  </div>
                  <div>
                    <label style={labelStyle}>Postcode *</label>
                    <input className="form-control" value={postcode} onChange={(e) => setPostcode(e.target.value)} placeholder="e.g. WF1 1UT" autoComplete="postal-code" />
                  </div>
                  <div>
                    <label style={labelStyle}>{moveType === 'move-in' ? 'Move-in date *' : 'Move-out date *'}</label>
                    <input className="form-control" type="date" value={moveDate} onChange={(e) => setMoveDate(e.target.value)} />
                  </div>
                </div>

                {/* Services */}
                <h2 style={sectionTitleStyle}>Which services should we handle?</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginBottom: '28px' }}>
                  {SERVICES.map((svc) => {
                    const active = services.includes(svc.key);
                    const Icon = svc.icon;
                    return (
                      <button
                        key={svc.key}
                        type="button"
                        onClick={() => toggleService(svc.key)}
                        style={{
                          padding: '14px', borderRadius: '12px', cursor: 'pointer', fontWeight: 700,
                          display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center',
                          border: active ? '2px solid #00b050' : '1px solid #e2e8f0',
                          background: active ? '#f0fdf4' : '#ffffff',
                          color: active ? '#166534' : '#475569',
                        }}
                      >
                        <Icon size={17} /> {svc.label}
                      </button>
                    );
                  })}
                </div>

                {/* Meter readings + current suppliers */}
                <h2 style={sectionTitleStyle}>Meter readings & current suppliers</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '28px' }}>
                  {services.includes('electricity') && (
                    <>
                      <div>
                        <label style={labelStyle}>Electricity meter reading</label>
                        <input className="form-control" value={elecReading} onChange={(e) => setElecReading(e.target.value)} placeholder="Reading on the meter" inputMode="numeric" />
                      </div>
                      <div>
                        <label style={labelStyle}>Current electricity supplier</label>
                        <input className="form-control" value={elecSupplier} onChange={(e) => setElecSupplier(e.target.value)} placeholder="If known" />
                      </div>
                    </>
                  )}
                  {services.includes('gas') && (
                    <>
                      <div>
                        <label style={labelStyle}>Gas meter reading</label>
                        <input className="form-control" value={gasReading} onChange={(e) => setGasReading(e.target.value)} placeholder="Reading on the meter" inputMode="numeric" />
                      </div>
                      <div>
                        <label style={labelStyle}>Current gas supplier</label>
                        <input className="form-control" value={gasSupplier} onChange={(e) => setGasSupplier(e.target.value)} placeholder="If known" />
                      </div>
                    </>
                  )}
                  {services.includes('broadband') && (
                    <div>
                      <label style={labelStyle}>Current broadband provider</label>
                      <input className="form-control" value={broadbandProvider} onChange={(e) => setBroadbandProvider(e.target.value)} placeholder="If known" />
                    </div>
                  )}
                  <div>
                    <label style={labelStyle}>Landlord / agent name</label>
                    <input className="form-control" value={landlordName} onChange={(e) => setLandlordName(e.target.value)} placeholder="If known" />
                  </div>
                  <div>
                    <label style={labelStyle}>Landlord / agent phone or email</label>
                    <input className="form-control" value={landlordContact} onChange={(e) => setLandlordContact(e.target.value)} placeholder="If known" />
                  </div>
                </div>

                {/* Documents */}
                <h2 style={sectionTitleStyle}>Documents suppliers ask for</h2>
                <p style={{ margin: '-6px 0 16px', fontSize: '0.88rem', color: '#64748b' }}>
                  Photos from your phone are fine — we shrink them automatically. PDFs up to 2MB.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '28px' }}>
                  {DOC_FIELDS.map((field) => {
                    const doc = documents[field.kind];
                    return (
                      <div key={field.kind} style={{ border: doc ? '1px solid #86efac' : '1px dashed #cbd5e1', background: doc ? '#f0fdf4' : '#f8fafc', borderRadius: '12px', padding: '14px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.9rem' }}>
                          {field.label}{field.required ? ' *' : ''}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#64748b', margin: '2px 0 10px' }}>{field.hint}</div>
                        {doc ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#166534', fontWeight: 600 }}>
                            <CheckCircle2 size={16} color="#00b050" />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.fileName}</span>
                            <span style={{ color: '#64748b', fontWeight: 400 }}>({doc.sizeKb}KB)</span>
                            <button
                              type="button"
                              onClick={() => setDocuments((prev) => ({ ...prev, [field.kind]: undefined }))}
                              style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#b91c1c', fontWeight: 700, cursor: 'pointer', fontSize: '0.82rem' }}
                            >
                              Remove
                            </button>
                          </div>
                        ) : (
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: '#ffffff', border: '1px solid #00b050', color: '#166534', fontWeight: 700, fontSize: '0.85rem', padding: '8px 14px', borderRadius: '999px', cursor: 'pointer' }}>
                            <FileUp size={15} /> Upload
                            <input
                              type="file"
                              accept="image/*,application/pdf"
                              style={{ display: 'none' }}
                              onChange={(e) => handleFile(field.kind, e.target.files?.[0])}
                            />
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={labelStyle}>Anything else we should know?</label>
                  <textarea
                    className="form-control"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. previous tenant left bills unpaid, meter is locked in a cupboard…"
                    rows={3}
                    style={{ resize: 'vertical' }}
                  />
                </div>

                <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '0.9rem', color: '#334155', marginBottom: '20px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={authorised}
                    onChange={(e) => setAuthorised(e.target.checked)}
                    style={{ marginTop: '3px', width: '17px', height: '17px', accentColor: '#00b050' }}
                  />
                  <span>
                    I authorise NexGen Power Solutions to contact the electricity, gas, broadband
                    and water suppliers on my behalf to complete this Change of Tenancy and set up
                    / close the accounts in my name.
                  </span>
                </label>

                {error && (
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '11px 14px', marginBottom: '16px', fontSize: '0.88rem', color: '#b91c1c', fontWeight: 600 }}>
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary"
                  style={{ width: '100%', padding: '15px 22px', fontSize: '1rem', opacity: submitting ? 0.7 : 1 }}
                >
                  {submitting ? 'Sending…' : 'Send my Change of Tenancy request'}
                </button>
                <p style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center', margin: '14px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                  <ShieldCheck size={14} color="#00b050" /> Your documents are only used to set up your supplier accounts.
                </p>
              </form>

              {/* What happens next */}
              <aside style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '24px' }}>
                <h2 style={sectionTitleStyle}>What happens next?</h2>
                {[
                  { icon: ClipboardList, title: 'You send one form', text: 'Your details, meter readings and documents — everything suppliers ask for, in one place.' },
                  { icon: PhoneCall, title: 'We call the suppliers', text: 'Our team contacts the electricity, gas and broadband companies on your behalf, so you do not wait on hold.' },
                  { icon: FileCheck2, title: 'Account set up in your name', text: 'We confirm the account is in your name from your move date and let you know the next steps.' },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <div key={step.title} style={{ display: 'flex', gap: '12px', marginBottom: '18px' }}>
                      <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#e6f7ec', color: '#00a651', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Icon size={18} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.94rem' }}>{step.title}</div>
                        <div style={{ fontSize: '0.86rem', color: '#64748b', lineHeight: 1.55 }}>{step.text}</div>
                      </div>
                    </div>
                  );
                })}
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '14px', fontSize: '0.86rem', color: '#14532d', lineHeight: 1.55 }}>
                  <strong>Tip:</strong> take meter photos on the day you get (or hand back) the keys —
                  that reading is what protects you from paying for someone else&apos;s usage.
                </div>
              </aside>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
