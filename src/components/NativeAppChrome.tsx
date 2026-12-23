'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BookOpen, Heart, LayoutDashboard, Plus, Settings, Store } from 'lucide-react';
import { isIosAppShell, isNativeAppShell } from '@/lib/capacitor';
import { getClientAccountProfile, getRoleAwareRedirect } from '@/lib/account';
import { getCachedSession } from '@/lib/session-cache';

const PUBLIC_PREFIXES = ['/w/', '/seat/', '/entourage/', '/rsvp/', '/offline', '/payment/', '/privacy', '/terms', '/cookies', '/support', '/live-photo-wall/screen'];
const AUTH_PATHS = ['/login', '/signup', '/forgot-password', '/reset-password', '/auth/callback', '/onboarding/account-type'];

function shouldShowNativeTabs(pathname: string) {
  if (!pathname || pathname === '/') return false;
  if (AUTH_PATHS.some((path) => pathname.startsWith(path))) return false;
  if (PUBLIC_PREFIXES.some((path) => pathname.startsWith(path))) return false;
  return true;
}

export default function NativeAppChrome() {
  const pathname = usePathname();
  const router = useRouter();
  const [isNative, setIsNative] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const currentPath = pathname || '';

  useEffect(() => {
    setIsNative(isNativeAppShell());
    setIsIos(isIosAppShell());
  }, []);

  useEffect(() => {
    if (!isNative) return;

    const root = document.documentElement;
    root.dataset.nativeApp = 'true';
    root.dataset.nativePlatform = isIos ? 'ios' : 'native';
    root.classList.toggle('native-ios', isIos);
    root.classList.toggle('native-app', true);

    return () => {
      delete root.dataset.nativeApp;
      delete root.dataset.nativePlatform;
      root.classList.remove('native-ios', 'native-app');
    };
  }, [isIos, isNative]);

  useEffect(() => {
    if (!isNative) return;

    const root = document.documentElement;
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void import('@capacitor/app')
      .then(({ App }) =>
        App.addListener('appStateChange', ({ isActive }) => {
          root.dataset.appState = isActive ? 'active' : 'background';
        })
      )
      .then((handle) => {
        if (cancelled) {
          void handle.remove();
          return;
        }
        cleanup = () => {
          void handle.remove();
        };
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [isNative]);

  useEffect(() => {
    if (!isNative || currentPath !== '/') return;

    let cancelled = false;
    void getCachedSession().then(async ({ data }) => {
      if (cancelled) return;
      if (!data.session) {
        router.replace('/login');
        return;
      }
      try {
        const profile = await getClientAccountProfile(data.session.access_token);
        if (!cancelled) {
          router.replace(getRoleAwareRedirect(profile?.account_type));
        }
      } catch {
        if (!cancelled) router.replace('/dashboard');
      }
    }).catch(() => {
      if (!cancelled) router.replace('/login');
    });

    return () => {
      cancelled = true;
    };
  }, [currentPath, isNative, router]);

  if (!isNative || !shouldShowNativeTabs(currentPath)) return null;

  const isSupplierArea = currentPath.startsWith('/supplier');
  const tabs = isSupplierArea
    ? [
        { href: '/supplier/dashboard', label: 'Portal', icon: Store, active: currentPath.startsWith('/supplier/dashboard') },
        { href: '/suppliers', label: 'Directory', icon: LayoutDashboard, active: currentPath.startsWith('/suppliers') },
        { href: '/user-guide', label: 'Guide', icon: BookOpen, active: currentPath.startsWith('/user-guide') },
        { href: '/settings', label: 'Settings', icon: Settings, active: currentPath.startsWith('/settings') },
      ]
    : [
        { href: '/dashboard', label: 'Home', icon: LayoutDashboard, active: currentPath.startsWith('/dashboard') },
        { href: '/builder', label: 'Create', icon: Plus, active: currentPath.startsWith('/builder') || currentPath.startsWith('/preview') },
        { href: '/suppliers', label: 'Vendors', icon: Store, active: currentPath.startsWith('/suppliers') },
        { href: '/user-guide', label: 'Guide', icon: BookOpen, active: currentPath.startsWith('/user-guide') },
        { href: '/settings', label: 'Settings', icon: Settings, active: currentPath.startsWith('/settings') },
      ];

  return (
    <nav className="native-tabbar" aria-label="QuickWeds app navigation">
      <div className="native-tabbar-inner">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link key={tab.href} href={tab.href} className={`native-tab ${tab.active ? 'is-active' : ''}`}>
              <span className="native-tab-icon">
                {tab.href === '/dashboard' ? <Heart className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
              </span>
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
