'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Menu } from 'lucide-react';
import { useNotifications } from '@/components/NotificationContext';
import { NotificationDropdown } from '@/components/NotificationDropdown';
import { VerqioWordmark } from '@/components/Logo';

interface MobileHeaderProps {
  onOpenDrawer: () => void;
  isDrawerOpen: boolean;
}

export function MobileHeader({ onOpenDrawer, isDrawerOpen }: MobileHeaderProps) {
  const { unreadCount } = useNotifications();

  return (
    <header className="app-mobile-header">
      <Link href="/dashboard" replace className="app-sidebar-brand" aria-label="Verqio Dashboard">
        <VerqioWordmark className="app-sidebar-brand-text" height={22} />
      </Link>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <NotificationDropdown align="right" />

        <button
          type="button"
          className="app-mobile-menu-btn"
          onClick={onOpenDrawer}
          aria-label={isDrawerOpen ? 'Close navigation drawer' : 'Open navigation drawer'}
          aria-expanded={isDrawerOpen}
        >
          <Menu size={20} />
        </button>
      </div>
    </header>
  );
}
