import type { ReactNode } from 'react';
import PortalRoleShell from './PortalRoleShell';

export default function PortalSharedLayout({ children }: { children: ReactNode }) {
  return <PortalRoleShell>{children}</PortalRoleShell>;
}