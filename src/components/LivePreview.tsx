'use client';

import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react';
import { ExternalLink, MailOpen, Monitor } from 'lucide-react';
import { getTemplateMeta, getTemplateStyleLabel } from '@/lib/template-catalog';
import { serializeDecorationSettings } from '@/lib/decoration-settings';
import { serializeDressCodeValue } from '@/lib/dress-code';
import { getSafeMonogramConfig } from '@/lib/monogram';
import { getBuilderRecapSettings } from '@/lib/builder-design-selection';
import { CEREMONY_PHOTOS_NOTE, setVenueNote } from '@/lib/wedding-venues';

const PREVIEW_STORAGE_KEY = 'quickweds-builder-preview';

function LivePreview({
    formData,
    previews,
    isMobileView = false,
    hasMonogramPro = false,
}: {
    formData: any;
    previews: any;
    isMobileView?: boolean;
    hasMonogramPro?: boolean;
}) {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const retryTimersRef = useRef<number[]>([]);
    const payloadRevisionRef = useRef(0);
    const channelRef = useRef<BroadcastChannel | null>(null);
    const previewChannel = isMobileView ? 'mobile' : 'desktop';
    const previewInstanceId = `${previewChannel}-${useId().replaceAll(':', '')}`;
    const previewStorageKey = `${PREVIEW_STORAGE_KEY}:${previewInstanceId}`;
    const templateMeta = getTemplateMeta(formData.template);

    const previewPayload = useMemo(() => {
        const monogram = getSafeMonogramConfig(
            { shape: formData.logoShape, animation: formData.logoAnimation },
            hasMonogramPro
        );

        const attireReferenceUrls = Object.fromEntries(['sponsors', 'guests', 'bridesmaids', 'groomsmen'].map(group => [group, previews[`${group}AttireReference`]]));
        return {
            type: 'UPDATE_PREVIEW',
            wedding: {
                id: 'preview',
                bride_name: formData.brideName || 'Isabella',
                groom_name: formData.groomName || 'Julian',
                wedding_date: formData.weddingDate || '2026-10-24',
                wedding_time: formData.weddingTime,
                venue_name: formData.venueName || '',
                venue_address: formData.venueAddress,
                maps_link: formData.mapsLink,
                reception_venue_name: formData.receptionVenueName,
                reception_venue_address: formData.receptionVenueAddress,
                reception_maps_link: formData.receptionMapsLink,
                reception_venue_photos: previews.receptionVenuePhotos,
                motif_color: formData.motifColor || '#C08081',
                font_style: formData.fontStyle || 'Elegant',
                section_title_font_style: formData.sectionTitleFontStyle || 'default',
                section_title_color_style: formData.sectionTitleColorStyle || 'motif',
                background_style: formData.backgroundStyle || 'cream',
                template: formData.template || 'classic',
                template_style: formData.templateStyle || 'default',
                card_style: formData.cardStyle || 'default',
                dress_code: serializeDressCodeValue({
                    sponsors: {
                        attire: formData.sponsorDressCode,
                        color: formData.sponsorDressCodeColor,
                        suitColor: formData.sponsorDressCodeSuitColor,
                        colors: formData.sponsorDressCodeColors?.length ? formData.sponsorDressCodeColors : [formData.sponsorDressCodeColor],
                        notes: formData.sponsorDressCodeNotes,
                        artwork: { ...formData.attireArtwork?.sponsors, referenceImage: attireReferenceUrls.sponsors },
                    },
                    guests: {
                        attire: formData.dressCode,
                        color: formData.dressCodeColor,
                        suitColor: formData.dressCodeSuitColor,
                        colors: formData.dressCodeColors?.length ? formData.dressCodeColors : [formData.dressCodeColor],
                        notes: formData.dressCodeNotes,
                        artwork: { ...formData.attireArtwork?.guests, referenceImage: attireReferenceUrls.guests },
                    },
                    bridesmaids: formData.includeBridesmaidAttire ? {
                        attire: formData.bridesmaidDressCode,
                        color: formData.bridesmaidDressCodeColor,
                        colors: formData.bridesmaidDressCodeColors?.length ? formData.bridesmaidDressCodeColors : [formData.bridesmaidDressCodeColor],
                        notes: formData.bridesmaidDressCodeNotes,
                        artwork: { ...formData.attireArtwork?.bridesmaids, referenceImage: attireReferenceUrls.bridesmaids },
                    } : undefined,
                    groomsmen: formData.includeGroomsmenAttire ? {
                        attire: formData.groomsmenDressCode,
                        color: formData.groomsmenSuitColor,
                        suitColor: formData.groomsmenSuitColor,
                        colors: [formData.groomsmenSuitColor],
                        notes: formData.groomsmenDressCodeNotes,
                        artwork: { ...formData.attireArtwork?.groomsmen, referenceImage: attireReferenceUrls.groomsmen },
                    } : undefined,
                }, { allowLocalReferences: true }),
                rsvp_allow_plus_ones: formData.rsvpAllowPlusOnes !== false,
                rsvp_allow_children: formData.rsvpAllowChildren !== false,
                rsvp_search_guest_list: formData.rsvpSearchGuestList !== false,
                program_timeline: formData.programTimeline,
                faq_items: setVenueNote(formData.faqItems, CEREMONY_PHOTOS_NOTE, JSON.stringify(previews.ceremonyVenuePhotos || [])),
                story: formData.story,
                quote: formData.quote,
                hashtag: formData.hashtag,
                contact_person: formData.contactPerson,
                rsvp_deadline: formData.rsvpDeadline || '2026-09-24',
                rsvp_events: formData.rsvpEvents || [],
                gift_bank: formData.giftBank,
                gift_account_name: formData.giftAccountName,
                gift_account_number: formData.giftAccountNumber,
                logo_initials: formData.logoInitials,
                logo_font: formData.logoFont || 'Elegant',
                logo_shape: monogram.shape,
                logo_color: formData.logoColor || formData.motifColor,
                logo_animation: monogram.animation,
                spotify_playlist_url: formData.spotifyUrl,
                background_music_url: previews.backgroundMusic,
                background_music_title: formData.backgroundMusicTitle,
                background_music_enabled: Boolean(formData.backgroundMusicEnabled && previews.backgroundMusic),
                wedding_party: formData.weddingParty,
                include_entourage_section: formData.includeEntourageSection !== false,
                gift_registry_links: formData.registryLinks,
                cash_funds: formData.cashFunds,
                payment_links: formData.paymentLinks,
                is_thank_you_mode: formData.isThankYouMode,
                thank_you_message: formData.thankYouMessage,
                photo_album_link: formData.photoAlbumLink,
                ...getBuilderRecapSettings(formData),
                accent_style: serializeDecorationSettings({ ...formData.decorationSettings, accent: formData.accentStyle || 'none' }),
                hero_image: previews.heroImage,
                couple_photo: previews.couplePhoto,
                teaser_video: previews.teaserVideo,
                gift_qr_image: previews.giftQr,
                invitation_image: JSON.stringify(previews.invitationImages),
                gallery_layout: formData.galleryLayout || 'auto',
                gallery_images: '[]',
            },
            gallery: previews.galleryImages || [],
        };
    }, [formData, previews, hasMonogramPro]);

    const latestPayloadRef = useRef<typeof previewPayload & { previewRevision?: number }>(previewPayload);

    const storedRevision = useRef<{ key: string; revision?: number } | null>(null);
    const sendUpdate = useCallback(() => {
        const payload = latestPayloadRef.current;
        try {
            // Frame retries still deliver messages, but the draft only needs one storage write.
            if (storedRevision.current?.key !== previewStorageKey || storedRevision.current.revision !== payload.previewRevision) {
                window.sessionStorage.setItem(previewStorageKey, JSON.stringify(payload));
                storedRevision.current = { key: previewStorageKey, revision: payload.previewRevision };
            }
        } catch {
            // postMessage remains available if storage is unavailable.
        }
        try {
            channelRef.current?.postMessage({
                type: 'UPDATE_PREVIEW',
                previewInstanceId,
                payload,
            });
        } catch {
            // Ignore channel broadcast error if unavailable.
        }
        iframeRef.current?.contentWindow?.postMessage(payload, window.location.origin);
    }, [previewStorageKey, previewInstanceId]);

    useEffect(() => {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
            const channel = new BroadcastChannel('quickweds-preview-sync');
            channelRef.current = channel;
            channel.onmessage = (event: MessageEvent) => {
                if (event.data?.type === 'PREVIEW_READY' && event.data?.previewInstanceId === previewInstanceId) {
                    sendUpdate();
                }
            };
        }
        return () => {
            channelRef.current?.close();
            channelRef.current = null;
            try {
                storedRevision.current = null;
                window.sessionStorage.removeItem(previewStorageKey);
                window.localStorage.removeItem(previewStorageKey);
            } catch {
                // Ignore storage cleanup issues
            }
        };
    }, [previewInstanceId, previewStorageKey, sendUpdate]);

    useLayoutEffect(() => {
        payloadRevisionRef.current += 1;
        latestPayloadRef.current = { ...previewPayload, previewRevision: payloadRevisionRef.current };
    }, [previewPayload]);

    useEffect(() => {
        // Coalesce typing bursts instead of serializing storage and rendering the
        // entire wedding iframe synchronously before every input paint.
        const timer = window.setTimeout(sendUpdate, 150);
        return () => window.clearTimeout(timer);
    }, [previewPayload, sendUpdate]);

    const syncAfterFrameLoad = useCallback(() => {
        retryTimersRef.current.forEach((timer) => window.clearTimeout(timer));
        sendUpdate();
        retryTimersRef.current = [
            window.setTimeout(sendUpdate, 100),
            window.setTimeout(sendUpdate, 350),
        ];
    }, [sendUpdate]);

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            if (event.origin !== window.location.origin || event.source !== iframeRef.current?.contentWindow) return;
            if (event.data?.type === 'PREVIEW_READY') sendUpdate();
        };

        window.addEventListener('message', handleMessage);
        sendUpdate();
        return () => {
            window.removeEventListener('message', handleMessage);
            retryTimersRef.current.forEach((timer) => window.clearTimeout(timer));
        };
    }, [sendUpdate]);

    if (isMobileView) {
        return (
            <div className="relative h-full w-full overflow-hidden bg-white">
                <iframe
                    ref={iframeRef}
                    src={`/preview?preview=${encodeURIComponent(previewInstanceId)}`}
                    allow="clipboard-write"
                    onLoad={syncAfterFrameLoad}
                    className="block h-full w-full border-0"
                    title="Live Preview"
                />
            </div>
        );
    }

    return (
        <div className="relative overflow-hidden rounded-[2rem] border border-white/60 bg-[linear-gradient(180deg,rgba(255,255,255,0.85),rgba(255,248,244,0.72))] p-4 shadow-[0_30px_90px_rgba(58,42,45,0.12)] backdrop-blur-sm">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent" />
            <div className="absolute -left-12 top-8 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />
            <div className="absolute -right-12 bottom-8 h-32 w-32 rounded-full bg-accent/10 blur-3xl" />
            <div className="mb-4 flex items-center justify-between gap-2 px-1">
                <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-text-secondary/60">Live Preview</p>
                    <p className="mt-1 text-sm font-semibold text-foreground">{templateMeta.name}</p>
                    <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-text-secondary/50">{getTemplateStyleLabel(formData.templateStyle)}</p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            iframeRef.current?.contentWindow?.postMessage(
                                { type: 'REPLAY_ENTRANCE' },
                                window.location.origin
                            );
                        }}
                        title="Replay the opening envelope / entrance door animation"
                        className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-white/90 px-3 py-1.5 text-[11px] font-bold text-foreground shadow-sm transition hover:border-primary/40 hover:bg-white hover:text-primary active:scale-95"
                    >
                        <MailOpen className="h-3.5 w-3.5 text-primary" />
                        <span>Opening Card</span>
                    </button>
                    <a
                        href={`/preview?preview=${encodeURIComponent(previewInstanceId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open full desktop preview in new tab"
                        className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-white/90 px-3 py-1.5 text-[11px] font-bold text-foreground shadow-sm transition hover:border-primary/40 hover:bg-white hover:text-primary active:scale-95"
                    >
                        <Monitor className="h-3.5 w-3.5 text-primary" />
                        <span>Desktop View</span>
                        <ExternalLink className="h-3 w-3 text-text-secondary/60" />
                    </a>
                    <span className="hidden 2xl:inline-block rounded-full border border-primary/15 bg-white/80 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.24em] text-primary shadow-sm">{templateMeta.eyebrow}</span>
                </div>
            </div>

            <div
                className="relative mx-auto overflow-hidden border-[#171717] bg-[#111111] shadow-[0_35px_80px_rgba(0,0,0,0.35)] transition-all duration-300 w-full max-w-[360px] rounded-[2.5rem] border-[8px] h-[640px]"
            >
                <div className="absolute left-1/2 top-0 z-30 h-7 w-36 -translate-x-1/2 rounded-b-[1.4rem] bg-black" />
                <div className="absolute inset-[3px] overflow-hidden bg-white rounded-[2.1rem]">
                    <iframe
                        ref={iframeRef}
                        src={`/preview?preview=${encodeURIComponent(previewInstanceId)}`}
                        allow="clipboard-write"
                        onLoad={syncAfterFrameLoad}
                        className="h-full w-full border-0 rounded-[2.1rem]"
                        title="Live Preview"
                    />
                </div>
            </div>
        </div>
    );
}

export default memo(LivePreview);
