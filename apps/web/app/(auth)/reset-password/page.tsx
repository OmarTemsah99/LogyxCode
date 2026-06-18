import React from 'react';
import type { Metadata } from 'next';
import ResetPasswordPageClient from './reset-password-client';

export const metadata: Metadata = {
  title: 'Reset Password | LogyxCode',
  robots: {
    index: false,
    follow: true,
  },
};

export default function ResetPasswordPage() {
  return <ResetPasswordPageClient />;
}
