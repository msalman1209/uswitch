import type { Metadata } from 'next';
import PolicyPageLayout from '@/components/PolicyPageLayout';

export const metadata: Metadata = {
  title: 'Accessibility Statement | NexGen Power Solutions',
  description: 'Our commitment to making NexGen Power Solutions accessible to all UK households and businesses.',
};

const SECTIONS = [
  {
    heading: '1. Our Accessibility Commitment',
    body: [
      'NexGen Power Solutions Ltd is committed to ensuring our utility comparison tools, energy switching journey, and customer dashboard are accessible to everyone, regardless of ability or assistive technology.',
      'We aim to conform to the Web Content Accessibility Guidelines (WCAG) 2.1 Level AA across all core customer journeys.',
    ],
  },
  {
    heading: '2. Measures We Support',
    body: [
      'Clear semantic headings, high-contrast typography, keyboard-navigable forms and step indicators, and descriptive labels across tariff comparison tables and switching modals.',
      'Responsive layouts that adapt cleanly across desktop, tablet, and mobile viewports as well as browser zoom up to 200%.',
    ],
  },
  {
    heading: '3. Feedback & Support',
    body: [
      'If you encounter any accessibility barriers while comparing tariffs or completing a switch, please reach out through your customer dashboard support section so we can assist you promptly.',
    ],
  },
];

export default function AccessibilityPage() {
  return (
    <PolicyPageLayout
      title="Accessibility Statement"
      subtitle="Information on the accessibility standards and inclusive design practices used on our platform."
      lastUpdated="November 2026"
      sections={SECTIONS}
    />
  );
}

