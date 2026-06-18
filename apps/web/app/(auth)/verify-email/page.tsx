import React from 'react';
import type { Metadata } from 'next';
import VerifyEmailPageClient from './verify-email-client';

export const metadata: Metadata = {
  title: 'Verify Email | LogyxCode',
  robots: {
    index: false,
    follow: true,
  },
};

export default function VerifyEmailPage() {
  return <VerifyEmailPageClient />;
}
