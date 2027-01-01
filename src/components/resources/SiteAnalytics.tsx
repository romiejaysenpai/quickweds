'use client';

import { Analytics } from '@vercel/analytics/react';
import type { BeforeSendEvent } from '@vercel/analytics';
import { useEffect } from 'react';
import { rememberEntryChannel, trackAcquisition } from '@/lib/acquisition';

function sanitizeEvent(event: BeforeSendEvent) {
  if (event.type !== 'event') return event;
  const url = new URL(event.url, window.location.origin);
  // Keep the public referring page for resource clicks. Drop parameters and
  // private paths including auth callbacks, workspace IDs and checkout tokens.
  const safePath = /^\/(tools|tips|invitations)(\/[a-z0-9-]+){0,2}$/.test(url.pathname) ? url.pathname : '/';
  return { ...event, url: url.origin + safePath };
}

export function SiteAnalytics() {
  useEffect(() => {
    rememberEntryChannel();
    function onClick(event: MouseEvent) {
      const family = window.location.pathname.split('/')[1];
      if (family !== 'tips' && family !== 'tools' && family !== 'invitations') return;
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (link?.origin !== window.location.origin) return;
      if (/^\/(builder|planner|templates|login|signup|suppliers|wedding-[a-z-]+)(\/|$)/.test(link.pathname)) {
        trackAcquisition('resource_cta', family);
      }
    }
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return <Analytics beforeSend={sanitizeEvent} />;
}
