import type { Metadata } from 'next';
import PolicyPageLayout from '@/components/PolicyPageLayout';

export const metadata: Metadata = {
  title: 'Terms of Use | NexGen Power Solutions',
  description: 'Terms and conditions governing use of the NexGen Power Solutions comparison platform.',
};

const SECTIONS = [
  {
    heading: '1. Comparison Service',
    body: [
      'NexGen Power Solutions Ltd provides an independent comparison and switching service for UK residential and commercial energy, broadband, mobile, and merchant payment tariffs.',
      'Tariff quotes and estimated annual savings are based on the postcode, usage, and meter details you provide and are subject to supplier validation.',
    ],
  },
  {
    heading: '2. Switching & Letters of Authority',
    body: [
      'When you confirm a switch, you authorise NexGen Power Solutions Ltd and its switching partners to act on your behalf to obtain meter information and submit your contract application to the selected supplier.',
      'Residential switches are typically protected by a statutory 14-day cooling-off period. Commercial energy contracts become binding upon signature as stated during checkout.',
    ],
  },
  {
    heading: '3. Accuracy of Information',
    body: [
      'You are responsible for ensuring that the property address, business registration details, and consumption estimates submitted during a comparison or contract application are accurate.',
    ],
  },
  {
    heading: '4. Limitation of Liability',
    body: [
      'While we strive to keep tariff data up to date, supplier rates and availability can change without notice. NexGen Power Solutions Ltd is not liable for indirect losses arising from third-party supplier delays.',
    ],
  },
];

export default function TermsPage() {
  return (
    <PolicyPageLayout
      title="Terms of Use"
      subtitle="Terms governing your use of the NexGen Power Solutions comparison and switching platform."
      lastUpdated="November 2026"
      sections={SECTIONS}
    />
  );
}

