import type { ReactNode } from 'react';
import { AuthLayout as SharedAuthLayout } from '@friend-live/ui';

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <SharedAuthLayout title={title} subtitle={subtitle}>
      {children}
    </SharedAuthLayout>
  );
}
