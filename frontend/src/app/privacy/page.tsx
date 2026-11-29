import type { Metadata } from 'next';
import PolicyPageLayout from '@/components/PolicyPageLayout';

export const metadata: Metadata = {
  title: 'Privacy Policy | NexGen Power Solutions',
  description: 'How NexGen Power Solutions Ltd collects, uses, and protects your personal and utility data.',
};

const SECTIONS = [
  {
    heading: '1. Information We Collect',
    body: [
      'When you compare energy, broadband, mobile, or business utility tariffs with NexGen Power Solutions Ltd, we collect the information you provide such as your postcode, property or business address, current supplier, estimated usage, and contact details.',
      'If you create an account or submit a switch request, we also store your account profile, saved comparisons, and electronic Letter of Authority (LOA) records required to process your switch.',
    ],
  },
  {
    heading: '2. How We Use Your Data',
    body: [
      'We use your information to look up local supply regions, calculate accurate tariff comparisons, and submit switching instructions to your chosen energy or utility supplier.',
      'We do not sell your personal information to third-party marketing brokers. Data is shared only with accredited suppliers and switching partners strictly as needed to complete quotes or contracts you request.',
    ],
  },
  {
    heading: '3. Data Retention & Security',
    body: [
      'Your credentials and switching records are transmitted over HTTPS and stored using industry-standard encryption and access controls.',
      'You can review, update, or request deletion of your saved account details at any time from your customer dashboard.',
    ],
  },
  {
    heading: '4. Your UK GDPR Rights',
    body: [
      'Under UK GDPR and the Data Protection Act 2018, you have the right to access, correct, or erase your personal data, as well as the right to restrict or object to certain processing.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <PolicyPageLayout
      title="Privacy Policy"
      subtitle="How NexGen Power Solutions Ltd handles your personal, property, and energy comparison data."
      lastUpdated="November 2026"
      sections={SECTIONS}
    />
  );
}

