'use client';

import React from 'react';

interface SupplierLogoProps {
  initials: string;
  color: string;
  name: string;
}

/**
 * Brand logo tile for a UK energy supplier.
 * There are no official logo files in the repo, so each supplier gets a
 * clean wordmark tile in its own brand colour with its initials —
 * the same look comparison sites use when a logo file is not available.
 */
export default function SupplierLogo({ initials, color, name }: SupplierLogoProps) {
  return (
    <span
      role="img"
      aria-label={`${name} logo`}
      title={name}
      style={{
        width: '44px',
        height: '44px',
        borderRadius: '12px',
        background: color,
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: initials.length > 2 ? '0.7rem' : '0.95rem',
        fontWeight: 800,
        letterSpacing: '0.02em',
        flexShrink: 0,
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.18)',
      }}
    >
      {initials}
    </span>
  );
}
