import React from 'react';
import Link from 'next/link';

export interface PolicySection {
  heading: string;
  body: string[];
}

interface PolicyPageLayoutProps {
  title: string;
  subtitle: string;
  lastUpdated: string;
  sections: PolicySection[];
}

/**
 * Shared layout for legal and compliance documentation pages linked from the footer.
 */
export default function PolicyPageLayout({
  title,
  subtitle,
  lastUpdated,
  sections,
}: PolicyPageLayoutProps) {
  return (
    <section style={{ padding: '48px 0 72px', background: 'var(--bg-main)', flex: 1 }}>
      <div className="container" style={{ maxWidth: '860px' }}>
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-sm)',
            padding: '40px 36px',
          }}
        >
          <div style={{ marginBottom: '28px', borderBottom: '1px solid var(--border-color)', paddingBottom: '20px' }}>
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.78rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--brand-accent)',
                background: 'var(--brand-accent-light)',
                padding: '4px 10px',
                borderRadius: 'var(--radius-full)',
                marginBottom: '12px',
              }}
            >
              NexGen Power Solutions Ltd
            </span>
            <h1 style={{ fontSize: '2rem', color: 'var(--brand-primary)', marginBottom: '8px' }}>
              {title}
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '1rem', marginBottom: '8px' }}>
              {subtitle}
            </p>
            <p style={{ color: 'var(--text-light-grey)', fontSize: '0.85rem' }}>
              Last updated: {lastUpdated}
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {sections.map((section) => (
              <div key={section.heading}>
                <h2 style={{ fontSize: '1.2rem', color: 'var(--brand-primary)', marginBottom: '8px', fontWeight: 700 }}>
                  {section.heading}
                </h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {section.body.map((paragraph, idx) => (
                    <p key={idx} style={{ color: 'var(--text-main)', lineHeight: 1.65, fontSize: '0.96rem' }}>
                      {paragraph}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: '36px',
              paddingTop: '20px',
              borderTop: '1px solid var(--border-color)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <Link href="/" style={{ color: 'var(--brand-accent)', fontWeight: 600, fontSize: '0.95rem' }}>
              ← Back to Home
            </Link>
            <Link href="/energy" style={{ color: 'var(--brand-primary)', fontWeight: 600, fontSize: '0.95rem' }}>
              Compare Energy Tariffs →
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

