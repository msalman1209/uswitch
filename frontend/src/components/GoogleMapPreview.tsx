'use client';

import React from 'react';
import { ExternalLink, MapPin } from 'lucide-react';

interface GoogleMapPreviewProps {
  query: string;
  latitude?: number;
  longitude?: number;
  height?: number;
  label?: string;
}

/**
 * Renders an embedded Google Map for a UK address or postcode along with a
 * direct link to open the location in Google Maps.
 */
export default function GoogleMapPreview({
  query,
  latitude,
  longitude,
  height = 200,
  label,
}: GoogleMapPreviewProps) {
  const cleanQuery = query.trim();
  const hasCoords = typeof latitude === 'number' && typeof longitude === 'number';
  const mapTarget = cleanQuery || (hasCoords ? `${latitude},${longitude}` : 'United Kingdom');
  const mapsApiKey = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '').trim();

  const embedSrc = mapsApiKey
    ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(mapsApiKey)}&q=${encodeURIComponent(mapTarget)}&zoom=16`
    : `https://maps.google.com/maps?q=${encodeURIComponent(mapTarget)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;

  const externalHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapTarget)}`;

  return (
    <div
      style={{
        borderRadius: '12px',
        overflow: 'hidden',
        border: '1px solid #cbd5e1',
        background: '#ffffff',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          background: '#f8fafc',
          borderBottom: '1px solid #e2e8f0',
          fontSize: '0.78rem',
          fontWeight: 700,
          color: '#0a192f',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <MapPin size={13} color="#00b050" />
          {label || 'Google Maps Location'}
        </span>
        <a
          href={externalHref}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            color: '#0284c7',
            fontWeight: 700,
            fontSize: '0.75rem',
          }}
        >
          Open in Google Maps <ExternalLink size={11} />
        </a>
      </div>
      <iframe
        title={`Google Map for ${mapTarget}`}
        src={embedSrc}
        width="100%"
        height={height}
        style={{ border: 0, display: 'block' }}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </div>
  );
}

