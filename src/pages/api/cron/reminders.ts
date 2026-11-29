import type { NextApiRequest, NextApiResponse } from 'next';
import { createHash, timingSafeEqual } from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { sendEmail } from '@/lib/email';
import { getGuestReminderReact } from '@/emails/quickweds-transactional';
import { getWeddingGuestUrl } from '@/lib/guest-links';
import { normalizeExternalWebsiteUrl, toSafeHttpUrl } from '@/lib/url-safety';
import { isGuestAttending } from '@/lib/guest-counts';
import { sanitizeEmail } from '@/lib/rate-limit';

function isAuthorizedCron(authHeader: string | undefined, cronSecret: string | undefined): boolean {
  if (!cronSecret || !authHeader) return false;
  const expected = `Bearer ${cronSecret}`;
  const a = createHash('sha256').update(authHeader).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

function getReminderImageUrl(wedding: Record<string, unknown>): string | undefined {
  for (const field of ['hero_image', 'couple_photo', 'invitation_image'] as const) {
    const raw = wedding[field];
    if (typeof raw === 'string' && raw.trim()) {
      const normalized = normalizeExternalWebsiteUrl(raw);
      if (normalized) return normalized;
    }
  }
  return undefined;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // Fail closed with constant-time comparison
  if (!isAuthorizedCron(req.headers.authorization, process.env.CRON_SECRET)) {
    return res.status(401).end('Unauthorized');
  }

  try {
    const supabase = getSupabaseAdminClient() as any;
    const now = new Date();
    const formatUtcDate = (offsetDays: number) => {
      const target = new Date(now.getTime() + offsetDays * 24 * 60 * 60 * 1000);
      return target.toISOString().slice(0, 10);
    };

    const results: Array<{ wedding: string; type: string; sent: number; failed: number }> = [];
    const MAX_EMAILS_PER_RUN = 100;
    let totalSentThisRun = 0;

    const triggers = [
      { type: '3_days', date: formatUtcDate(3) },
      { type: '12_hours', date: formatUtcDate(1) },
    ];

    for (const trigger of triggers) {
      if (totalSentThisRun >= MAX_EMAILS_PER_RUN) break;

      const { data: weddings, error: weddingError } = await supabase
        .from('weddings')
        .select('id, public_slug, custom_domain, planner_only, rsvp_page_enabled, external_website_url, bride_name, groom_name, wedding_date, wedding_time, venue_name, venue_address, maps_link, hero_image, couple_photo, invitation_image')
        .is('deleted_at', null)
        .eq('wedding_date', trigger.date)
        .limit(200);

      if (weddingError) throw weddingError;

      for (const wedding of weddings || []) {
        if (totalSentThisRun >= MAX_EMAILS_PER_RUN) break;

        const externalUrl = typeof wedding.external_website_url === 'string'
          ? normalizeExternalWebsiteUrl(wedding.external_website_url)
          : null;
        const guestRsvpUrl = getWeddingGuestUrl(process.env.NEXT_PUBLIC_APP_URL || 'https://www.quickweds.site', wedding);
        const weddingUrl = (wedding.planner_only && externalUrl) ? externalUrl : (guestRsvpUrl || externalUrl);
        if (!weddingUrl) continue;

        const { data: guests, error: guestError } = await supabase
          .from('rsvps')
          .select('id, guest_name, guest_email, attendance, rsvp_status, num_guests, rsvp_reminders(id, reminder_type)')
          .eq('wedding_id', wedding.id)
          .not('guest_email', 'is', null)
          .limit(1000);

        if (guestError) {
          console.error(`Cron reminders failed loading guests for wedding ${wedding.id}:`, guestError);
          continue;
        }

        const seenEmails = new Set<string>();
        const eligibleGuests = (guests || []).filter((g: any) => {
          if (!isGuestAttending(g)) return false;
          const cleanEmail = sanitizeEmail(g.guest_email || '');
          if (!cleanEmail || seenEmails.has(cleanEmail)) return false;
          if (g.rsvp_reminders?.some((rem: any) => rem.reminder_type === trigger.type)) return false;
          seenEmails.add(cleanEmail);
          return true;
        });

        if (eligibleGuests.length === 0) continue;

        const reminderImageUrl = getReminderImageUrl(wedding);
        const safeMapsLink = typeof wedding.maps_link === 'string' ? toSafeHttpUrl(wedding.maps_link) || undefined : undefined;
        let sentCount = 0;
        let failedCount = 0;

        for (const guest of eligibleGuests) {
          if (totalSentThisRun >= MAX_EMAILS_PER_RUN) break;
          const cleanEmail = sanitizeEmail(guest.guest_email || '');
          if (!cleanEmail) continue;

          try {
            const react = getGuestReminderReact({
              guestName: guest.guest_name,
              brideName: wedding.bride_name,
              groomName: wedding.groom_name,
              weddingDate: new Date(`${String(wedding.wedding_date).slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
              weddingTime: wedding.wedding_time,
              venueName: wedding.venue_name,
              venueAddress: wedding.venue_address,
              mapsLink: safeMapsLink,
              weddingUrl,
              confirmationImageUrl: reminderImageUrl,
              attendance: 'Yes',
              numGuests: guest.num_guests,
            });

            const delivery = await sendEmail({
              to: cleanEmail,
              tracking: { key: `guest-reminder:${wedding.id}:${guest.id}:${trigger.type}:${wedding.wedding_date}`, weddingId: wedding.id },
              subject: `Reminder: ${wedding.bride_name} & ${wedding.groom_name}'s Wedding is Almost Here!`,
              react,
            });

            if (!delivery.success) {
              failedCount++;
              continue;
            }

            const { error: logError } = await supabase.from('rsvp_reminders').insert({
              rsvp_id: guest.id,
              reminder_type: trigger.type,
            });
            if (logError) {
              console.error(`Cron reminders failed logging reminder for guest ${guest.id}:`, logError);
            }
            sentCount++;
            totalSentThisRun++;
          } catch (guestErr) {
            failedCount++;
            console.error(`Cron reminders guest send error (${guest.id}):`, guestErr);
          }
        }

        results.push({
          wedding: `${wedding.bride_name} & ${wedding.groom_name}`,
          type: trigger.type,
          sent: sentCount,
          failed: failedCount,
        });
      }
    }

    return res.status(200).json({ success: true, results });
  } catch (err) {
    console.error('Cron reminders error:', err);
    return res.status(500).json({ success: false, error: 'Reminder cron run failed.' });
  }
}
