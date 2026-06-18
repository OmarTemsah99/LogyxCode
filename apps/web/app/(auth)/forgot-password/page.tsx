import React from 'react';
import type { Metadata } from 'next';
import ForgotPasswordPageClient from './forgot-password-client';

export const metadata: Metadata = {
  title: 'Forgot Password | LogyxCode',
  robots: {
    index: false,
    follow: true,
  },
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordPageClient />;
}
