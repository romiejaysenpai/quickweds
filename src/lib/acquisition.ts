import { track } from '@vercel/analytics';

type EventName = 'sign_up' | 'wedding_published' | 'pro_upgrade_verified'
  | 'tool_save_started' | 'tool_result_saved' | 'resource_cta';
export type ResourceFamily = 'tips' | 'tools' | 'invitations';

const channelKey = 'qw.entryChannel';
const channels = ['ai_referral', 'search_referral', 'other_referral', 'direct_or_unknown'];

export function entryChannel(referrer: string) {
  if (!referrer) return 'direct_or_unknown';
  const host = new URL(referrer).hostname;
  if (/(^|\.)(chatgpt\.com|chat\.openai\.com|claude\.ai|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com)$/.test(host)) return 'ai_referral';
  if (/(^|\.)(google\.(com|com\.ph|co\.jp)|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)) return 'search_referral';
  return 'other_referral';
}

export function rememberEntryChannel() {
  try {
    // Store only a broad referrer category for this tab. Never retain a URL or search terms.
    if (!sessionStorage.getItem(channelKey)) {
      sessionStorage.setItem(channelKey, entryChannel(document.referrer));
    }
  } catch { /* Analytics is optional when storage is unavailable. */ }
}

// Keep conversion properties independent of user inputs and private routes.
export function trackAcquisition(event: EventName, family?: ResourceFamily) {
  if (typeof window === 'undefined') return;
  try {
    const properties: Record<string, string> = family ? { resource_type: family } : {};
    try {
      const channel = sessionStorage.getItem(channelKey);
      if (channel && channels.includes(channel)) properties.entry_channel = channel;
    } catch { /* Keep the event unclassified when storage is unavailable. */ }
    track(event, properties);
    const analytics = window as Window & {
      gtag?: (action: string, name: string, params: Record<string, string>) => void;
    };
    analytics.gtag?.('event', event, {
      page_location: window.location.origin + '/' + (family ?? ''),
      page_referrer: '',
      page_title: family ?? 'QuickWeds',
      ...properties,
    });
  } catch {
    // Optional analytics must never interrupt signup, publishing or checkout.
    console.warn('QuickWeds analytics event was unavailable.');
  }
}
