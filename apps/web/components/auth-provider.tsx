'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useSession } from '@/lib/auth-client';

type User = {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
};

type Session = {
  id: string;
  userId: string;
  expiresAt: Date;
};

type AuthContextType = {
  user: User | null;
  session: Session | null;
  isPending: boolean;
  error: Error | null;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data, isPending, error } = useSession();

  const value: AuthContextType = {
    user: data?.user ?? null,
    session: data?.session ?? null,
    isPending,
    error: error ?? null,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
