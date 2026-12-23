'use client';

import AttireArtworkEditor from '@/components/AttireArtworkEditor';
import DecorationControls from '@/components/DecorationControls';
import { DEFAULT_DECORATION_SETTINGS, parseDecorationSettings, serializeDecorationSettings } from '@/lib/decoration-settings';
import type { AttireArtworkByGroup, AttireGroup } from '@/lib/dress-code';

import { memo, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Heart, Calendar, MapPin, Palette, CheckCircle2, ArrowRight, ArrowLeft, Send, Camera, Image as ImageIcon, Video, X, Layout, Sparkles, Plus, Trash2, Link as LinkIcon, DollarSign, Music, Shirt, Undo2, Redo2, ChevronDown, Eye, Smartphone, Clock, HelpCircle, FileSpreadsheet, Upload, AlertCircle, Download, Lock, Play, Save } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import AttireIllustration from './AttireIllustration';
import { supabase } from '@/lib/supabase';
import { v4 as uuidv4 } from 'uuid';
import GenerationLoading from './GenerationLoading';
import { useAuth } from '@/context/AuthContext';
import UpgradeButton from './UpgradeButton';
import UpgradeModal from './UpgradeModal';
import BrandingControl from '@/components/BrandingControl';
import { usePlanConfig, usePlanStatus } from '@/hooks/usePlanConfig';
import LivePreview from './LivePreview';
import SignatureLayoutControls, { type SignaturePreviewAction } from './SignatureLayoutControls';
import { consumeSignatureSelection, setSignatureLayout, signatureLayout } from '@/lib/signature-layout';
import { REFERENCE_INVITATIONS } from '@/lib/reference-invitations';
import { CANVA_WEDDING_DESIGNS, getCanvaWeddingDesign } from '@/lib/canva-wedding-designs';
import { CINEMATIC_INVITATIONS, getCinematicInvitation } from '@/lib/cinematic-invitations';
import { canPublishWeddingTemplate, getProPublishTemplateLabel } from '@/lib/pro-templates';
import { getInvitationContentContract, isInvitationContentNote } from '@/lib/invitation-content';
import CinematicInvitationFields from '@/components/CinematicInvitationFields';
import { CEREMONY_PHOTOS_NOTE, getWeddingVenues, isVenueStorageNote, parseVenuePhotos, setVenueNote, venueNote, venueNoteRaw } from '@/lib/wedding-venues';
import VenuePhotoUpload from '@/components/builder/VenuePhotoUpload';
import { UNCUSTOMIZED_DESIGN, PRESERVED_DESIGN, selectBuilderReference, getBuilderRecapSettings, readBuilderDesignCustomization } from '@/lib/builder-design-selection';
import { BUILDER_DRAFT_STORAGE_KEY } from '@/lib/builder-storage';
import { builderDraftKey, readLegacyBuilderDraft, loadBuilderDraft, saveBuilderDraft, deleteBuilderDraft, type BuilderDraftSnapshot } from '@/lib/builder-drafts';
import MarketplacePanel from './builder/MarketplacePanel';
import { MONOGRAM_SHAPES, MONOGRAM_ANIMATIONS, MonogramMark } from './MonogramMark';
import { MonogramExporter } from './MonogramExporter';
import DecorativeLayer from './DecorativeLayer';
import { useLocalUndoRedo } from '@/components/UndoRedoProvider';
import { hasAccountPro } from '@/lib/account';
import { getTemplateUseIntent, hasTemplateUseIntent } from '@/lib/template-use';
import {
    DEFAULT_TEMPLATE_STYLE,
    TEMPLATES,
    getTemplateStyleVariants,
    isTemplateStyleAvailable,
} from '@/lib/template-catalog';
import {
    SECTION_BLOCK_LIBRARY,
    buildPresetPayload,
    deleteTemplatePreset,
    listTemplatePresets,
    saveTemplatePreset,
    type WeddingTemplatePreset,
} from '@/lib/wedding-features';
import {
    buildWeddingSlugCandidates,
    createCollisionSafeWeddingSlug,
    createWeddingSlugBase,
    isMissingPublicSlugColumnError,
    isPublicSlugConflictError,
    sanitizeWeddingSlug,
    withWeddingSlugSuffix,
} from '@/lib/wedding-slugs';
import { getCachedSession } from '@/lib/session-cache';
import { hasStoredSupabaseSession } from '@/lib/supabase-auth';
import { CARD_CONTAINER_STYLES, getMotifSectionTitleGradient, SECTION_TITLE_COLOR_STYLES, SECTION_TITLE_FONT_STYLES } from '@/lib/theme-engine';
import { parseCsv } from '@/lib/guest-list';
import {
    DEFAULT_ENTOURAGE_PROPOSAL_TEMPLATE_KEY,
    ENTOURAGE_PROPOSAL_TEMPLATES,
    getEntourageProposalTemplate,
    getEntourageCardTheme,
    type EntourageProposalTemplateKey,
} from '@/lib/entourage-proposal-templates';
import { EntourageProposalCustomizerSection } from './EntourageProposalCustomizerSection';
import {
    evaluateWeddingPublishHealth,
    type WeddingPublishHealthSummary,
} from '@/lib/wedding-health';
import { parseDressCodeValue, serializeDressCodeValue } from '@/lib/dress-code';
import { getSafeMonogramConfig } from '@/lib/monogram';
import { createMonogramWebm, downloadMonogramImage, requestMonogramMp4 } from '@/lib/monogram-export';

// Helper component for collapsible sections
const Collapsible = memo(function Collapsible({ title, children, isOpen, onToggle, icon: Icon }: { title: string, children: React.ReactNode, isOpen: boolean, onToggle: () => void, icon?: any }) {
    return (
    <div className="border border-border rounded-2xl overflow-hidden bg-white/50 mb-3 transition-all duration-300">
        <button
            type="button"
            onClick={onToggle}
            aria-expanded={isOpen}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-primary/5 transition-colors"
        >
            <div className="flex items-center gap-3">
                {Icon && <Icon className={`w-4 h-4 ${isOpen ? 'text-primary' : 'text-text-secondary'}`} />}
                <span className={`text-sm font-bold uppercase tracking-widest ${isOpen ? 'text-primary' : 'text-foreground'}`}>{title}</span>
            </div>
            <ChevronDown className={`w-4 h-4 text-text-secondary transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
        <AnimatePresence initial={false}>
            {isOpen && (
                <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.3, ease: 'easeInOut' }}
                >
                    <div className="px-5 pb-5 border-t border-border/50 pt-4">
                        {children}
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    </div>
    );
});

const AutoResizeTextarea = memo(function AutoResizeTextarea({
    value,
    onChange,
    className = '',
    ...props
}: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
    value: string;
    onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
}) {
    const ref = useRef<HTMLTextAreaElement>(null);

    const resize = useCallback(() => {
        const element = ref.current;
        if (!element) return;
        element.style.height = 'auto';
        element.style.height = `${element.scrollHeight}px`;
    }, []);

    useEffect(() => {
        resize();
    }, [value, resize]);

    return (
        <textarea
            {...props}
            ref={ref}
            value={value}
            onChange={(event) => {
                onChange(event);
                requestAnimationFrame(resize);
            }}
            onInput={resize}
            className={`${className} overflow-hidden`}
        />
    );
});

function PublishHealthPanel({
    health,
    onGoToStep,
}: {
    health: WeddingPublishHealthSummary;
    onGoToStep: (stepIndex: number) => void;
}) {
    const statusConfig = health.status === 'blocked'
        ? {
            label: 'Needs fixes',
            className: 'border-red-200 bg-red-50 text-red-700',
            barClassName: 'bg-red-500',
        }
        : health.status === 'needs_attention'
            ? {
                label: 'Almost ready',
                className: 'border-amber-200 bg-amber-50 text-amber-700',
                barClassName: 'bg-amber-500',
            }
            : {
                label: 'Ready to publish',
                className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
                barClassName: 'bg-emerald-500',
            };
    const visibleItems = [
        ...health.criticalItems,
        ...health.warningItems,
        ...health.suggestionItems,
    ];

    return (
        <section className="rounded-2xl border border-border bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-primary">Pre-publish checklist</p>
                    <h3 className="mt-2 font-serif text-2xl font-bold text-foreground">Invitation readiness</h3>
                    <p className="mt-1 text-sm leading-6 text-text-secondary">
                        Check your names, date, venue and guest details before sharing your invitation.
                    </p>
                </div>
                <div className={`flex min-w-[132px] items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-black ${statusConfig.className}`}>
                    {health.status === 'ready' ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                    {statusConfig.label}
                </div>
            </div>

            <div className="mt-5">
                <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-sm font-bold text-foreground">{health.score}% complete</span>
                    <span className="text-xs font-semibold text-text-secondary">{health.completedChecks}/{health.totalChecks} checks passed</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-neutral">
                    <div className={`h-full rounded-full transition-all ${statusConfig.barClassName}`} style={{ width: `${health.score}%` }} />
                </div>
            </div>

            {visibleItems.length > 0 ? (
                <div className="mt-5 space-y-2">
                    {visibleItems.map((item) => {
                        const severityClass = item.severity === 'critical'
                            ? 'border-red-100 bg-red-50/70 text-red-700'
                            : item.severity === 'warning'
                                ? 'border-amber-100 bg-amber-50/70 text-amber-700'
                                : 'border-border bg-neutral/40 text-text-secondary';
                        return (
                            <div key={item.id} className={`flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between ${severityClass}`}>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-[9px] font-black uppercase tracking-[0.18em]">{item.severity}</span>
                                        <span className="rounded-full bg-white/75 px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.14em]">{item.stepLabel}</span>
                                    </div>
                                    <p className="mt-1 text-sm font-bold text-foreground">{item.title}</p>
                                    <p className="mt-0.5 text-xs leading-5 opacity-80">{item.description}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onGoToStep(item.stepIndex)}
                                    className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-lg border border-current/15 bg-white px-3 py-2 text-xs font-black uppercase tracking-[0.12em] text-current transition hover:-translate-y-px hover:shadow-sm"
                                >
                                    Fix
                                </button>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
                    Your invitation details are ready. Preview the guest experience before publishing.
                </div>
            )}
        </section>
    );
}

const STEPS = [
    { id: 'details', title: 'Details', icon: Heart },
    { id: 'templates', title: 'Layout', icon: Layout },
    { id: 'theme', title: 'Style', icon: Palette },
    { id: 'logo', title: 'Monogram', icon: Sparkles },
    { id: 'media', title: 'Media', icon: Camera },
    { id: 'dresscode', title: 'Dress Code', icon: Shirt },
    { id: 'gifts', title: 'Gifts', icon: Heart },
    { id: 'rsvp', title: 'RSVP', icon: Calendar },
    { id: 'timeline', title: 'Timeline', icon: Clock },
    { id: 'faq', title: 'FAQs', icon: HelpCircle },
];

const ATTIRE_COLOR_OPTIONS = [
    '#9B1D20', // Garnet Red (Bridesmaids)
    '#D6A79A', // Champagne Rose (Principal Sponsors)
    '#D8C5A6', // Warm Sand (Guest Attire)
    '#D4B89E', // Nude Beige (Guest Attire)
    '#B94E48', // Brick Rose (Guest Attire)
    '#1E4D2B', // Emerald Green
    '#276749', // Forest Green
    '#8A9A86', // Sage Green
    '#1A2B4C', // Deep Navy
    '#6B8EAA', // Dusty Blue
    '#111827', // Midnight Black
    '#1D2330', // Formal Tuxedo
    '#2D3543', // Charcoal Suit
    '#6A1A24', // Rich Burgundy
    '#C86D51', // Terracotta
    '#B76E79', // Rose Gold
    '#E8C5C8', // Blush Pink
    '#D16C78', // Dusty Rose
    '#D4AF37', // Champagne Gold
    '#D6B87C', // Warm Gold
    '#4A154B', // Royal Plum
    '#B57EDC', // Soft Lavender
    '#D6BCFA', // Lilac
    '#744210', // Caramel Bronze
    '#8B8589', // Classic Taupe
    '#F8EEEA', // Pearl / Soft Ivory
];

const ACCENT_STYLES = [
    { id: 'none', name: 'Template original', desc: 'Keep the original section artwork' },
    { id: 'clean', name: 'Quiet luxury', desc: 'Remove shared section ornaments' },
    { id: 'olive', name: 'Olive branch', desc: 'Fine botanical linework' },
    { id: 'pearls', name: 'Pearl oval', desc: 'Delicate heirloom framing' },
    { id: 'coastal', name: 'Coastal shell', desc: 'Airy seaside linework' },
    { id: 'deco', name: 'Deco jewel', desc: 'Architectural geometric detail' },
    { id: 'eucalyptus', name: 'Eucalyptus', desc: 'Soft botanical leaves' },
    { id: 'pampas', name: 'Pampas', desc: 'Boho grass lines' },
    { id: 'ribbon', name: 'Ribbon', desc: 'Silk movement' },
    { id: 'monstera', name: 'Monstera', desc: 'Tropical leaf' },
    { id: 'sakura', name: 'Sakura', desc: 'Cherry blossom' },
    { id: 'gold-arch', name: 'Gold Arch', desc: 'Minimal ceremony arch' },
    { id: 'sparkles', name: 'Sparkles', desc: 'Light dust accents' },
    { id: 'petals', name: 'Petals', desc: 'Floating floral pieces' },
    { id: 'dots', name: 'Dots', desc: 'Confetti texture' },
];

const GALLERY_LAYOUTS = [
    { id: 'auto', name: 'Auto', desc: 'Match the selected template.', cells: ['col-span-2', '', '', 'col-span-2'] },
    { id: 'bento', name: 'Bento', desc: 'Editorial mixed-size photo blocks.', cells: ['col-span-2 row-span-2', '', '', 'col-span-2'] },
    { id: 'vertical', name: 'Vertical', desc: 'Large stacked photos for scrolling down.', cells: ['col-span-2', 'col-span-2', 'col-span-2'] },
    { id: 'horizontal', name: 'Side Scroll', desc: 'Swipe left and right on phones.', cells: ['', '', ''] },
    { id: 'grid', name: 'Grid', desc: 'Clean equal-size preview tiles.', cells: ['', '', '', ''] },
];

const FONTS = [
    { id: 'Elegant', name: 'Elegant Serif', desc: 'Playfair Display + Inter', class: 'font-serif' },
    { id: 'Classic', name: 'Classic Royal', desc: 'Cinzel + Cormorant', class: 'font-classic' },
    { id: 'Modern', name: 'Modern Minimal', desc: 'Montserrat + Inter', class: 'font-modern' },
    { id: 'Romantic', name: 'Romantic Script', desc: 'Great Vibes + Playfair', class: 'font-cursive' },
    { id: 'Traditional', name: 'Traditional', desc: 'Cormorant + Inter', class: 'font-elegant' },
    { id: 'Renaissance', name: 'Renaissance', desc: 'EB Garamond (Timeless Serif)', class: 'font-eb' },
    { id: 'Luxe', name: 'High Luxe', desc: 'Bodoni Moda (Vogue Style)', class: 'font-bodoni' },
    { id: 'Poetic', name: 'Poetic', desc: 'Prata (Soft Serif)', class: 'font-prata' },
    { id: 'Storyteller', name: 'Storyteller', desc: 'Lora (Organic Serif)', class: 'font-lora' },
    { id: 'Academic', name: 'Old World', desc: 'Cardo (Classic Literary)', class: 'font-cardo' },
    { id: 'Editorial', name: 'Editorial', desc: 'Libre Baskerville (Clean)', class: 'font-libre' },
    { id: 'Deco', name: 'Art Deco', desc: 'Marcellus (Architectural)', class: 'font-marcellus' },
    { id: 'Ancient', name: 'Forum', desc: 'Forum (Roman Display)', class: 'font-forum' },
    { id: 'Fairytale', name: 'Fairytale', desc: 'Alice (Whimsical Serif)', class: 'font-alice' },
    { id: 'Artistic', name: 'Artistic', desc: 'Spectral (Contemporary)', class: 'font-spectral' },
    { id: 'Nature', name: 'Natural', desc: 'Fauna One (Organic Sans)', class: 'font-fauna' },
    { id: 'Chic', name: 'Ultra Chic', desc: 'Tenor Sans (Modern Luxury)', class: 'font-tenor' },
    { id: 'Clean', name: 'Questrial', desc: 'Questrial (Soft Geometric)', class: 'font-questrial' },
    { id: 'Bold', name: 'Avant Garde', desc: 'Syne (Artistic & Bold)', class: 'font-syne' },
    { id: 'Calligraphy', name: 'Formal Calligraphy', desc: 'Alex Brush (Classic)', class: 'font-alex' },
    { id: 'SoftScript', name: 'Soft Script', desc: 'Allura (Delicate)', class: 'font-allura' },
    { id: 'Whimsy', name: 'Whimsy Script', desc: 'Arizonia (Playful)', class: 'font-arizonia' },
    { id: 'Handwritten', name: 'Handwritten', desc: 'Dancing Script (Casual)', class: 'font-dancing' },
    { id: 'Italian', name: 'Italian Script', desc: 'Italianno (Sleek)', class: 'font-italianno' },
    { id: 'PremiumScript', name: 'Premium Script', desc: 'Pinyon Script (Luxe)', class: 'font-pinyon' },
    { id: 'MinimalScript', name: 'Minimal Script', desc: 'Sacramento (Retro)', class: 'font-sacramento' },
    { id: 'Ornate', name: 'Ornate Script', desc: 'Tangerine (Elongated)', class: 'font-tangerine' },
    { id: 'Paris', name: 'Parisian', desc: 'Parisienne (Vintage)', class: 'font-parisienne' },
    { id: 'Abril', name: 'Abril Fatface', desc: 'Bold & Elegant Display', class: 'font-abril' },
    { id: 'Upright', name: 'Cormorant Upright', desc: 'Regal Vertical Serif', class: 'font-cormorant-upright' },
    { id: 'Vintage', name: 'Old Standard', desc: 'True Vintage Character', class: 'font-old-standard' },
    { id: 'Josefin', name: 'Josefin Style', desc: 'Geometric & Stylish', class: 'font-josefin' },
    { id: 'Caslon', name: 'Caslon Edit', desc: 'High-end Editorial', class: 'font-caslon' },
    { id: 'Quattro', name: 'Quattrocento', desc: 'Classic Roman Proportion', class: 'font-quattrocento' },
    { id: 'Saint', name: 'Mrs Saint', desc: 'Ultra Fancy Calligraphy', class: 'font-mrs-saint' },
    { id: 'Monsieur', name: 'Monsieur', desc: 'Artistic Fluid Script', class: 'font-monsieur' },
    { id: 'Handmade', name: 'Homemade', desc: 'Charming Handwritten', class: 'font-homemade' },
    { id: 'Mueller', name: 'Herr Muellerhoff', desc: 'Sophisticated Script', class: 'font-herr' },
    { id: 'Lavish', name: 'Lavish Royale', desc: 'Lavishly Yours + Outfit', class: 'font-lavishly' },
    { id: 'RoyalSC', name: 'Royal Small Caps', desc: 'Cormorant SC + Montserrat', class: 'font-cormorant-sc' },
    { id: 'ModernGrotesk', name: 'Modern Grotesk', desc: 'Fraunces + Space Grotesk', class: 'font-space' },
    { id: 'VogueEdit', name: 'Vogue Edition', desc: 'Bodoni + Outfit', class: 'font-bodoni' },
    { id: 'Estate', name: 'Estate Serif', desc: 'Fraunces + Inter', class: 'font-fraunces' }
];

export const LEGACY_TEMPLATES = [
    { id: 'classic', name: 'Classic Elegance', desc: 'Timeless, centered layout with elegant serif typography.', icon: '✨' },
    { id: 'minimal', name: 'Modern Minimal', desc: 'Clean lines, high contrast, and bold sans-serif fonts.', icon: '⬛' },
    { id: 'romantic', name: 'Romantic', desc: 'Soft textures, script fonts, and nostalgic framing.', icon: '📜' },
    { id: 'luxury', name: 'Luxury Editorial', desc: 'Magazine-style layout with large typography and fashion aesthetics.', icon: '📖' },
    { id: 'elopement', name: 'Intimate Elopement', desc: 'Focused on the couple and the journey, perfect for small gatherings.', icon: '🌿' },
    { id: 'traditional', name: 'Traditional Ceremonial', desc: 'Ornate details and majestic styling for grand celebrations.', icon: '👑' },
    { id: 'timeline', name: 'Timeline Based', desc: 'Structured around the order of events and flow of the day.', icon: '⏱️' },
    { id: 'rsvpfocus', name: 'RSVP First', desc: 'Prioritizes guest confirmation with a prominent RSVP section.', icon: '📩' },
    { id: 'cinematic', name: 'Media Forward', desc: 'Video-centric layout for sharing your love story in motion.', icon: '🎥' },
    { id: 'elegance', name: 'Minimal Elegant', desc: 'Sophisticated simplicity with refined typography and spacing.', icon: '🦢' },
    { id: 'artdeco', name: 'Art Deco Gold', desc: 'Geometric patterns and bold, luxurious accents.', icon: '💎' },
    { id: 'boho', name: 'Boho Dream', desc: 'Organic shapes, earthy tones, and whimsical layouts.', icon: '🌸' },
    { id: 'whimsical', name: 'Whimsical Garden', desc: 'Playful animations and soft, watercolor elements.', icon: '🦋' },
    { id: 'urban', name: 'Industrial Urban', desc: 'Raw textures and modern, edgy monospaced fonts.', icon: '🏙️' },
    { id: 'tropical', name: 'Tropical Paradise', desc: 'Vibrant accents and lush, exotic design elements.', icon: '🏝️' },
    { id: 'midnight', name: 'Midnight Luxury', desc: 'Premium dark aesthetic with gold foil accents.', icon: '🌑' },
    { id: 'sakura', name: 'Sakura Blossom', desc: 'Soft pinks, cherry blossoms, and gentle floating petals.', icon: '🌸' },
    { id: 'vogue', name: 'High Fashion', desc: 'Bold typography, asymmetrical layouts, and editorial chic.', icon: '👠' },
    { id: 'rustic', name: 'Rustic Charm', desc: 'Warm wood textures, string lights, and cozy vibes.', icon: '🪵' },
    { id: 'film', name: 'Retro Film', desc: 'Analog photography aesthetic with grain and film borders.', icon: '🎞️' },
    { id: 'glitch', name: 'Cyber Glitch', desc: 'Modern digital art style with chromatic aberration.', icon: '👾' },
    { id: 'vintage', name: 'Vintage Postcard', desc: 'Antique paper textures and classic typography.', icon: '✉️' },
    { id: 'editorial', name: 'Editorial Chic', desc: 'High-fashion magazine layout with bold imagery.', icon: '👠' },
    { id: 'royal', name: 'Royal Proclamation', desc: 'Majestic dark theme with gold heraldry elements.', icon: '👑' },
    { id: 'garden', name: 'Secret Garden', desc: 'Lush greenery, trellis patterns, and botanical elegance.', icon: '🍃' }
];

// Initial form data
const INITIAL_FORM_DATA = {
    brideName: '',
    groomName: '',
    weddingDate: '',
    weddingTime: '',
    venueName: '',
    venueAddress: '',
    mapsLink: '',
    receptionVenueName: '',
    receptionVenueAddress: '',
    receptionMapsLink: '',
    designCustomization: { ...UNCUSTOMIZED_DESIGN },
    motifColor: '#C08081',
    fontStyle: 'Elegant',
    sectionTitleFontStyle: 'default',
    sectionTitleColorStyle: 'motif',
    cardStyle: 'default',
    backgroundStyle: 'gradient',
    template: 'classic',
    templateStyle: DEFAULT_TEMPLATE_STYLE,
    signatureFullChoice: '',
    galleryLayout: 'auto',
    dressCode: '',
    dressCodeColor: '#000000',
    dressCodeSuitColor: '#2D3543',
    dressCodeColors: [] as string[],
    dressCodeNotes: '',
    sponsorDressCode: '',
    sponsorDressCodeColor: '#1A365D',
    sponsorDressCodeSuitColor: '#1D2330',
    sponsorDressCodeColors: [] as string[],
    sponsorDressCodeNotes: '',
    bridesmaidDressCode: '',
    bridesmaidDressCodeColor: '#9B1D20',
    bridesmaidDressCodeColors: [] as string[],
    bridesmaidDressCodeNotes: '',
    includeBridesmaidAttire: false,
    groomsmenDressCode: 'Formal Suit',
    groomsmenSuitColor: '#1D2330',
    groomsmenDressCodeNotes: '',
    includeGroomsmenAttire: false,
    rsvpAllowPlusOnes: true,
    rsvpAllowChildren: true,
    rsvpSearchGuestList: true,
    programTimeline: '',
    faqItems: [] as any[],
    story: '',
    quote: '',
    hashtag: '',
    contactPerson: '',
    rsvpDeadline: '',
    giftBank: '',
    giftAccountName: '',
    giftAccountNumber: '',
    logoInitials: '',
    logoFont: 'Elegant',
    logoShape: 'minimal',
    logoColor: '#C08081',
    logoAnimation: 'none',
    spotifyUrl: '',
    backgroundMusicTitle: '',
    backgroundMusicEnabled: false,
    weddingParty: [] as any[],
    includeEntourageSection: true,
    registryLinks: [] as any[],
    cashFunds: [] as any[],
    paymentLinks: [] as any[],
    isThankYouMode: false,
    thankYouMessage: '',
    photoAlbumLink: '',
    showPhotosInThankYouMode: true,
    showGuestbookInThankYouMode: true,
    photoRecapStyle: 'polaroid' as 'polaroid' | 'grid',
    accentStyle: 'none',
    decorationSettings: { ...DEFAULT_DECORATION_SETTINGS },
    attireArtwork: {} as AttireArtworkByGroup,
};

function readArrayField(value: unknown) {
    if (Array.isArray(value)) return value;
    if (typeof value !== 'string' || !value.trim()) return [];

    try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

const ENTOURAGE_CSV_ALIASES: Record<'name' | 'role' | 'bio' | 'email', string[]> = {
    name: ['name', 'full name', 'member name', 'entourage name', 'person', 'guest name'],
    role: ['role', 'title', 'position', 'entourage role', 'wedding role'],
    bio: ['bio', 'description', 'notes', 'note', 'short bio', 'message'],
    email: ['email', 'email address', 'contact email'],
};

function normalizeCsvHeader(value: string) {
    return value.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function getEntourageCsvIndex(headers: string[], field: keyof typeof ENTOURAGE_CSV_ALIASES) {
    const normalizedHeaders = headers.map(normalizeCsvHeader);
    return normalizedHeaders.findIndex((header) => ENTOURAGE_CSV_ALIASES[field].includes(header));
}

function getErrorMessage(error: unknown) {
    if (!error) return 'Unknown error';
    if (error instanceof Error && error.message) return error.message;
    if (typeof error === 'string') return error;
    if (typeof error === 'object') {
        const record = error as Record<string, unknown>;
        return String(record.message || record.error_description || record.details || record.hint || record.code || JSON.stringify(record));
    }
    return String(error);
}

function createEntourageMemberKey() {
    return `entourage-${uuidv4().slice(0, 12)}`;
}

function normalizeWeddingPartyMember(member: any) {
    const templateKey = getEntourageProposalTemplate(member?.proposalTemplateKey || member?.templateKey).key;
    const proposalHeroImage = typeof member?.proposalHeroImage === 'string' && /^https?:\/\//i.test(member.proposalHeroImage)
        ? member.proposalHeroImage
        : undefined;
    return {
        ...member,
        memberKey: member?.memberKey || member?.id || createEntourageMemberKey(),
        proposalTemplateKey: templateKey,
        proposalMessage: member?.proposalMessage || getEntourageProposalTemplate(templateKey).defaultMessage,
        proposalHeroImage,
    };
}

function isMissingFaqColumnError(error: unknown) {
    if (!error || typeof error !== 'object') return false;
    const record = error as Record<string, unknown>;
    const text = `${record.code || ''} ${record.message || ''} ${record.details || ''}`.toLowerCase();
    return text.includes('faq_items') && (text.includes('column') || text.includes('schema cache') || text.includes('pgrst204'));
}

function isMissingOptionalWeddingColumnError(error: unknown, column: string) {
    if (!error || typeof error !== 'object') return false;
    const record = error as Record<string, unknown>;
    const text = `${record.code || ''} ${record.message || ''} ${record.details || ''} ${record.hint || ''}`.toLowerCase();
    return text.includes(column.toLowerCase()) && (
        text.includes('column') ||
        text.includes('schema cache') ||
        text.includes('could not find') ||
        text.includes('does not exist') ||
        text.includes('pgrst204') ||
        text.includes('42703')
    );
}

function getMissingWeddingColumnName(error: unknown): string | null {
    if (!error || typeof error !== 'object') return null;
    const record = error as Record<string, unknown>;
    const text = `${record.code || ''} ${record.message || ''} ${record.details || ''} ${record.hint || ''}`;
    const pgrstMatch = text.match(/could not find the '([^']+)' column of '(?:public\.)?weddings' in the schema cache/i);
    if (pgrstMatch?.[1]) return pgrstMatch[1];
    const quotedMatch = text.match(/'([^']+)'\s+column/i);
    if (quotedMatch?.[1]) return quotedMatch[1];
    const colMatch = text.match(/column\s+(?:public\.)?(?:weddings\.)?["']?([a-zA-Z0-9_]+)["']?\s+does not exist/i);
    if (colMatch?.[1]) return colMatch[1];
    return null;
}

const MAX_IMAGE_FILE_BYTES = 12 * 1024 * 1024;
const MAX_FREE_VIDEO_FILE_BYTES = 50 * 1024 * 1024;
const MAX_PREMIUM_VIDEO_FILE_BYTES = 100 * 1024 * 1024;
const MAX_CONCURRENT_UPLOADS = 3;

export { BUILDER_DRAFT_STORAGE_KEY } from '@/lib/builder-storage';
export { isMissingOptionalWeddingColumnError, getMissingWeddingColumnName };

export default function BuilderForm() {
    const FREE_TEMPLATE_IDS = usePlanConfig().freeTemplateIds;
    const router = useRouter();
    const { user, isAdmin, loading: authLoading } = useAuth();
    const searchParams = useSearchParams();
    const editId = searchParams?.get('edit');
    const requestedTemplate = searchParams?.get('template');
    const requestedStyle = searchParams?.get('style');
    const templateUsePath = `/builder${searchParams?.toString() ? `?${searchParams.toString()}` : ''}`;
    const templateUseIntent = getTemplateUseIntent(templateUsePath);
    const isTemplateUseSelection = Boolean(templateUseIntent);
    const invalidTemplateUseIntent = hasTemplateUseIntent(templateUsePath) && !templateUseIntent;
    const userId = user?.id || null;
    const [currentStep, setCurrentStep] = useState(0);
    const [loadedEditId, setLoadedEditId] = useState<string | null>(null);
    const [legacyAnnouncement, setLegacyAnnouncement] = useState<{ id: string; key: string } | null>(null);
    const [editLoadError, setEditLoadError] = useState<string | null>(null);
    const [editLoadAttempt, setEditLoadAttempt] = useState(0);
    const appliedTemplateRef = useRef<string | null>(null);
    const weddingLoadRef = useRef<{ id: string; requestId: number } | null>(null);
    const weddingLoadRequestIdRef = useRef(0);

    const [detectedDraft, setDetectedDraft] = useState<BuilderDraftSnapshot | null>(null);
    const [draftDismissed, setDraftDismissed] = useState(false);

    // Scroll to top of the page when the step changes
    useEffect(() => {
        if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, [currentStep]);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [weddingOwnerId, setWeddingOwnerId] = useState<string | null>(null);
    const [existingPublicSlug, setExistingPublicSlug] = useState<string>('');
    
    // Mobile UI state
    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
    const [isDesktopPreview, setIsDesktopPreview] = useState(false);
    const [expandedSection, setExpandedSection] = useState<string | null>(null);
    const [expandedTemplateId, setExpandedTemplateId] = useState<string | null>(null);

    useEffect(() => {
        const mediaQuery = window.matchMedia('(min-width: 1024px)');
        const updatePreviewMode = () => {
            setIsDesktopPreview(mediaQuery.matches);
            if (mediaQuery.matches) setIsPreviewModalOpen(false);
        };

        updatePreviewMode();
        mediaQuery.addEventListener('change', updatePreviewMode);
        return () => mediaQuery.removeEventListener('change', updatePreviewMode);
    }, []);

    useEffect(() => {
        if (!isPreviewModalOpen || isDesktopPreview) return;

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setIsPreviewModalOpen(false);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isPreviewModalOpen, isDesktopPreview]);

    const toggleSection = (id: string) => {
        setExpandedSection(prev => prev === id ? null : id);
    };

    // Undo/Redo functionality
    const {
        state: formData,
        setState: setFormData,
        undo,
        redo,
        canUndo,
        canRedo,
        clear: initializeFormData,
    } = useLocalUndoRedo(INITIAL_FORM_DATA, 50);

    const [signatureAction, setSignatureAction] = useState<SignaturePreviewAction | null>(null);
    const signatureDesign = getCinematicInvitation({ template: formData.template, template_style: formData.templateStyle });
    // Only an explicit choice made after loading this exact edit can lift an
    // existing announcement-only restriction. Draft restores cannot opt in.
    const legacy = editId && legacyAnnouncement?.id === editId ? legacyAnnouncement : null;
    const convertLegacy = Boolean(legacy?.key && signatureDesign?.renderer === 'istudio' && !formData.isThankYouMode &&
        formData.signatureFullChoice === legacy.key + ':' + signatureDesign.id &&
        !signatureLayout(signatureDesign, formData.faqItems).compact);
    // Revoke the one-time confirmation as soon as any selection path leaves
    // this exact style. Re-selecting it, including via undo, cannot revive it.
    if (legacy?.key && !convertLegacy) setLegacyAnnouncement({ id: legacy.id, key: '' });
    const announcementOnly = Boolean(legacy && !convertLegacy);
    const signatureName = signatureDesign?.renderer === 'istudio' && !announcementOnly && !signatureLayout(signatureDesign, formData.faqItems).compact
        ? signatureDesign.name.replace(/ Save the Date$/, '') : undefined;
    const signatureControls = (toolbar: boolean) => {
        if (signatureDesign?.renderer !== 'istudio' || formData.isThankYouMode) return null;
        const preview = (action: SignaturePreviewAction) => {
            setSignatureAction(action);
            if (!isDesktopPreview) setIsPreviewModalOpen(true);
        };
        return <SignatureLayoutControls design={signatureDesign} notes={formData.faqItems} toolbar={toolbar} legacy={!!legacy} announcementOnly={announcementOnly} onPreview={preview} onLayout={full => {
            const options = signatureLayout(signatureDesign, formData.faqItems);
            const target = full ? options.full : options.short || (legacy && signatureDesign);
            if (!target) return;
            if ((options.compact || announcementOnly) === full) {
                const key = full && legacy ? uuidv4() : '';
                if (legacy) setLegacyAnnouncement({ id: legacy.id, key });
                setFormData((previous: typeof formData) => {
                    const selection = selectBuilderReference(previous, target);
                    return { ...selection, faqItems: setSignatureLayout(previous.faqItems, target.id, full),
                        signatureFullChoice: key ? key + ':' + target.id : '' };
                });
            }
            preview({ type: full ? 'SHOW_SIGNATURE_SECTIONS' : 'REPLAY_ENTRANCE', styleId: target.id, compact: !full });
        }} />;
    };
    const previewControls = signatureControls(true);

    useEffect(() => {
        if (editId || !requestedTemplate || !TEMPLATES.some((template) => template.id === requestedTemplate)) return;
        const selectionKey = `${requestedTemplate}:${requestedStyle || ''}`;
        if (appliedTemplateRef.current === selectionKey) return;
        appliedTemplateRef.current = selectionKey;
        const showFull = isTemplateUseSelection && consumeSignatureSelection(requestedStyle);

        setFormData((previous: any) => {
            const nextStyle = requestedStyle && isTemplateStyleAvailable(requestedTemplate, requestedStyle)
                ? requestedStyle
                : isTemplateStyleAvailable(requestedTemplate, previous.templateStyle)
                    ? previous.templateStyle
                    : DEFAULT_TEMPLATE_STYLE;
            const styleVariant = nextStyle !== DEFAULT_TEMPLATE_STYLE
                ? getTemplateStyleVariants(requestedTemplate).find((variant) => variant.id === nextStyle)
                : undefined;
            return {
                ...previous,
                template: requestedTemplate,
                templateStyle: nextStyle,
                ...(showFull ? { faqItems: setSignatureLayout(previous.faqItems, nextStyle, true) } : {}),
                ...(styleVariant?.accent ? { motifColor: styleVariant.accent } : {}),
            };
        });
    }, [editId, requestedTemplate, requestedStyle, isTemplateUseSelection, setFormData]);

    // Keyboard shortcuts for undo/redo
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Don't trigger shortcuts when typing in input fields
            const target = e.target as HTMLElement;
            if (
                target.tagName === 'INPUT' ||
                target.tagName === 'TEXTAREA' ||
                target.contentEditable === 'true'
            ) {
                return;
            }

            if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                undo();
            } else if ((e.metaKey || e.ctrlKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
                e.preventDefault();
                redo();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [undo, redo]);

    const [mediaFiles, setMediaFiles] = useState<{
        heroImage: File | null;
        couplePhoto: File | null;
        teaserVideo: File | null;
        backgroundMusic: File | null;
        giftQr: File | null;
        invitationImages: File[];
        galleryImages: File[];
        receptionVenuePhotos: File[];
        ceremonyVenuePhotos: File[];
        sponsorsAttireReference: File | null;
        guestsAttireReference: File | null;
        bridesmaidsAttireReference: File | null;
        groomsmenAttireReference: File | null;
    }>({
        heroImage: null,
        couplePhoto: null,
        teaserVideo: null,
        backgroundMusic: null,
        giftQr: null,
        invitationImages: [],
        galleryImages: [],
        receptionVenuePhotos: [],
        ceremonyVenuePhotos: [],
        sponsorsAttireReference: null,
        guestsAttireReference: null,
        bridesmaidsAttireReference: null,
        groomsmenAttireReference: null,
    });

    const [previews, setPreviews] = useState<{
        heroImage: string;
        couplePhoto: string;
        teaserVideo: string;
        backgroundMusic: string;
        giftQr: string;
        invitationImages: string[];
        galleryImages: string[];
        receptionVenuePhotos: string[];
        ceremonyVenuePhotos: string[];
        sponsorsAttireReference: string;
        guestsAttireReference: string;
        bridesmaidsAttireReference: string;
        groomsmenAttireReference: string;
    }>({
        heroImage: '',
        couplePhoto: '',
        teaserVideo: '',
        backgroundMusic: '',
        giftQr: '',
        invitationImages: [],
        galleryImages: [],
        receptionVenuePhotos: [],
        ceremonyVenuePhotos: [],
        sponsorsAttireReference: '',
        guestsAttireReference: '',
        bridesmaidsAttireReference: '',
        groomsmenAttireReference: '',
    });
    const previewObjectUrlsRef = useRef(new Set<string>());
    const importedLegacyRef = useRef(false);
    const [draftReadyKey, setDraftReadyKey] = useState('');
    const [draftStatus, setDraftStatus] = useState('');
    const baselineRef = useRef('');
    const dirtyRef = useRef(false);
    const selectionDraftScope = templateUseIntent
        ? `selection:${templateUseIntent.templateId}:${templateUseIntent.style || 'default'}`
        : undefined;
    const scopeKey = userId ? builderDraftKey(userId, editId || selectionDraftScope) : '';
    const isHiddenFaq = (question: string) => isVenueStorageNote(question) || isInvitationContentNote(question);
    const draftFingerprint = JSON.stringify({ formData, previews, files: Object.entries(mediaFiles).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => [key, (Array.isArray(value) ? value : value ? [value] : []).map(file => [file.name, file.size, file.lastModified])]) });
    const restoreDraft = useCallback((draft: BuilderDraftSnapshot) => {
        importedLegacyRef.current = Boolean(draft.legacyImport);
        initializeFormData({ ...INITIAL_FORM_DATA, ...draft.formData, signatureFullChoice: '', designCustomization: readBuilderDesignCustomization(draft.formData.designCustomization) });
        setCurrentStep(draft.currentStep);
        setMediaFiles(previous => ({ ...previous, ...draft.mediaFiles } as typeof mediaFiles));
        const restored = { ...draft.previews };
        for (const [key, value] of Object.entries(draft.mediaFiles)) {
            const files = Array.isArray(value) ? value : value ? [value] : [];
            if (!files.length) continue;
            const urls = files.map(file => { const url = URL.createObjectURL(file); previewObjectUrlsRef.current.add(url); return url; });
            restored[key] = Array.isArray(value)
                ? [...(Array.isArray(restored[key]) ? (restored[key] as string[]).filter(url => !url.startsWith('blob:')) : []), ...urls]
                : urls[0];
        }
        setPreviews(previous => ({ ...previous, ...restored } as typeof previews));
        setDraftDismissed(true);
        setDraftStatus('Recovered local draft. Save to update your invitation.');
    }, [initializeFormData]);
    useEffect(() => {
        if (!scopeKey || (editId && loadedEditId !== editId)) return;
        let active = true;
        baselineRef.current = draftFingerprint;
        dirtyRef.current = false;
        setDraftDismissed(false);
        setDetectedDraft(null);
        loadBuilderDraft(scopeKey).then(draft => {
            if (!active) return;
            if (draft) {
                setDetectedDraft(draft);
                if (!editId && searchParams?.get('resume') === 'draft') restoreDraft(draft);
            } else if (!editId && !isTemplateUseSelection) {
                const legacy = readLegacyBuilderDraft(window.localStorage.getItem(BUILDER_DRAFT_STORAGE_KEY), mediaFiles, previews);
                if (legacy) {
                    setDetectedDraft(legacy);
                    setDraftStatus('An older draft is available on this browser. Restore it only if it is yours; previously selected media must be selected again.');
                }
            }
        }).catch(() => { if (active) setDraftStatus('Local recovery is unavailable. Keep this tab open until you save.'); })
            .finally(() => { if (active) setDraftReadyKey(scopeKey); });
        return () => { active = false; };
        // A scope is initialized once after the saved wedding has loaded.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scopeKey, editId, loadedEditId, restoreDraft]);
    useEffect(() => {
        if (invalidTemplateUseIntent || !scopeKey || draftReadyKey !== scopeKey || isSubmitting || (detectedDraft && !draftDismissed)) return;
        dirtyRef.current = draftFingerprint !== baselineRef.current;
        if (!dirtyRef.current) return;
        setDraftStatus('Saving local draft…');
        const timer = setTimeout(() => {
            const draftPayload: BuilderDraftSnapshot = { formData, currentStep, updatedAt: new Date().toISOString(), mediaFiles, previews };
            saveBuilderDraft(scopeKey, draftPayload).then(() => setDraftStatus('Draft saved on this device. Invitation changes still need saving.'))
                .catch(() => setDraftStatus('Could not save a local draft. Save your invitation before leaving.'));
        }, 750);
        return () => clearTimeout(timer);
    }, [scopeKey, draftReadyKey, draftFingerprint, formData, currentStep, mediaFiles, previews, isSubmitting, detectedDraft, draftDismissed, invalidTemplateUseIntent]);
    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => { if (dirtyRef.current) { event.preventDefault(); event.returnValue = ''; } };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, []);


    useEffect(() => {
        const objectUrls = previewObjectUrlsRef.current;
        return () => {
            for (const url of objectUrls) URL.revokeObjectURL(url);
            objectUrls.clear();
        };
    }, []);

    const [isPremium, setIsPremium] = useState(true);
    const [showMonogramProModal, setShowMonogramProModal] = useState(false);
    const [savedPresets, setSavedPresets] = useState<WeddingTemplatePreset[]>([]);
    const [accountIsPro, setAccountIsPro] = useState(false);
    const [weddingIsPro, setWeddingIsPro] = useState(false);
    const persistedPlan = usePlanStatus(editId || '');
    const legacyTemplate = persistedPlan?.legacyTemplate;
    const isGrandfatheredProTemplate = Boolean(legacyTemplate?.published && legacyTemplate.template === formData.template && (legacyTemplate.template_style || 'default') === (formData.templateStyle || 'default'));
    const monogramExportRef = useRef<SVGSVGElement>(null);
    const [monogramExporting, setMonogramExporting] = useState<'png' | 'jpg' | 'mp4' | null>(null);
    const [monogramPreviewNonce, setMonogramPreviewNonce] = useState(0);
    const [activeWeddingCount, setActiveWeddingCount] = useState(0);
    const [entourageImportStatus, setEntourageImportStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [customizingMemberIndex, setCustomizingMemberIndex] = useState<number | null>(null);
    const hasMonogramPro = isAdmin || accountIsPro || weddingIsPro;
    const selectedProTemplateLabel = getProPublishTemplateLabel({ template: formData.template, template_style: formData.templateStyle }) || (!FREE_TEMPLATE_IDS.includes(formData.template) ? 'Premium' : null);
    const requiresProToPublish = (!hasMonogramPro && !isGrandfatheredProTemplate && Boolean(selectedProTemplateLabel)) || !canPublishWeddingTemplate({
        template: formData.template,
        template_style: formData.templateStyle,
        isAdmin,
        accountIsPro,
        weddingIsPro,
        grandfathered: isGrandfatheredProTemplate,
    });
    const freeWebsiteLimitReached = !editId && !isAdmin && !accountIsPro && activeWeddingCount >= 3;
    const [upgradeModal, setUpgradeModal] = useState<{
        isOpen: boolean;
        title?: string;
        description?: string;
        scope?: 'wedding' | 'account';
        featureHighlight?: string;
        secondaryAction?: { label: string; onClick: () => void };
    }>({ isOpen: false });

    const openProUpgrade = (options?: {
        title?: string;
        description?: string;
        scope?: 'wedding' | 'account';
        featureHighlight?: string;
        secondaryAction?: { label: string; onClick: () => void };
    }) => {
        setUpgradeModal({
            isOpen: true,
            title: options?.title,
            description: options?.description,
            scope: options?.scope || 'wedding',
            featureHighlight: options?.featureHighlight,
            secondaryAction: options?.secondaryAction,
        });
    };

    const switchToFreeTemplate = useCallback(() => {
        setFormData((previous: typeof formData) => ({
            ...previous,
            template: 'classic',
            templateStyle: DEFAULT_TEMPLATE_STYLE,
        }));
        setUpgradeModal((prev) => ({ ...prev, isOpen: false }));
    }, []);
    const publishHealth = useMemo(() => evaluateWeddingPublishHealth(formData, {
        heroImage: Boolean(mediaFiles.heroImage || previews.heroImage),
        couplePhoto: Boolean(mediaFiles.couplePhoto || previews.couplePhoto),
        giftQr: Boolean(mediaFiles.giftQr || previews.giftQr),
        backgroundMusic: Boolean(mediaFiles.backgroundMusic || previews.backgroundMusic),
        galleryCount: (Array.isArray(previews.galleryImages) && previews.galleryImages.length > 0) ? previews.galleryImages.length : mediaFiles.galleryImages.length,
        invitationCount: (Array.isArray(previews.invitationImages) && previews.invitationImages.length > 0) ? previews.invitationImages.length : mediaFiles.invitationImages.length,
    }), [formData, mediaFiles, previews]);

    const applyMotifColor = useCallback((color: string) => {
        setFormData((prev: any) => ({
            ...prev,
            motifColor: color,
            designCustomization: { ...(prev.designCustomization || PRESERVED_DESIGN), motifColor: true },
        }));
    }, [setFormData]);

    useEffect(() => {
        if (invalidTemplateUseIntent) {
            router.replace('/templates?unavailable=1');
            return;
        }
        if (authLoading || user || hasStoredSupabaseSession()) return;
        const currentTarget = typeof window !== 'undefined'
            ? `${window.location.pathname}${window.location.search}`
            : '/builder';
        window.location.replace(`/login?next=${encodeURIComponent(currentTarget)}`);
    }, [authLoading, user, invalidTemplateUseIntent, router]);

    const loadAccountLimitState = useCallback(async () => {
        if (!user) {
            setAccountIsPro(false);
            setActiveWeddingCount(0);
            return { isPro: false, activeCount: 0 };
        }

        const [profileResult, countResult] = await Promise.all([
            supabase
                .from('user_app_profiles')
                .select('is_pro, payment_status, account_type')
                .eq('user_id', user.id)
                .maybeSingle(),
            supabase
                .from('weddings')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', user.id)
                .is('deleted_at', null),
        ]);

        if (profileResult.error) {
            if (isTemplateUseSelection) throw new Error('Unable to verify your account. Please try again.');
            console.warn('Account Pro profile check skipped:', profileResult.error);
        }
        if (isTemplateUseSelection && profileResult.data?.account_type === 'supplier') {
            router.replace('/supplier/dashboard');
            throw new Error('Use a couple account to customize a wedding template.');
        }

        if (countResult.error) {
            throw countResult.error;
        }

        const isPro = hasAccountPro(profileResult.data);
        const activeCount = countResult.count || 0;
        setAccountIsPro(isPro);
        setActiveWeddingCount(activeCount);
        return { isPro, activeCount };
    }, [user, router, isTemplateUseSelection]);

    useEffect(() => {
        if (invalidTemplateUseIntent) return;
        if (!authLoading && !user) {
            const currentTarget = typeof window !== 'undefined'
                ? `${window.location.pathname}${window.location.search}`
                : '/builder';
            router.replace(`/login?next=${encodeURIComponent(currentTarget)}`);
        }

        setIsPremium(true);

        // BUG #12 FIX: Restore pending wedding data from sessionStorage after login redirect
        if (userId && !editId && !isTemplateUseSelection && typeof window !== 'undefined') {
            const pendingData = window.sessionStorage.getItem('pending_wedding_data');
            if (pendingData) {
                try {
                    const restored = JSON.parse(pendingData);
                    initializeFormData({ ...INITIAL_FORM_DATA, ...restored, designCustomization: readBuilderDesignCustomization(restored.designCustomization) });
                    window.sessionStorage.removeItem('pending_wedding_data');
                    console.log('✅ Restored pending wedding form data from session');
                } catch (e) {
                    console.warn('Could not restore pending wedding data:', e);
                    window.sessionStorage.removeItem('pending_wedding_data');
                }
            }
        }

        if (userId && editId && loadedEditId !== editId && weddingLoadRef.current?.id !== editId) {
            const requestId = ++weddingLoadRequestIdRef.current;
            weddingLoadRef.current = { id: editId, requestId };
            setEditLoadError(null);

            const fetchWedding = async () => {
                try {
                    const { data: sessionData } = await getCachedSession();
                    const token = sessionData.session?.access_token;
                    if (!token) throw new Error('Your session expired. Please sign in again to edit this wedding.');

                    const response = await fetch(`/api/planner/load?weddingId=${encodeURIComponent(editId)}`, {
                        headers: {
                            Authorization: `Bearer ${token}`,
                        },
                    });
                    if (!response.ok) {
                        const errBody = await response.json().catch(() => ({}));
                        throw new Error(errBody?.error || `Could not load this wedding (status ${response.status}).`);
                    }

                    const result = await response.json().catch(() => ({}));
                    const data = result.wedding;

                    // Ignore a response from an older edit route. More importantly,
                    // this request is registered before it starts, so auth refreshes
                    // cannot launch another load that overwrites unsaved builder edits.
                    if (weddingLoadRef.current?.requestId !== requestId) return;

                    if (!data || (result.accessRole !== 'owner' && result.accessRole !== 'partner')) {
                        setEditLoadError('You do not have permission to edit this wedding, or it could not be found.');
                        return;
                    }

                    // Builder features are included on the free plan. Paid status now unlocks Planner Pro.
                    setIsPremium(true);
                    if (result.accountProfile) {
                        setAccountIsPro(hasAccountPro(result.accountProfile));
                    }
                    if (data.is_premium || data.payment_status === 'paid') {
                        setWeddingIsPro(true);
                    }
                    setWeddingOwnerId(data.user_id || userId);
                    setLegacyAnnouncement(data.is_save_the_date === true ? { id: editId, key: '' } : null);
                    setExistingPublicSlug(typeof data.public_slug === 'string' ? data.public_slug : '');
                    const dressCodeSettings = parseDressCodeValue(data.dress_code, data.motif_color);

                    initializeFormData({
                        signatureFullChoice: '',
                        designCustomization: { ...PRESERVED_DESIGN },
                        brideName: data.bride_name || '',
                        groomName: data.groom_name || '',
                        weddingDate: data.wedding_date || '',
                        weddingTime: data.wedding_time || '',
                        venueName: data.venue_name || '',
                        venueAddress: data.venue_address || '',
                        mapsLink: data.maps_link || '',
                        receptionVenueName: data.reception_venue_name || '',
                        receptionVenueAddress: data.reception_venue_address || '',
                        receptionMapsLink: data.reception_maps_link || '',
                        motifColor: data.motif_color || '#C08081',
                        fontStyle: data.font_style || 'Elegant',
                        sectionTitleFontStyle: data.section_title_font_style || 'default',
                        sectionTitleColorStyle: data.section_title_color_style || 'motif',
                        cardStyle: data.card_style || 'default',
                        backgroundStyle: data.background_style || 'gradient',
                        template: data.template || 'classic',
                        templateStyle: data.template_style || DEFAULT_TEMPLATE_STYLE,
                        galleryLayout: data.gallery_layout || 'auto',
                        dressCode: dressCodeSettings.guests.attire,
                        dressCodeColor: dressCodeSettings.guests.color,
                        dressCodeSuitColor: dressCodeSettings.guests.suitColor || '#2D3543',
                        dressCodeColors: dressCodeSettings.guests.colors || [dressCodeSettings.guests.color],
                        dressCodeNotes: dressCodeSettings.guests.notes || '',
                        sponsorDressCode: dressCodeSettings.sponsors.attire,
                        sponsorDressCodeColor: dressCodeSettings.sponsors.color,
                        sponsorDressCodeSuitColor: dressCodeSettings.sponsors.suitColor || '#1D2330',
                        sponsorDressCodeColors: dressCodeSettings.sponsors.colors || [dressCodeSettings.sponsors.color],
                        sponsorDressCodeNotes: dressCodeSettings.sponsors.notes || '',
                        bridesmaidDressCode: dressCodeSettings.bridesmaids?.attire || 'Formal Dress',
                        bridesmaidDressCodeColor: dressCodeSettings.bridesmaids?.color || '#9B1D20',
                        bridesmaidDressCodeColors: dressCodeSettings.bridesmaids?.colors || ['#9B1D20'],
                        bridesmaidDressCodeNotes: dressCodeSettings.bridesmaids?.notes || 'Garnet Red Only',
                        includeBridesmaidAttire: Boolean(dressCodeSettings.bridesmaids),
                        groomsmenDressCode: dressCodeSettings.groomsmen?.attire || 'Formal Suit',
                        groomsmenSuitColor: dressCodeSettings.groomsmen?.suitColor || dressCodeSettings.groomsmen?.color || '#1D2330',
                        groomsmenDressCodeNotes: dressCodeSettings.groomsmen?.notes || '',
                        includeGroomsmenAttire: Boolean(dressCodeSettings.groomsmen),
                        rsvpAllowPlusOnes: data.rsvp_allow_plus_ones !== false,
                        rsvpAllowChildren: data.rsvp_allow_children !== false,
                        rsvpSearchGuestList: data.rsvp_search_guest_list !== false,
                        programTimeline: data.program_timeline || '',
                        faqItems: readArrayField(data.faq_items),
                        story: data.story || '',
                        quote: data.quote || '',
                        hashtag: data.hashtag || '',
                        contactPerson: data.contact_person || '',
                        rsvpDeadline: data.rsvp_deadline || '',
                        giftBank: data.gift_bank || '',
                        giftAccountName: data.gift_account_name || '',
                        giftAccountNumber: data.gift_account_number || '',
                        logoInitials: data.logo_initials || '',
                        logoFont: data.logo_font || 'Elegant',
                        logoShape: data.logo_shape || 'minimal',
                        logoColor: data.logo_color || data.motif_color,
                        logoAnimation: data.logo_animation || 'none',
                        spotifyUrl: data.spotify_playlist_url || '',
                        backgroundMusicTitle: data.background_music_title || '',
                        backgroundMusicEnabled: data.background_music_enabled || false,
                        weddingParty: readArrayField(data.wedding_party).map(normalizeWeddingPartyMember),
                        includeEntourageSection: data.include_entourage_section !== false,
                        registryLinks: readArrayField(data.gift_registry_links),
                        cashFunds: readArrayField(data.cash_funds),
                        paymentLinks: readArrayField(data.payment_links),
                        isThankYouMode: data.is_thank_you_mode || false,
                        thankYouMessage: data.thank_you_message || '',
                        photoAlbumLink: data.photo_album_link || '',
                        showPhotosInThankYouMode: data.show_photos_in_thank_you_mode !== false,
                        showGuestbookInThankYouMode: data.show_guestbook_in_thank_you_mode !== false,
                        photoRecapStyle: (data.photo_recap_style === 'grid' ? 'grid' : 'polaroid') as 'polaroid' | 'grid',
                        accentStyle: parseDecorationSettings(data.accent_style).accent,
                        decorationSettings: parseDecorationSettings(data.accent_style),
                        attireArtwork: { sponsors: dressCodeSettings.sponsors.artwork, guests: dressCodeSettings.guests.artwork, bridesmaids: dressCodeSettings.bridesmaids?.artwork, groomsmen: dressCodeSettings.groomsmen?.artwork },
                    });
                    let inviteImages: string[] = [];
                    try {
                        if (data.invitation_image && data.invitation_image.startsWith('[')) {
                            inviteImages = JSON.parse(data.invitation_image);
                        } else if (data.invitation_image) {
                            inviteImages = [data.invitation_image];
                        }
                    } catch {
                        if (data.invitation_image) inviteImages = [data.invitation_image];
                    }

                    setPreviews({
                        heroImage: data.hero_image || '',
                        couplePhoto: data.couple_photo || '',
                        teaserVideo: (data as any).teaser_video || '',
                        backgroundMusic: (data as any).background_music_url || '',
                        giftQr: data.gift_qr_image || '',
                        invitationImages: inviteImages,
                        galleryImages: readArrayField(data.gallery_images) as string[],
                        receptionVenuePhotos: parseVenuePhotos(data.reception_venue_photos),
                        ceremonyVenuePhotos: getWeddingVenues(data).ceremony.photos,
                        sponsorsAttireReference: dressCodeSettings.sponsors.artwork?.referenceImage || '',
                        guestsAttireReference: dressCodeSettings.guests.artwork?.referenceImage || '',
                        bridesmaidsAttireReference: dressCodeSettings.bridesmaids?.artwork?.referenceImage || '',
                        groomsmenAttireReference: dressCodeSettings.groomsmen?.artwork?.referenceImage || '',

                    });

                    setLoadedEditId(editId);
                } catch (error) {
                    console.error('[builder] Failed to load wedding for editing', { editId, error });
                    if (weddingLoadRef.current?.requestId === requestId) {
                        setEditLoadError(error instanceof Error ? error.message : 'Unable to load your saved wedding right now.');
                    }
                } finally {
                    if (weddingLoadRef.current?.requestId === requestId) {
                        weddingLoadRef.current = null;
                    }
                }
            };
            void fetchWedding();
        }
    }, [userId, authLoading, router, editId, loadedEditId, editLoadAttempt, initializeFormData, invalidTemplateUseIntent, isTemplateUseSelection]);

    useEffect(() => {
        if (!user) {
            setAccountIsPro(false);
            setActiveWeddingCount(0);
            return;
        }

        void loadAccountLimitState().catch((err) => {
            console.warn('[builder] Failed to load account limits:', err);
        });
    }, [user, loadAccountLimitState]);

    useEffect(() => {
        let active = true;
        const loadPresets = async () => {
            if (!user) return;
            try {
                const presets = await listTemplatePresets(user.id);
                if (active) setSavedPresets(presets);
            } catch (err) {
                console.warn('[builder] Failed to load saved presets:', err);
            }
        };

        void loadPresets();
        return () => {
            active = false;
        };
    }, [user]);

    const nextStep = () => setCurrentStep((prev) => Math.min(prev + 1, STEPS.length - 1));
    const prevStep = () => setCurrentStep((prev) => Math.max(prev - 1, 0));

    const handleArrayAdd = (field: string, item: any) => {
        const nextItem = field === 'weddingParty' ? normalizeWeddingPartyMember(item) : item;
        setFormData((prev: any) => ({ ...prev, [field]: [...(prev[field] || []), nextItem] }));
    };
    const handleArrayRemove = (field: string, index: number) => {
        setFormData((prev: any) => ({ ...prev, [field]: (prev[field] || []).filter((_: any, i: number) => i !== index) }));
    };
    const handleArrayChange = (field: string, index: number, key: string, value: any) => {
        setFormData((prev: any) => {
            const newArr = [...(prev[field] || [])];
            const currentItem = { ...newArr[index], [key]: value };
            if (field === 'weddingParty' && key === 'proposalTemplateKey') {
                currentItem.proposalMessage = getEntourageProposalTemplate(value).defaultMessage;
            }
            newArr[index] = currentItem;
            return { ...prev, [field]: newArr };
        });
    };

    const handleEntourageCsvImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        try {
            const parsed = parseCsv(await file.text());
            if (parsed.length < 2) {
                throw new Error('Upload a CSV with a header row and at least one entourage member.');
            }

            const [headers, ...rows] = parsed;
            const nameIndex = getEntourageCsvIndex(headers, 'name');
            if (nameIndex < 0) {
                throw new Error('CSV needs a name column. Accepted headers include name, full name, or member name.');
            }

            const roleIndex = getEntourageCsvIndex(headers, 'role');
            const bioIndex = getEntourageCsvIndex(headers, 'bio');
            const emailIndex = getEntourageCsvIndex(headers, 'email');
            const importedMembers = rows
                .map((row) => ({
                    memberKey: createEntourageMemberKey(),
                    name: (row[nameIndex] || '').trim(),
                    role: roleIndex >= 0 ? (row[roleIndex] || '').trim() : '',
                    bio: bioIndex >= 0 ? (row[bioIndex] || '').trim() : '',
                    email: emailIndex >= 0 ? (row[emailIndex] || '').trim() : '',
                    proposalTemplateKey: DEFAULT_ENTOURAGE_PROPOSAL_TEMPLATE_KEY,
                    proposalMessage: getEntourageProposalTemplate(DEFAULT_ENTOURAGE_PROPOSAL_TEMPLATE_KEY).defaultMessage,
                }))
                .filter((member) => member.name.length > 0);

            if (importedMembers.length === 0) {
                throw new Error('No entourage names were found in the CSV.');
            }

            setFormData((prev: any) => ({
                ...prev,
                weddingParty: [...(prev.weddingParty || []), ...importedMembers.map(normalizeWeddingPartyMember)],
                includeEntourageSection: true,
            }));
            setEntourageImportStatus({
                type: 'success',
                message: `Imported ${importedMembers.length} entourage member${importedMembers.length === 1 ? '' : 's'}.`,
            });
        } catch (error: unknown) {
            setEntourageImportStatus({
                type: 'error',
                message: error instanceof Error ? error.message : 'Unable to import that CSV file.',
            });
        } finally {
            event.target.value = '';
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData((prev: any) => ({ ...prev, [name]: value }));
    };

    const resolvePublicSlug = useCallback(async (weddingId: string) => {
        const currentSlug = sanitizeWeddingSlug(existingPublicSlug);
        if (currentSlug) return currentSlug;

        const base = createWeddingSlugBase(formData.brideName, formData.groomName);
        const candidates = buildWeddingSlugCandidates(base, weddingId);
        // Never fall back to the bare name slug: if availability cannot be confirmed,
        // use an id-suffixed slug that is practically unique.
        const safeFallback = withWeddingSlugSuffix(base, weddingId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toLowerCase());

        // Availability must be checked server-side: RLS only lets a user read their own
        // weddings, so a browser query cannot see slugs that belong to other couples.
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData.session?.access_token;
            if (!token) return safeFallback;

            const response = await fetch('/api/weddings/slug-availability', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ weddingId, candidates }),
            });
            if (!response.ok) {
                console.warn('Public slug availability check failed with status', response.status);
                return safeFallback;
            }
            const result = await response.json().catch(() => ({}));
            if (result?.supported === false) return '';
            const available = typeof result?.slug === 'string' ? sanitizeWeddingSlug(result.slug) : '';
            return available || safeFallback;
        } catch (error) {
            console.warn('Public slug availability check skipped:', error);
            return safeFallback;
        }
    }, [existingPublicSlug, formData.brideName, formData.groomName]);

    const applyPreset = (preset: Record<string, any>) => {
        setFormData((prev: any) => ({
            ...prev,
            ...preset,
            designCustomization: { ...PRESERVED_DESIGN },
        }));
    };

    const applySectionBlock = (blockId: string) => {
        const block = SECTION_BLOCK_LIBRARY.find((entry) => entry.id === blockId);
        if (!block) return;

        const partial = block.apply(formData);
        setFormData((prev: any) => ({
            ...prev,
            ...partial,
        }));
    };

    const handleSaveCurrentPreset = async () => {
        if (!user) return;

        const name = window.prompt('Preset name');
        if (!name?.trim()) return;

        try {
            const preset = await saveTemplatePreset({
                userId: user.id,
                name: name.trim(),
                templateId: formData.template,
                description: `${formData.template} preset saved from builder`,
                presetData: buildPresetPayload(formData),
            });
            setSavedPresets((prev) => [preset, ...prev]);
        } catch (error: any) {
            alert(error.message || 'Failed to save preset');
        }
    };

    const handleDeletePreset = async (presetId: string) => {
        try {
            await deleteTemplatePreset(presetId);
            setSavedPresets((prev) => prev.filter((preset) => preset.id !== presetId));
        } catch (error: any) {
            alert(error.message || 'Failed to delete preset');
        }
    };

    const createLocalPreview = (file: File) => {
        const url = URL.createObjectURL(file);
        previewObjectUrlsRef.current.add(url);
        return url;
    };

    const releaseLocalPreview = (url: string | undefined) => {
        if (!url || !previewObjectUrlsRef.current.delete(url)) return;
        URL.revokeObjectURL(url);
    };

    const isPersistedMediaUrl = (url: unknown): url is string => (
        typeof url === 'string'
        && url.trim().length > 0
        && !url.startsWith('blob:')
    );

    const persistedMediaUrls = (urls: unknown): string[] => (
        Array.isArray(urls) ? urls.filter(isPersistedMediaUrl) : []
    );

    const validateImageFiles = (files: File[]) => {
        const invalidType = files.find((file) => !file.type.startsWith('image/'));
        if (invalidType) {
            alert(`${invalidType.name} is not a supported image file.`);
            return false;
        }

        const oversized = files.find((file) => file.size > MAX_IMAGE_FILE_BYTES);
        if (oversized) {
            alert(`${oversized.name} is larger than 12MB. Please resize or compress it before uploading.`);
            return false;
        }

        return true;
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, field: string) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        if (field.endsWith('AttireReference')) {
            const file = files[0];
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 6 * 1024 * 1024) {
                alert('Choose a JPG, PNG or WebP image up to 6 MB.');
                e.target.value = '';
                return;
            }
            releaseLocalPreview(previews[field as keyof typeof previews] as string);
            setMediaFiles(previous => ({ ...previous, [field]: file }));
            setPreviews(previous => ({ ...previous, [field]: createLocalPreview(file) }));
            e.target.value = '';
        } else if (field === 'galleryImages') {
            const newFiles = Array.from(files);
            if (!validateImageFiles(newFiles)) return;
            if (!isPremium && (mediaFiles.galleryImages.length + newFiles.length) > 12) {
                openProUpgrade({
                    title: 'Unlock Unlimited Photo Gallery',
                    description: 'Free weddings include up to 12 gallery photos. Upgrade to Planner Pro for unlimited gallery uploads and high-res photos.',
                    featureHighlight: 'Unlimited photo gallery uploads and guest photo sharing',
                });
                return;
            }
            setMediaFiles(prev => ({ ...prev, galleryImages: [...prev.galleryImages, ...newFiles] }));
            const previewUrls = newFiles.map(createLocalPreview);
            setPreviews(prev => ({ ...prev, galleryImages: [...prev.galleryImages, ...previewUrls] }));
        } else if (field === 'invitationImages') {
            const newFiles = Array.from(files);
            if (!validateImageFiles(newFiles)) return;
            setMediaFiles(prev => ({ ...prev, invitationImages: [...prev.invitationImages, ...newFiles] }));
            const previewUrls = newFiles.map(createLocalPreview);
            setPreviews(prev => ({ ...prev, invitationImages: [...prev.invitationImages, ...previewUrls] }));
        } else if (field === 'receptionVenuePhotos' || field === 'ceremonyVenuePhotos') {
            const newFiles = Array.from(files);
            if (!validateImageFiles(newFiles)) return;
            setMediaFiles(prev => ({ ...prev, [field]: [...prev[field], ...newFiles] }));
            const previewUrls = newFiles.map(createLocalPreview);
            setPreviews(prev => ({ ...prev, [field]: [...prev[field], ...previewUrls] }));
            e.target.value = '';
        } else {
            const file = files[0];
            if (field === 'teaserVideo') {
                if (!file.type.startsWith('video/')) {
                    alert('Please upload a supported video file.');
                    return;
                }
                const limit = isPremium ? MAX_PREMIUM_VIDEO_FILE_BYTES : MAX_FREE_VIDEO_FILE_BYTES;
                if (file.size > limit) {
                    alert(`Videos must be ${isPremium ? '100MB' : '50MB'} or smaller. Please compress the video and try again.`);
                    return;
                }
            }

            if (['heroImage', 'couplePhoto', 'giftQr', 'invitationImage'].includes(field) && !validateImageFiles([file])) {
                return;
            }

            if (field === 'backgroundMusic') {
                const limit = 15 * 1024 * 1024; // 15MB
                if (!file.type.startsWith('audio/')) {
                    alert('Please upload an audio file such as MP3, M4A, WAV, or OGG.');
                    return;
                }
                if (file.size > limit) {
                    alert('Background music must be 15MB or smaller. Please compress the audio file and try again.');
                    return;
                }
                setFormData((prev: any) => ({
                    ...prev,
                    backgroundMusicEnabled: true,
                    backgroundMusicTitle: prev.backgroundMusicTitle || file.name.replace(/\.[^.]+$/, ''),
                }));
            }

            setMediaFiles((prev: any) => ({ ...prev, [field]: file }));

            if (field === 'heroImage' || field === 'couplePhoto' || field === 'giftQr' || field === 'teaserVideo' || field === 'backgroundMusic' || field === 'invitationImage') {
                const previewUrl = createLocalPreview(file);
                setPreviews((prev: any) => {
                    releaseLocalPreview(prev[field]);
                    return { ...prev, [field]: previewUrl };
                });
            }
        }
    };

    const removeFile = (field: string, index?: number) => {
        if (field === 'galleryImages' && index !== undefined) {
            const targetPreview = previews.galleryImages[index];
            releaseLocalPreview(targetPreview);

            if (targetPreview && !isPersistedMediaUrl(targetPreview)) {
                const localBlobsBefore = previews.galleryImages
                    .slice(0, index)
                    .filter((url) => !isPersistedMediaUrl(url)).length;
                setMediaFiles(mPrev => ({
                    ...mPrev,
                    galleryImages: mPrev.galleryImages.filter((_, i) => i !== localBlobsBefore),
                }));
            }

            setPreviews(prev => ({ ...prev, galleryImages: prev.galleryImages.filter((_, i) => i !== index) }));
        } else if (field === 'invitationImages' && index !== undefined) {
            const targetPreview = previews.invitationImages[index];
            releaseLocalPreview(targetPreview);

            if (targetPreview && !isPersistedMediaUrl(targetPreview)) {
                const localBlobsBefore = previews.invitationImages
                    .slice(0, index)
                    .filter((url) => !isPersistedMediaUrl(url)).length;
                setMediaFiles(mPrev => ({
                    ...mPrev,
                    invitationImages: mPrev.invitationImages.filter((_, i) => i !== localBlobsBefore),
                }));
            }

            setPreviews(prev => ({ ...prev, invitationImages: prev.invitationImages.filter((_, i) => i !== index) }));
        } else if ((field === 'receptionVenuePhotos' || field === 'ceremonyVenuePhotos') && index !== undefined) {
            const targetPreview = previews[field][index];
            releaseLocalPreview(targetPreview);

            if (targetPreview && !isPersistedMediaUrl(targetPreview)) {
                const localBlobsBefore = previews[field]
                    .slice(0, index)
                    .filter((url) => !isPersistedMediaUrl(url)).length;
                setMediaFiles(mPrev => ({
                    ...mPrev,
                    [field]: mPrev[field].filter((_, i) => i !== localBlobsBefore),
                }));
            }

            setPreviews(prev => ({ ...prev, [field]: prev[field].filter((_, i) => i !== index) }));
        } else if (field === 'backgroundMusic') {
            releaseLocalPreview(previews.backgroundMusic);
            setMediaFiles(prev => ({ ...prev, backgroundMusic: null }));
            setPreviews(prev => ({ ...prev, backgroundMusic: '' }));
            setFormData((prev: any) => ({ ...prev, backgroundMusicEnabled: false }));
        } else {
            releaseLocalPreview((previews as any)[field]);
            setMediaFiles(prev => ({ ...prev, [field]: null }));
            setPreviews((prev: any) => ({ ...prev, [field]: '' }));
        }
    };

    const saveInvitation = async ({
        enforcePublishHealth = true,
        stayOnPage = false,
    }: {
        enforcePublishHealth?: boolean;
        stayOnPage?: boolean;
    } = {}) => {
        if (enforcePublishHealth) {
            if (publishHealth.criticalItems.length > 0) {
                const firstCriticalStep = Math.min(...publishHealth.criticalItems.map((item) => item.stepIndex));
                alert(`Please fix ${publishHealth.criticalItems.length} launch blocker${publishHealth.criticalItems.length === 1 ? '' : 's'} before publishing. Start with: ${publishHealth.criticalItems[0].title}`);
                if (Number.isFinite(firstCriticalStep)) {
                    setCurrentStep(firstCriticalStep);
                }
                return;
            }

            if (publishHealth.warningItems.length > 0) {
                const proceed = window.confirm(`Your invitation is ${publishHealth.score}% complete and has ${publishHealth.warningItems.length} important warning${publishHealth.warningItems.length === 1 ? '' : 's'}.\n\nYou can publish now, but guests may have a better experience if you fix them first. Publish anyway?`);
                if (!proceed) return;
            }
        }

        if (!user) {
            const wantToLogin = window.confirm("You need to be signed in to save and generate your wedding page. Would you like to log in now? Your progress will be saved.");
            if (wantToLogin) {
                // Save current form data to session storage so we can restore it after login
                if (typeof window !== 'undefined' && !templateUseIntent) {
                    window.sessionStorage.setItem('pending_wedding_data', JSON.stringify(formData));
                }
                router.push(`/login?next=${encodeURIComponent(templateUsePath)}`);
            }
            return;
        }

        if (!editId && !isAdmin) {
            try {
                const limitState = await loadAccountLimitState();
                if (!limitState.isPro && limitState.activeCount >= 3) {
                    openProUpgrade({
                        scope: 'account',
                        title: 'Unlock QuickWeds Account Pro',
                        description: 'Free accounts can create up to 3 active wedding websites. Unlock Account Pro to create unlimited wedding websites.',
                        featureHighlight: 'Create more than 3 active wedding websites with full Pro access for each',
                    });
                    return;
                }
            } catch (limitError) {
                const message = getErrorMessage(limitError);
                console.error('Website limit check failed:', limitError);
                alert('Unable to verify your website limit right now: ' + message);
                return;
            }
        }

        if (!isAdmin) {
            try {
                const { data: sessionData } = await getCachedSession();
                const token = sessionData.session?.access_token;
                if (!token) {
                    alert('Your session expired. Please sign in again to publish.');
                    return;
                }
                const publishCheckRes = await fetch('/api/builder/can-publish', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        template: formData.template,
                        templateStyle: formData.templateStyle,
                        editId: editId || undefined,
                    }),
                });
                const publishCheck = await publishCheckRes.json().catch(() => ({}));
                if (!publishCheckRes.ok) {
                    throw new Error(publishCheck?.error || 'Unable to verify Pro publishing eligibility.');
                }
                if (!publishCheck.allowed) {
                    if (typeof window !== 'undefined') {
                        try {
                            window.sessionStorage.setItem(
                                'quickweds_builder_return',
                                editId ? `/builder?edit=${encodeURIComponent(editId)}` : '/builder'
                            );
                        } catch {
                            // Ignore storage errors
                        }
                    }
                    const collectionName = publishCheck.collectionLabel || selectedProTemplateLabel;
                    openProUpgrade({
                        scope: publishCheck.scope === 'wedding' && editId ? 'wedding' : 'account',
                        title: `Upgrade to Pro to Publish`,
                        description: `You can build and preview ${collectionName} templates for free. Upgrade to Pro to publish your wedding website live — your draft is saved automatically.`,
                        featureHighlight: `Publish any ${collectionName} or Canva-style wedding website + unlock full Planner Pro`,
                        secondaryAction: {
                            label: 'Switch to a Free Template (Keep My Details)',
                            onClick: switchToFreeTemplate,
                        },
                    });
                    return;
                }
            } catch (publishCheckError) {
                const message = getErrorMessage(publishCheckError);
                console.error('Pro template publish check failed:', publishCheckError);
                alert('Unable to verify Pro publishing eligibility right now: ' + message);
                return;
            }
        }

        setIsSubmitting(true);
        setIsGenerating(!stayOnPage);

        try {
            const weddingId = editId || uuidv4().slice(0, 8);
            let activeUploads = 0;
            const uploadWaiters: Array<() => void> = [];
            const acquireUploadSlot = async () => {
                if (activeUploads < MAX_CONCURRENT_UPLOADS) {
                    activeUploads += 1;
                    return;
                }
                await new Promise<void>((resolve) => uploadWaiters.push(resolve));
                activeUploads += 1;
            };
            const releaseUploadSlot = () => {
                activeUploads -= 1;
                uploadWaiters.shift()?.();
            };
            const uploadToSupabase = async (file: File, folder: string) => {
                const filename = `${folder}-${crypto.randomUUID()}.${file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'bin'}`;
                const filePath = `${user.id}/${weddingId}/${filename}`;

                await acquireUploadSlot();
                try {
                    const { error: uploadError } = await supabase.storage
                        .from('quickweds')
                        .upload(filePath, file, { upsert: false, contentType: file.type });

                    if (uploadError) throw uploadError;

                    const { data: { publicUrl } } = supabase.storage
                        .from('quickweds')
                        .getPublicUrl(filePath);

                    return publicUrl;
                } finally {
                    releaseUploadSlot();
                }
            };

            // Upload ALL media in parallel including video
            const heroPromise = mediaFiles.heroImage ? uploadToSupabase(mediaFiles.heroImage, 'hero') : Promise.resolve(null);
            const couplePromise = mediaFiles.couplePhoto ? uploadToSupabase(mediaFiles.couplePhoto, 'couple') : Promise.resolve(null);
            const giftQrPromise = mediaFiles.giftQr ? uploadToSupabase(mediaFiles.giftQr, 'gift-qr') : Promise.resolve(null);
            const invitationPromises = mediaFiles.invitationImages.map((file, i) => uploadToSupabase(file, `invitation-${i}`));
            const videoPromise = mediaFiles.teaserVideo ? uploadToSupabase(mediaFiles.teaserVideo, 'teaser') : Promise.resolve(null);
            const musicPromise = mediaFiles.backgroundMusic ? uploadToSupabase(mediaFiles.backgroundMusic, 'music') : Promise.resolve(null);
            const galleryPromises = mediaFiles.galleryImages.map((file, i) => uploadToSupabase(file, `gallery-${i}`));
            const receptionVenuePromises = mediaFiles.receptionVenuePhotos.map((file, i) => uploadToSupabase(file, `reception-venue-${i}`));
            const ceremonyVenuePromises = mediaFiles.ceremonyVenuePhotos.map((file, i) => uploadToSupabase(file, `ceremony-venue-${i}`));

            const referenceKeys = ['sponsors', 'guests', 'bridesmaids', 'groomsmen'] as const;
            const referencesPromise = Promise.all(referenceKeys.map(async group => {
                if ((group === 'bridesmaids' && !formData.includeBridesmaidAttire) || (group === 'groomsmen' && !formData.includeGroomsmenAttire)) return [group, undefined] as const;
                const key = `${group}AttireReference` as const;
                const file = mediaFiles[key];
                return [group, file ? await uploadToSupabase(file, `attire-${group}`) : (isPersistedMediaUrl(previews[key]) ? previews[key] : undefined)] as const;
            }));

            const [heroUrl, coupleUrl, giftQrUrl, invitationUrls, videoUrl, musicUrl, galleryUrls, receptionVenueUrls, ceremonyVenueUrls, referenceUploads] = await Promise.all([
                heroPromise,
                couplePromise,
                giftQrPromise,
                Promise.all(invitationPromises),
                videoPromise,
                musicPromise,
                Promise.all(galleryPromises),
                Promise.all(receptionVenuePromises),
                Promise.all(ceremonyVenuePromises),
                referencesPromise,
            ]);

            const attireReferenceUrls = Object.fromEntries(referenceUploads);

            const normalizedWeddingParty = (formData.weddingParty || []).map(normalizeWeddingPartyMember);

            const payload: any = {
                ...(enforcePublishHealth ? { planner_only: false } : {}),
                bride_name: formData.brideName,
                groom_name: formData.groomName,
                wedding_date: formData.weddingDate,
                wedding_time: formData.weddingTime,
                venue_name: formData.venueName,
                venue_address: formData.venueAddress,
                maps_link: formData.mapsLink,
                reception_venue_name: formData.receptionVenueName,
                reception_venue_address: formData.receptionVenueAddress,
                reception_maps_link: formData.receptionMapsLink,
                motif_color: formData.motifColor,
                font_style: formData.fontStyle,
                section_title_font_style: formData.sectionTitleFontStyle,
                section_title_color_style: formData.sectionTitleColorStyle,
                card_style: formData.cardStyle || 'default',
                background_style: formData.backgroundStyle,
                template: formData.template,
                template_style: formData.templateStyle || DEFAULT_TEMPLATE_STYLE,
                ...(convertLegacy && legacy?.id === weddingId ? { is_save_the_date: false } : {}),
                gallery_layout: formData.galleryLayout || 'auto',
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
                }),
                rsvp_allow_plus_ones: formData.rsvpAllowPlusOnes !== false,
                rsvp_allow_children: formData.rsvpAllowChildren !== false,
                rsvp_search_guest_list: formData.rsvpSearchGuestList !== false,
                program_timeline: formData.programTimeline,
                faq_items: setVenueNote(formData.faqItems, CEREMONY_PHOTOS_NOTE, JSON.stringify([...persistedMediaUrls(previews.ceremonyVenuePhotos), ...ceremonyVenueUrls])),
                story: formData.story,
                quote: formData.quote,
                hashtag: formData.hashtag,
                contact_person: formData.contactPerson,
                rsvp_deadline: formData.rsvpDeadline,
                gift_bank: formData.giftBank,
                gift_account_name: formData.giftAccountName,
                gift_account_number: formData.giftAccountNumber,
                logo_initials: formData.logoInitials,
                logo_font: formData.logoFont,
                logo_shape: getSafeMonogramConfig({ shape: formData.logoShape, animation: formData.logoAnimation }, hasMonogramPro).shape,
                logo_color: formData.logoColor || formData.motifColor,
                logo_animation: getSafeMonogramConfig({ shape: formData.logoShape, animation: formData.logoAnimation }, hasMonogramPro).animation,
                spotify_playlist_url: formData.spotifyUrl,
                background_music_title: formData.backgroundMusicTitle,
                background_music_enabled: Boolean(formData.backgroundMusicEnabled && (musicUrl || previews.backgroundMusic)),
                wedding_party: normalizedWeddingParty,
                include_entourage_section: formData.includeEntourageSection !== false,
                gift_registry_links: formData.registryLinks,
                cash_funds: formData.cashFunds,
                payment_links: formData.paymentLinks,
                is_thank_you_mode: formData.isThankYouMode,
                thank_you_message: formData.thankYouMessage,
                photo_album_link: formData.photoAlbumLink,
                ...getBuilderRecapSettings(formData),
                accent_style: serializeDecorationSettings({ ...formData.decorationSettings, accent: formData.accentStyle }),
            };

            if (mediaFiles.heroImage || editId) payload.hero_image = heroUrl || (isPersistedMediaUrl(previews.heroImage) ? previews.heroImage : '');
            if (mediaFiles.couplePhoto || editId) payload.couple_photo = coupleUrl || (isPersistedMediaUrl(previews.couplePhoto) ? previews.couplePhoto : '');
            if (mediaFiles.teaserVideo || editId) payload.teaser_video = videoUrl || (isPersistedMediaUrl(previews.teaserVideo) ? previews.teaserVideo : '');
            if (mediaFiles.backgroundMusic || editId || previews.backgroundMusic) payload.background_music_url = musicUrl || (isPersistedMediaUrl(previews.backgroundMusic) ? previews.backgroundMusic : '');
            if (mediaFiles.giftQr || editId) payload.gift_qr_image = giftQrUrl || (isPersistedMediaUrl(previews.giftQr) ? previews.giftQr : '');
            
            const existingInvitationImages = persistedMediaUrls(previews.invitationImages);
            const finalInvitationImages = invitationUrls.length > 0
                ? [...existingInvitationImages, ...invitationUrls]
                : existingInvitationImages;
            payload.invitation_image = JSON.stringify(finalInvitationImages);

            const existingGalleryImages = persistedMediaUrls(previews.galleryImages);
            if (mediaFiles.galleryImages.length > 0 || editId) {
                payload.gallery_images = galleryUrls.length > 0
                    ? [...existingGalleryImages, ...galleryUrls]
                    : existingGalleryImages;
            }

            const existingReceptionVenuePhotos = persistedMediaUrls(previews.receptionVenuePhotos);
            if (mediaFiles.receptionVenuePhotos.length > 0 || editId) {
                payload.reception_venue_photos = receptionVenueUrls.length > 0
                    ? [...existingReceptionVenuePhotos, ...receptionVenueUrls]
                    : existingReceptionVenuePhotos;
            }

            const publicSlug = await resolvePublicSlug(weddingId);
            const baseSubmitPayload: any = {
                ...payload,
                ...(publicSlug ? { public_slug: publicSlug } : {}),
                id: weddingId,
                user_id: editId && weddingOwnerId ? weddingOwnerId : user.id,
            };

            let submitPayload = { ...baseSubmitPayload };
            let submitError: unknown = null;
            let slugConflictRetries = 0;
            for (let attempt = 0; attempt < 10; attempt += 1) {
                let error: unknown = null;
                if (editId) {
                    const { id: _omitId, user_id: _omitUserId, ...updatePayload } = submitPayload;
                    const res = await supabase
                        .from('weddings')
                        .update(updatePayload)
                        .eq('id', weddingId);
                    error = res.error;
                } else {
                    const res = await supabase
                        .from('weddings')
                        .upsert(submitPayload, { onConflict: 'id' });
                    error = res.error;
                }

                if (!error) {
                    submitError = null;
                    break;
                }

                submitError = error;
                const fallbackPayload = { ...submitPayload };
                let canRetry = false;

                // Another wedding claimed this slug (e.g. same couple names, or a race
                // between the availability check and the write). Pick a collision-safe
                // slug and retry instead of failing the whole save.
                if (isPublicSlugConflictError(error) && fallbackPayload.public_slug && slugConflictRetries < 3) {
                    slugConflictRetries += 1;
                    fallbackPayload.public_slug = createCollisionSafeWeddingSlug(
                        createWeddingSlugBase(formData.brideName, formData.groomName),
                        weddingId,
                        slugConflictRetries,
                    );
                    canRetry = true;
                }

                if (isMissingFaqColumnError(error) || isMissingOptionalWeddingColumnError(error, 'faq_items')) {
                    delete fallbackPayload.faq_items;
                    canRetry = true;
                }

                if (isMissingPublicSlugColumnError(error) || isMissingOptionalWeddingColumnError(error, 'public_slug')) {
                    delete fallbackPayload.public_slug;
                    canRetry = true;
                }

                if (isMissingOptionalWeddingColumnError(error, 'template_style')) {
                    delete fallbackPayload.template_style;
                    canRetry = true;
                }

                if (isMissingOptionalWeddingColumnError(error, 'gallery_layout')) {
                    delete fallbackPayload.gallery_layout;
                    canRetry = true;
                }

                [
                    'planner_only',
                    'reception_venue_name',
                    'reception_venue_address',
                    'reception_maps_link',
                    'reception_venue_photos',
                    'section_title_font_style',
                    'section_title_color_style',
                    'card_style',
                    'include_entourage_section',
                    'background_music_url',
                    'background_music_title',
                    'background_music_enabled',
                    'rsvp_allow_plus_ones',
                    'rsvp_allow_children',
                    'rsvp_search_guest_list',
                    'show_photos_in_thank_you_mode',
                    'show_guestbook_in_thank_you_mode',
                    'photo_recap_style',
                ].forEach((column) => {
                    if (isMissingOptionalWeddingColumnError(error, column)) {
                        delete fallbackPayload[column];
                        canRetry = true;
                    }
                });

                const dynamicMissingColumn = getMissingWeddingColumnName(error);
                if (
                    dynamicMissingColumn &&
                    dynamicMissingColumn !== 'id' &&
                    dynamicMissingColumn !== 'user_id' &&
                    dynamicMissingColumn in fallbackPayload
                ) {
                    delete fallbackPayload[dynamicMissingColumn];
                    canRetry = true;
                }

                if (!canRetry || JSON.stringify(fallbackPayload) === JSON.stringify(submitPayload)) {
                    break;
                }

                submitPayload = fallbackPayload;
            }

            if (submitError) throw submitError;
            if (submitPayload.is_save_the_date === false && legacy) {
                setLegacyAnnouncement(current => current?.id === legacy.id && current.key === legacy.key ? null : current);
            }
            if (submitPayload.public_slug) setExistingPublicSlug(submitPayload.public_slug);

            try {
                const { data: sessionData } = await supabase.auth.getSession();
                const token = sessionData.session?.access_token;
                if (token) {
                    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
                    const timeoutId = controller ? setTimeout(() => controller.abort(), 2500) : null;
                    try {
                        await fetch('/api/public/weddings/invalidate-cache', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${token}`,
                            },
                            body: JSON.stringify({
                                weddingId,
                                publicSlug: submitPayload.public_slug || publicSlug || existingPublicSlug,
                            }),
                            signal: controller?.signal,
                        });
                    } catch (error) {
                        console.warn('Wedding cache invalidation request failed:', error);
                    } finally {
                        if (timeoutId) clearTimeout(timeoutId);
                    }
                }
            } catch (cacheError) {
                console.warn('Wedding cache invalidation skipped:', cacheError);
            }

            // Success
            dirtyRef.current = false;
            if (scopeKey) await deleteBuilderDraft(scopeKey).catch(() => undefined);
            setDraftStatus('Invitation saved.');
            if (typeof window !== 'undefined') {
                if (importedLegacyRef.current) window.localStorage.removeItem(BUILDER_DRAFT_STORAGE_KEY);
            }

            // Sync saved media URLs into previews state, clear local pending mediaFiles, and clean up blob URLs
            const updatedPreviews = {
                heroImage: payload.hero_image || (isPersistedMediaUrl(previews.heroImage) ? previews.heroImage : ''),
                couplePhoto: payload.couple_photo || (isPersistedMediaUrl(previews.couplePhoto) ? previews.couplePhoto : ''),
                teaserVideo: payload.teaser_video || (isPersistedMediaUrl(previews.teaserVideo) ? previews.teaserVideo : ''),
                backgroundMusic: payload.background_music_url || (isPersistedMediaUrl(previews.backgroundMusic) ? previews.backgroundMusic : ''),
                giftQr: payload.gift_qr_image || (isPersistedMediaUrl(previews.giftQr) ? previews.giftQr : ''),
                invitationImages: finalInvitationImages,
                galleryImages: payload.gallery_images ?? existingGalleryImages,
                receptionVenuePhotos: payload.reception_venue_photos ?? existingReceptionVenuePhotos,
                ceremonyVenuePhotos: parseVenuePhotos(venueNote(payload.faq_items, CEREMONY_PHOTOS_NOTE)),
                sponsorsAttireReference: attireReferenceUrls.sponsors || '',
                guestsAttireReference: attireReferenceUrls.guests || '',
                bridesmaidsAttireReference: attireReferenceUrls.bridesmaids || '',
                groomsmenAttireReference: attireReferenceUrls.groomsmen || '',
            };
            baselineRef.current = JSON.stringify({ formData, previews: updatedPreviews, files: Object.keys(mediaFiles).sort().map(key => [key, []]) });
            setPreviews(updatedPreviews);
            setMediaFiles({
                heroImage: null,
                couplePhoto: null,
                giftQr: null,
                invitationImages: [],
                teaserVideo: null,
                backgroundMusic: null,
                galleryImages: [],
                receptionVenuePhotos: [],
                ceremonyVenuePhotos: [],
                sponsorsAttireReference: null,
                guestsAttireReference: null,
                bridesmaidsAttireReference: null,
                groomsmenAttireReference: null,
            });
            previewObjectUrlsRef.current.forEach((url) => {
                try {
                    URL.revokeObjectURL(url);
                } catch {}
            });
            previewObjectUrlsRef.current.clear();

            if (stayOnPage && editId) {
                setWeddingOwnerId(baseSubmitPayload.user_id);
                setLoadedEditId(weddingId);
                setIsGenerating(false);
                alert('Changes saved. Your public invitation has been updated.');
                return;
            }
            router.push(`/dashboard/${weddingId}?created=true`);

        } catch (err: any) {
            const errorMessage = getErrorMessage(err);
            console.error('Submission error:', err, errorMessage);
            setIsGenerating(false);
            if (errorMessage.includes('exceeded the maximum allowed size')) {
                alert('Storage Limit Error: Your Supabase bucket has a 50MB default limit. Please compress your files or go to your Supabase Dashboard to check your storage settings.');
            } else if (isPublicSlugConflictError(err)) {
                alert('We could not reserve a unique link for your invitation. Your changes are kept — please try saving again.');
            } else {
                alert('Error saving invitation: ' + errorMessage);
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleSaveChanges = async () => {
        if (isSubmitting) return;
        await saveInvitation({ enforcePublishHealth: false, stayOnPage: true });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (currentStep < STEPS.length - 1) {
            nextStep();
            return;
        }

        await saveInvitation({ enforcePublishHealth: true, stayOnPage: false });
    };

    const renderStep = () => {
        switch (currentStep) {
            case 0:
                return (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                            <div className="space-y-2">
                                <label htmlFor="brideName" className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Bride&apos;s Name</label>
                                <input id="brideName" name="brideName" value={formData.brideName} onChange={handleChange} placeholder="Sarah" className="w-full px-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none transition-all text-base min-h-[44px]" />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Groom&apos;s Name</label>
                                <input name="groomName" value={formData.groomName} onChange={handleChange} placeholder="John" className="w-full px-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none transition-all text-base min-h-[44px]" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Wedding Hashtag (Optional)</label>
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-primary font-bold pointer-events-none">#</span>
                                <input name="hashtag" value={formData.hashtag} onChange={handleChange} placeholder="SarahAndJohn2024" className="icon-field-left w-full pl-14 pr-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none transition-all text-base min-h-[44px]" />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                            <div className="space-y-2">
                                <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Wedding Date</label>
                                <input type="date" name="weddingDate" value={formData.weddingDate} onChange={handleChange} className="icon-field-right w-full pl-4 pr-12 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none text-base min-h-[44px]" />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Wedding Time</label>
                                <input type="time" name="weddingTime" value={formData.weddingTime} onChange={handleChange} className="icon-field-right w-full pl-4 pr-12 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none text-base min-h-[44px]" />
                            </div>
                        </div>
                        <p className="text-sm text-text-secondary">Ceremony and reception details are optional. Leave a venue blank to hide it on your wedding page.</p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                            <div className="space-y-2">
                                <label htmlFor="venueName" className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Ceremony Location Name</label>
                                <input id="venueName" name="venueName" value={formData.venueName} onChange={handleChange} placeholder="The Grand Plaza Chapel" className="w-full px-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none text-base min-h-[44px]" />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Ceremony Google Maps Link (Optional)</label>
                                <div className="relative">
                                    <MapPin className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-primary pointer-events-none" />
                                    <input name="mapsLink" value={formData.mapsLink} onChange={handleChange} placeholder="https://maps.app.goo.gl/..." className="icon-field-left w-full pl-14 pr-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none text-base min-h-[44px]" />
                                </div>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Ceremony Location Address</label>
                            <AutoResizeTextarea name="venueAddress" value={formData.venueAddress} onChange={handleChange} placeholder="123 Wedding Lane..." className="w-full min-h-[96px] resize-none rounded-lg border border-border bg-neutral px-4 py-3 text-base outline-none transition-all focus:border-primary focus:bg-white sm:rounded-xl sm:py-4" />
                        </div>

                        <VenuePhotoUpload label="Ceremony" photos={previews.ceremonyVenuePhotos} onChange={event => handleFileChange(event, 'ceremonyVenuePhotos')} onRemove={index => removeFile('ceremonyVenuePhotos', index)} />

                        <Collapsible title="Reception / Venue Details" isOpen={expandedSection === 'receptionVenue'} onToggle={() => toggleSection('receptionVenue')} icon={MapPin}>
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                                    <div className="space-y-2">
                                        <label htmlFor="receptionVenueName" className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Reception Venue Name</label>
                                        <input id="receptionVenueName" name="receptionVenueName" value={formData.receptionVenueName} onChange={handleChange} placeholder="The Grand Plaza Ballroom" className="w-full px-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none text-base min-h-[44px]" />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Reception Google Maps Link</label>
                                        <div className="relative">
                                            <MapPin className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-primary pointer-events-none" />
                                            <input name="receptionMapsLink" value={formData.receptionMapsLink} onChange={handleChange} placeholder="https://maps.app.goo.gl/..." className="icon-field-left w-full pl-14 pr-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none text-base min-h-[44px]" />
                                        </div>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="receptionTime" className="text-xs uppercase tracking-widest font-bold text-text-secondary">Reception time (Optional)</label>
                                    <input id="receptionTime" value={venueNoteRaw(formData.faqItems, 'Reception time')} onChange={event => setFormData((previous: typeof formData) => ({ ...previous, faqItems: setVenueNote(previous.faqItems, 'Reception time', event.target.value) }))} onBlur={event => setFormData((previous: typeof formData) => ({ ...previous, faqItems: setVenueNote(previous.faqItems, 'Reception time', event.target.value.trim()) }))} placeholder="6:00 PM" className="min-h-11 w-full rounded-xl border border-border bg-neutral px-4 py-3 text-base" />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Reception Venue Address</label>
                                    <AutoResizeTextarea name="receptionVenueAddress" value={formData.receptionVenueAddress} onChange={handleChange} placeholder="Reception venue address..." className="w-full min-h-[96px] resize-none rounded-lg border border-border bg-neutral px-4 py-3 text-base outline-none transition-all focus:border-primary focus:bg-white sm:rounded-xl sm:py-4" />
                                </div>
                                <VenuePhotoUpload label="Reception" photos={previews.receptionVenuePhotos} onChange={event => handleFileChange(event, 'receptionVenuePhotos')} onRemove={index => removeFile('receptionVenuePhotos', index)} />
                            </div>
                        </Collapsible>

                        <div className="space-y-4 pt-4 border-t border-border">
                            <div className="flex flex-col gap-4 rounded-2xl border border-primary/10 bg-white/70 p-4 sm:p-5">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div>
                                        <label className="text-xs uppercase tracking-widest font-bold text-text-secondary">Our Entourage</label>
                                        <p className="mt-1 text-sm text-text-secondary">Add your maid of honor, best man, sponsors, bridesmaids, groomsmen, and other special people.</p>
                                    </div>
                                    <div className="flex flex-col gap-2 sm:items-end">
                                        <div className="flex flex-wrap gap-2">
                                            <label className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-primary transition-all hover:bg-primary hover:text-white">
                                                <Upload className="h-3.5 w-3.5" />
                                                Import CSV
                                                <input type="file" accept=".csv,text/csv" onChange={handleEntourageCsvImport} className="hidden" />
                                            </label>
                                            <button type="button" onClick={() => handleArrayAdd('weddingParty', { name: '', role: '', bio: '', email: '', proposalTemplateKey: DEFAULT_ENTOURAGE_PROPOSAL_TEMPLATE_KEY })} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-white shadow-lg shadow-primary/20 transition-all hover:-translate-y-0.5 hover:shadow-xl">
                                                <Plus className="w-3.5 h-3.5" /> Add Member
                                            </button>
                                        </div>
                                        <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-text-secondary/70">
                                            <FileSpreadsheet className="h-3 w-3" /> CSV: name, role, bio, email
                                        </p>
                                    </div>
                                </div>

                                <label className="flex items-center justify-between gap-4 rounded-xl border border-border bg-neutral px-4 py-3">
                                    <span>
                                        <span className="block text-xs font-bold uppercase tracking-widest text-foreground">Show on wedding page</span>
                                        <span className="mt-1 block text-xs text-text-secondary">Guests will see the section as &quot;Our Entourage&quot;.</span>
                                    </span>
                                    <input type="checkbox" checked={formData.includeEntourageSection !== false} onChange={(e) => setFormData((prev: any) => ({ ...prev, includeEntourageSection: e.target.checked }))} className="h-5 w-5 accent-primary" />
                                </label>

                                {entourageImportStatus && (
                                    <p className={`rounded-xl px-4 py-3 text-sm ${entourageImportStatus.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                                        {entourageImportStatus.message}
                                    </p>
                                )}
                            </div>

                            {formData.weddingParty?.length === 0 && <p className="text-sm text-text-secondary italic">No entourage members added yet.</p>}
                            {formData.weddingParty?.map((member: any, i: number) => (
                                <div key={i} className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-start p-3 sm:p-4 rounded-lg sm:rounded-xl border border-border bg-neutral/50">
                                    <div className="flex-1 space-y-2 sm:space-y-3 w-full">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                                            <input placeholder="Name" value={member.name || ''} onChange={(e) => handleArrayChange('weddingParty', i, 'name', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:border-primary outline-none min-h-[44px]" />
                                            <input placeholder="Role (e.g. Maid of Honor)" value={member.role || ''} onChange={(e) => handleArrayChange('weddingParty', i, 'role', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:border-primary outline-none min-h-[44px]" />
                                        </div>
                                        <input placeholder="Short Bio (Optional)" value={member.bio || ''} onChange={(e) => handleArrayChange('weddingParty', i, 'bio', e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-border focus:border-primary outline-none" />
                                        <div className="grid grid-cols-1 gap-2 rounded-xl border border-primary/10 bg-white p-3 sm:grid-cols-2 sm:gap-3">
                                            <div className="space-y-1">
                                                <label className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Proposal Email</label>
                                                <input type="email" placeholder="name@email.com" value={member.email || ''} onChange={(e) => handleArrayChange('weddingParty', i, 'email', e.target.value)} className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none transition-colors focus:border-primary min-h-[44px]" />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Proposal Tone & Theme</label>
                                                <div className="flex items-center justify-between gap-2 pt-1">
                                                    <span className="truncate text-xs font-bold text-foreground">
                                                        {getEntourageProposalTemplate(member.proposalTemplateKey).label} &bull; {getEntourageCardTheme(member.proposalCardTheme).label}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setCustomizingMemberIndex(i)}
                                                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-bold text-primary hover:bg-primary hover:text-white transition-all flex-shrink-0"
                                                    >
                                                        <Sparkles className="h-3.5 w-3.5" /> Customize & Preview
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="space-y-1 sm:col-span-2">
                                                <label className="text-[10px] font-bold uppercase tracking-widest text-text-secondary">Personal Proposal Message</label>
                                                <AutoResizeTextarea value={member.proposalMessage || getEntourageProposalTemplate(member.proposalTemplateKey).defaultMessage} onChange={(e) => handleArrayChange('weddingParty', i, 'proposalMessage', e.target.value)} placeholder="Write a message they will see in the proposal email." className="w-full min-h-[84px] resize-none rounded-lg border border-border px-3 py-2 text-sm outline-none transition-colors focus:border-primary" />
                                                <div className="flex items-center justify-between text-[10px] leading-5 text-text-secondary pt-0.5">
                                                    <span>Send and track this proposal from Planner after saving.</span>
                                                    <button type="button" onClick={() => setCustomizingMemberIndex(i)} className="text-primary font-bold hover:underline">
                                                        Customize Card Theme &rarr;
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                    <button type="button" onClick={() => handleArrayRemove('weddingParty', i)} className="p-2 sm:p-3 text-red-500 hover:bg-red-50 rounded-lg transition-colors flex-shrink-0 min-h-[44px] min-w-[44px] flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                                </div>
                            ))}

                            {customizingMemberIndex !== null && formData.weddingParty?.[customizingMemberIndex] && (
                                <EntourageProposalCustomizerSection
                                    member={formData.weddingParty[customizingMemberIndex]}
                                    coupleNames={[formData.brideName || 'Bride', formData.groomName || 'Groom'].join(' & ')}
                                    weddingDate={formData.weddingDate || 'To be announced'}
                                    venueName={formData.venueName || 'To be announced'}
                                    couplePhotoUrl={previews.couplePhoto}
                                    weddingHeroImageUrl={previews.heroImage}
                                    onClose={() => setCustomizingMemberIndex(null)}
                                    onSave={(updatedMember) => {
                                        setFormData((prev: any) => {
                                            const nextParty = [...(prev.weddingParty || [])];
                                            nextParty[customizingMemberIndex] = updatedMember;
                                            return { ...prev, weddingParty: nextParty };
                                        });
                                    }}
                                />
                            )}
                        </div>
                    </div>
                );
            case 1: {
                const selectedCanvaDesign = getCanvaWeddingDesign({ template: formData.template, template_style: formData.templateStyle });
                const selectedCinematicDesign = getCinematicInvitation({ template: formData.template, template_style: formData.templateStyle });
                const styleVariants = getTemplateStyleVariants(formData.template);
                const selectedStyleAvailable = isTemplateStyleAvailable(formData.template, formData.templateStyle);
                const activeTemplateMeta = TEMPLATES.find((tmpl) => tmpl.id === formData.template);

                return (
                    <div className="space-y-6">
                        <div className="flex items-center justify-between">
                            <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Select Wireframe Style</label>
                            {!isPremium && (
                                <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-bold">
                                    {FREE_TEMPLATE_IDS.length} Free / {TEMPLATES.length - FREE_TEMPLATE_IDS.length} Premium
                                </span>
                            )}
                        </div>
                        <div className="rounded-2xl border border-border bg-white p-4">
                            <label htmlFor="reference-invitation" className="block text-sm font-bold text-foreground">Wedding invitation collection</label>
                            <p className="mt-1 text-xs leading-5 text-text-secondary">Choose a numbered design, then personalise it with your names, photos and wedding details.</p>
                            <select id="reference-invitation" value={formData.templateStyle?.startsWith('reference-') ? formData.templateStyle : ''}
                                onChange={(event) => {
                                    const reference = REFERENCE_INVITATIONS.find(item => item.id === event.target.value);
                                    if (!reference) return;
                                    setFormData((previous: typeof formData) => selectBuilderReference(previous, reference));
                                }}
                                className="mt-3 min-h-[48px] w-full rounded-xl border border-border bg-neutral px-3 text-sm">
                                <option value="">Browse {REFERENCE_INVITATIONS.length} invitation designs</option>
                                {REFERENCE_INVITATIONS.map(reference => {
                                    const locked = !(accountIsPro || weddingIsPro || isAdmin) && !FREE_TEMPLATE_IDS.includes(reference.templateId as typeof FREE_TEMPLATE_IDS[number]);
                                    return <option key={reference.id} value={reference.id} >{String(reference.reference).padStart(2, '0')} · {reference.name}{locked ? ' · Premium' : ''}</option>;
                                })}
                            </select>
                        </div>
                        <div className="rounded-2xl border border-border bg-white p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <label htmlFor="canva-wedding-design" className="block text-sm font-bold text-foreground">Canva-style Wedding Pages</label>
                                {!hasMonogramPro && !isGrandfatheredProTemplate && (
                                    <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                                        Pro to publish · Free preview
                                    </span>
                                )}
                            </div>
                            <p className="mt-1 text-xs leading-5 text-text-secondary">Artwork-led envelopes, invitations and wedding pages. Your saved content and custom design settings are preserved.</p>
                            <select id="canva-wedding-design" value={selectedCanvaDesign?.id || ''} onChange={event => {
                                const design = CANVA_WEDDING_DESIGNS.find(item => item.id === event.target.value);
                                if (!design) return;
                                setFormData((previous: typeof formData) => selectBuilderReference(previous, design));
                            }} className="mt-3 min-h-12 w-full rounded-xl border border-border bg-neutral px-3 text-sm">
                                <option value="">Browse {CANVA_WEDDING_DESIGNS.length} wedding page designs</option>
                                {CANVA_WEDDING_DESIGNS.map(design => { const locked = !(accountIsPro || weddingIsPro || isAdmin) && !FREE_TEMPLATE_IDS.includes(design.templateId as typeof FREE_TEMPLATE_IDS[number]); return <option key={design.id} value={design.id} >{design.name}{locked ? ' · Premium' : ''}</option>; })}
                            </select>
                            <a href="/templates/canva-style" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Browse sample wedding pages</a>
                            <button type="button" onClick={() => setIsPreviewModalOpen(true)} className="mt-2 min-h-11 rounded-xl border border-primary/25 px-4 text-sm font-bold text-primary lg:hidden">Preview selected design with my details</button>
                            <p className="hidden text-xs leading-5 text-text-secondary lg:block">Select a design to see your names, photos and wedding details in the live preview.</p>
                        </div>
                        <div className="rounded-2xl border border-border bg-white p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <label htmlFor="cinematic-invitation" className="block text-sm font-bold text-foreground">Cinematic Invitations</label>
                                {!hasMonogramPro && !isGrandfatheredProTemplate && (
                                    <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                                        Pro to publish · Free preview
                                    </span>
                                )}
                            </div>
                            <p className="mt-1 text-xs leading-5 text-text-secondary">Illustrated stationery with opening doors, a coastal bow reveal or a chandelier you can light.</p>
                            <select id="cinematic-invitation" value={selectedCinematicDesign?.id || ''} onChange={event => {
                                const design = CINEMATIC_INVITATIONS.find(item => item.id === event.target.value);
                                if (!design) return;
                                setSignatureAction(null);
                                setFormData((previous: typeof formData) => selectBuilderReference(previous, design));
                            }} className="mt-3 min-h-12 w-full rounded-xl border border-border bg-neutral px-3 text-sm">
                                <option value="">Browse cinematic invitations</option>
                                {[
                                    { label: 'Wedding invitations', designs: CINEMATIC_INVITATIONS.filter(design => design.renderer !== 'world' && design.renderer !== 'editorial' && (!design.format || design.format === 'invitation')) },
                                    { label: 'Editorial cinema', designs: CINEMATIC_INVITATIONS.filter(design => design.renderer === 'editorial') },
                                    { label: 'Cinematic save the dates', designs: CINEMATIC_INVITATIONS.filter(design => design.renderer !== 'world' && design.renderer !== 'canva' && design.format === 'save-the-date') },
                                    { label: 'Stationery save the dates', designs: CINEMATIC_INVITATIONS.filter(design => design.renderer === 'canva') },
                                    { label: 'Illustrated & seasonal invitations', designs: CINEMATIC_INVITATIONS.filter(design => design.renderer === 'world') },
                                ].map(group => <optgroup key={group.label} label={group.label}>{group.designs.map(design => { const locked = !(accountIsPro || weddingIsPro || isAdmin) && !FREE_TEMPLATE_IDS.includes(design.templateId as typeof FREE_TEMPLATE_IDS[number]); return <option key={design.id} value={design.id} >{signatureName && design.id === signatureDesign?.id ? signatureName : design.name}{locked ? ' · Premium' : ''}</option>; })}</optgroup>)}
                            </select>
                            {signatureControls(false)}
                            <a href="/templates/cinematic" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4">Browse sample cinematic invitations</a>
                            <button type="button" onClick={() => setIsPreviewModalOpen(true)} className="mt-2 min-h-11 rounded-xl border border-primary/25 px-4 text-sm font-bold text-primary lg:hidden">Preview selected design with my details</button>
                            <p className="hidden text-xs leading-5 text-text-secondary lg:block">Select a design to see your names, photos and wedding details in the live preview.</p>
                            {(selectedCinematicDesign || selectedCanvaDesign) && <CinematicInvitationFields announcementOnly={announcementOnly} slug={selectedCinematicDesign?.slug || selectedCanvaDesign!.id} notes={formData.faqItems || []} onChange={(question, answer) => setFormData((previous: typeof formData) => {
                                const found = previous.faqItems.some((item: { question: string }) => item.question.trim().toLowerCase() === question.toLowerCase());
                                return { ...previous, faqItems: found ? previous.faqItems.map((item: { question: string; answer: string }) => item.question.trim().toLowerCase() === question.toLowerCase() ? { ...item, answer } : item) : [...previous.faqItems, { question, answer }] };
                            })} />}
                        </div>
                        {/* ── Mobile: Collapsible Template List ── */}
                        <div className="sm:hidden space-y-1">
                            {TEMPLATES.map((tmpl) => {
                                const isLocked = !(accountIsPro || weddingIsPro || isAdmin) && !FREE_TEMPLATE_IDS.includes(tmpl.id as typeof FREE_TEMPLATE_IDS[number]);
                                const isSelected = formData.template === tmpl.id;
                                const isExpanded = expandedTemplateId === tmpl.id;
                                return (
                                    <div key={tmpl.id} className={`rounded-xl border transition-all duration-200 overflow-hidden ${
                                        isSelected
                                            ? 'border-primary/40 bg-primary/5 shadow-sm'
                                            : 'border-border/60 bg-white/80'
                                    }`}>
                                        {/* Collapsed row */}
                                        <button
                                            type="button"
                                            onClick={() => setExpandedTemplateId(isExpanded ? null : tmpl.id)}
                                            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left"
                                        >
                                            <div
                                                className="h-3 w-3 shrink-0 rounded-full shadow-[0_0_0_3px_rgba(255,255,255,0.6)]"
                                                style={{ backgroundColor: tmpl.accent }}
                                            />
                                            <span className={`flex-1 text-sm font-semibold truncate ${isSelected ? 'text-primary' : 'text-foreground'}`}>
                                                {tmpl.name}
                                            </span>
                                            <span className="text-[8px] font-bold uppercase tracking-[0.16em] text-foreground/40 shrink-0">
                                                {tmpl.eyebrow}
                                            </span>
                                            {isLocked && <Sparkles className="h-3 w-3 text-primary/50 shrink-0" />}
                                            {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />}
                                            <ChevronDown className={`h-3.5 w-3.5 text-text-secondary/60 shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                                        </button>
                                        {/* Expanded details — rendered in original rich card style */}
                                        <AnimatePresence initial={false}>
                                            {isExpanded && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    transition={{ duration: 0.25, ease: 'easeInOut' }}
                                                >
                                                    <div className="p-2 pt-0">
                                                        <div
                                                            className={`qw-template-card group relative overflow-hidden rounded-2xl border text-left transition-all duration-300 ${
                                                                isLocked
                                                                    ? 'border-border/70 bg-neutral/60 opacity-70 cursor-not-allowed'
                                                                    : isSelected
                                                                        ? 'border-primary/40 bg-white shadow-md shadow-primary/10'
                                                                        : 'border-border/70 bg-white'
                                                            }`}
                                                            style={{
                                                                backgroundImage: `${tmpl.previewGradient}, linear-gradient(180deg, rgba(255,255,255,0.92), rgba(255,255,255,0.98))`,
                                                            }}
                                                        >
                                                            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.65),transparent_38%)] pointer-events-none" />
                                                            <div className="relative z-10 flex flex-col p-4">
                                                                <div className="flex items-start justify-between gap-3">
                                                                    <div>
                                                                        <span className="inline-flex items-center rounded-full border border-white/55 bg-white/75 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.24em] text-foreground/60 backdrop-blur-sm">
                                                                            {tmpl.eyebrow}
                                                                        </span>
                                                                        <div className="mt-2.5 flex items-center gap-2">
                                                                            <div
                                                                                className="h-2.5 w-2.5 rounded-full shadow-[0_0_0_4px_rgba(255,255,255,0.45)]"
                                                                                style={{ backgroundColor: tmpl.accent }}
                                                                            />
                                                                            <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-foreground/45">
                                                                                Included
                                                                            </span>
                                                                        </div>
                                                                    </div>
                                                                    {isLocked ? (
                                                                        <div className="rounded-full border border-primary/15 bg-white/70 p-2 text-primary shadow-sm">
                                                                            <Sparkles className="h-3.5 w-3.5" />
                                                                        </div>
                                                                    ) : isSelected ? (
                                                                        <div className="rounded-full border border-primary/20 bg-white/80 p-2 text-primary shadow-sm">
                                                                            <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                                                                        </div>
                                                                    ) : null}
                                                                </div>
                                                                <div className="mt-3 space-y-2">
                                                                    <p className="font-serif text-lg leading-tight text-foreground font-bold">
                                                                        {tmpl.name}
                                                                    </p>
                                                                    <p className="text-xs leading-relaxed text-foreground/65">
                                                                        {tmpl.desc}
                                                                    </p>
                                                                    <div className="flex items-center justify-between pt-1">
                                                                        <span className="text-[10px] uppercase tracking-[0.24em] text-foreground/40">
                                                                            {tmpl.mood}
                                                                        </span>
                                                                        <div className="h-1.5 w-14 rounded-full bg-black/6">
                                                                            <div
                                                                                className="h-full rounded-full"
                                                                                style={{ width: isSelected ? '100%' : '70%', backgroundColor: tmpl.accent }}
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                    <div className="pt-2">
                                                                        <button
                                                                            type="button"

                                                                            onClick={() => {
                                                                                {
                                                                                    setFormData((prev: any) => ({
                                                                                        ...prev,
                                                                                        template: tmpl.id,
                                                                                        templateStyle: isTemplateStyleAvailable(tmpl.id, prev.templateStyle) ? prev.templateStyle : DEFAULT_TEMPLATE_STYLE,
                                                                                    }));
                                                                                }
                                                                            }}
                                                                            className={`w-full rounded-xl py-2.5 px-3 text-center text-xs font-bold uppercase tracking-widest transition-all ${
                                                                                isSelected
                                                                                    ? 'bg-primary text-white shadow-sm'
                                                                                    : isLocked
                                                                                        ? 'bg-neutral text-text-secondary/60 cursor-not-allowed'
                                                                                        : 'bg-white/80 border border-primary/20 text-primary active:bg-primary active:text-white'
                                                                            }`}
                                                                        >
                                                                            {isSelected ? '✓ Currently Selected' : isLocked ? 'Locked (Pro Only)' : 'Select This Wireframe'}
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                );
                            })}
                        </div>
                        {(!hasMonogramPro && !isGrandfatheredProTemplate && Boolean(selectedProTemplateLabel)) && <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm"><strong>Previewing a Pro template</strong><p className="mt-1">Make this design yours before upgrading. Your details stay with you if you switch to a Free template.</p><button type="button" onClick={() => openProUpgrade({ title: 'Publish the design you love', description: 'Pro includes every wedding template, branding removal, and more room for guests and photos.' })} className="mt-2 min-h-11 font-bold text-primary">Explore Pro</button></div>}
                        {/* ── Desktop: Original Card Grid ── */}
                        <div className="hidden sm:grid sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
                            {TEMPLATES.map((tmpl) => {
                                const isLocked = !(accountIsPro || weddingIsPro || isAdmin) && !FREE_TEMPLATE_IDS.includes(tmpl.id as typeof FREE_TEMPLATE_IDS[number]);
                                const isSelected = formData.template === tmpl.id;
                                return (
                                    <button
                                        key={tmpl.id}
                                        type="button"
                                        onClick={() => setFormData((prev: any) => ({
                                            ...prev,
                                            template: tmpl.id,
                                            templateStyle: isTemplateStyleAvailable(tmpl.id, prev.templateStyle) ? prev.templateStyle : DEFAULT_TEMPLATE_STYLE,
                                        }))}
                                        className={`group relative overflow-hidden rounded-[1.75rem] border text-left transition-all duration-300 min-h-[176px] ${
                                            isLocked
                                                ? 'border-border/70 bg-neutral/60 opacity-70 cursor-not-allowed'
                                                : isSelected
                                                    ? 'border-primary/40 bg-white shadow-[0_24px_80px_rgba(192,128,129,0.18)] -translate-y-1'
                                                    : 'border-border/70 bg-white hover:border-primary/25 hover:-translate-y-1 hover:shadow-[0_24px_70px_rgba(58,42,45,0.10)]'
                                        }`}
                                        style={{
                                            backgroundImage: `${tmpl.previewGradient}, linear-gradient(180deg, rgba(255,255,255,0.92), rgba(255,255,255,0.98))`,
                                        }}
                                    >
                                        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.65),transparent_38%)] pointer-events-none" />
                                        <div className="relative z-10 flex h-full flex-col p-4 sm:p-5">
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <span className="inline-flex items-center rounded-full border border-white/55 bg-white/75 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.24em] text-foreground/60 backdrop-blur-sm">
                                                        {tmpl.eyebrow}
                                                    </span>
                                                    <div className="mt-3 flex items-center gap-2">
                                                        <div
                                                            className="h-2.5 w-2.5 rounded-full shadow-[0_0_0_5px_rgba(255,255,255,0.45)]"
                                                            style={{ backgroundColor: tmpl.accent }}
                                                        />
                                                        <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-foreground/45">
                                                            Included
                                                        </span>
                                                    </div>
                                                </div>
                                                {isLocked ? (
                                                    <div className="rounded-full border border-primary/15 bg-white/70 p-2 text-primary shadow-sm">
                                                        <Sparkles className="h-3.5 w-3.5" />
                                                    </div>
                                                ) : isSelected ? (
                                                    <div className="rounded-full border border-primary/20 bg-white/80 p-2 text-primary shadow-sm">
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                    </div>
                                                ) : null}
                                            </div>
                                            <div className="mt-auto space-y-2">
                                                <p className="font-serif text-lg sm:text-xl leading-tight text-foreground">
                                                    {tmpl.name}
                                                </p>
                                                <p className="text-[11px] sm:text-xs leading-relaxed text-foreground/65 line-clamp-2">
                                                    {tmpl.desc}
                                                </p>
                                                <div className="flex items-center justify-between pt-2">
                                                    <span className="text-[10px] uppercase tracking-[0.24em] text-foreground/40">
                                                        {tmpl.mood}
                                                    </span>
                                                    <div className="h-1.5 w-14 rounded-full bg-black/6">
                                                        <div
                                                            className="h-full rounded-full"
                                                            style={{ width: isSelected ? '100%' : '70%', backgroundColor: tmpl.accent }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                        <div className="space-y-4 rounded-[1.75rem] border border-border/70 bg-white/80 p-4 shadow-sm sm:p-5">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-widest text-primary">
                                        {styleVariants.length} Design Variations
                                    </p>
                                    <p className="mt-1 text-sm text-text-secondary">
                                        Select from {styleVariants.length} designs for <strong className="text-foreground">{activeTemplateMeta?.name || 'this template'}</strong>. Switching variations changes layout, typography, section flow, gallery, buttons, RSVP, and mobile layout without losing your saved content.
                                    </p>
                                </div>
                                {activeTemplateMeta && (
                                    <span
                                        className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full shadow-[0_0_0_5px_rgba(255,255,255,0.8)]"
                                        style={{ backgroundColor: activeTemplateMeta.accent }}
                                    />
                                )}
                            </div>
                            {selectedCanvaDesign && (
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-neutral/40 p-4 text-sm">
                                    <p>Your custom colours and fonts are preserved.</p>
                                    <button type="button" className="min-h-11 rounded-lg border border-primary/30 px-4 py-2 text-primary" onClick={() => setFormData((prev: typeof INITIAL_FORM_DATA) => ({ ...prev, motifColor: selectedCanvaDesign.accent, fontStyle: selectedCanvaDesign.fontStyle, sectionTitleFontStyle: selectedCanvaDesign.titleFontStyle, designCustomization: { ...UNCUSTOMIZED_DESIGN } }))}>Use original {selectedCanvaDesign.name} palette &amp; fonts</button>
                                    <a href={selectedCanvaDesign.id === 'sofia-sand' ? '/preview/sofia-sand' : `/preview/canva/${selectedCanvaDesign.id}`} target="_blank" rel="noopener noreferrer" className="min-h-11 py-3 underline underline-offset-4">View sample {selectedCanvaDesign.name}</a>
                                </div>
                            )}
                            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                {styleVariants.map((variant) => {
                                    const isSelected = formData.templateStyle === variant.id || (!formData.templateStyle && (variant.id === DEFAULT_TEMPLATE_STYLE || variant.id === 'classic_v1'));
                                    return (
                                        <button
                                            key={variant.id}
                                            type="button"
                                            onClick={() => {
                                                const reference = CINEMATIC_INVITATIONS.find(item => item.id === variant.id) || CANVA_WEDDING_DESIGNS.find(item => item.id === variant.id) || REFERENCE_INVITATIONS.find(item => item.id === variant.id);
                                                setFormData((prev: any) => reference ? selectBuilderReference(prev, reference) : { ...prev, templateStyle: variant.id });
                                            }}
                                            className={`group relative rounded-2xl border p-4 text-left transition-all ${
                                                isSelected
                                                    ? 'border-primary/60 bg-primary/5 shadow-xl shadow-primary/10 ring-2 ring-primary/20'
                                                    : 'border-border bg-neutral/40 hover:border-primary/40 hover:bg-white'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2 mb-1.5">
                                                <span className="text-[9px] font-black uppercase tracking-[0.22em] text-primary">
                                                    {CINEMATIC_INVITATIONS.some(item => item.id === variant.id) ? 'Cinematic Invitations' : CANVA_WEDDING_DESIGNS.some(item => item.id === variant.id) ? 'Canva-style Wedding Pages' : variant.id.startsWith('reference-') ? `Reference ${variant.id.slice(-2)}` : `Variation ${variant.variationKey?.toUpperCase() || 'V1'}`}
                                                </span>
                                                {isSelected && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[9px] font-bold text-white">
                                                        Selected
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: variant.accent }} />
                                                <p className="font-serif text-lg font-bold text-foreground">{variant.name}</p>
                                            </div>
                                            <p className="mt-1 text-xs leading-relaxed text-text-secondary">{variant.desc}</p>
                                            
                                            <div className="mt-3 pt-3 border-t border-border/40 grid grid-cols-2 gap-1.5 text-[10px] text-text-secondary/80">
                                                <div><span className="font-bold text-foreground/70">Hero:</span> {variant.heroLayout}</div>
                                                <div><span className="font-bold text-foreground/70">Gallery:</span> {variant.galleryStyle}</div>
                                                <div><span className="font-bold text-foreground/70">Button:</span> {variant.buttonStyle}</div>
                                                <div><span className="font-bold text-foreground/70">Mobile:</span> {variant.mobileLayout}</div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                );
            }
            case 2:
                return (
                    <div className="space-y-6">
                         <div className="space-y-4">
                             <label className="text-[10px] uppercase tracking-[0.2em] font-black text-text-secondary/50 mb-2 block">Motif Color</label>
                             <div className="flex flex-wrap gap-2 mb-3">
                                 {["#D16C78", "#D6B87C", "#B85C7A", "#3A2A2D", "#7A5A61", "#6B7A62", "#8F6A45", "#C5A059", "#CFB53B", "#537A57", "#8D7BC4", "#0B8F7B", "#A56D52", "#C7704D", "#A0616A", "#FFF8F4", "#F2C1CC", "#F8EEEA", "#EBD4C4"].map((color) => (
                                     <button
                                         key={color}
                                         type="button"
                                         onClick={() => applyMotifColor(color)}
                                         className={`w-10 h-10 rounded-xl border-2 transition-all ${formData.motifColor === color ? 'border-white ring-2 ring-primary shadow-xl scale-110' : 'border-border/50 hover:border-primary/50'}`}
                                         style={{ backgroundColor: color }}
                                         aria-label={`Select color ${color}`}
                                     />
                                 ))}
                             </div>
                         </div>
                         <div>
                             <label className="text-[10px] uppercase tracking-[0.2em] font-black text-text-secondary/50 mb-2 block">Custom Color</label>
                             <div className="flex items-center gap-3">
                                 <input
                                     type="color"
                                     value={formData.motifColor}
                                     onChange={(e) => applyMotifColor(e.target.value)}
                                     className="w-10 h-10 rounded-xl border border-border p-0 cursor-pointer bg-transparent"
                                     aria-label="Pick a custom color"
                                 />
                                 <input
                                     type="text"
                                     value={formData.motifColor}
                                     onChange={(e) => applyMotifColor(e.target.value)}
                                     placeholder="#HEX"
                                     className="min-w-0 flex-1 px-3 py-2 rounded-xl border border-border bg-neutral/30 text-sm font-mono outline-none focus:bg-white transition-all"
                                     pattern="^#[0-9A-Fa-f]{6}$"
                                 />
                             </div>
                         </div>
                         <div className="flex items-center gap-2 pt-2">
                             <div className="w-6 h-6 rounded-full border border-border" style={{ backgroundColor: formData.motifColor }} />
                             <span className="text-[10px] uppercase tracking-[0.15em] text-text-secondary/60">
                                 Selected: <span className="font-mono text-foreground">{formData.motifColor}</span>
                             </span>
                         </div>
                         <div className="space-y-4 rounded-[1.75rem] border border-border bg-white/75 p-4 shadow-sm sm:p-5">
                             <div>
                                 <p className="text-xs font-bold uppercase tracking-widest text-text-secondary">Section Title Styles</p>
                                 <p className="mt-1 text-sm leading-6 text-text-secondary">
                                     Section heading colors automatically match your motif. Choose another preset only when you want a deliberate contrast.
                                 </p>
                             </div>
                             <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                 {SECTION_TITLE_FONT_STYLES.map((style) => (
                                     <button
                                         key={style.id}
                                         type="button"
                                         onClick={() => setFormData((prev: any) => ({ ...prev, sectionTitleFontStyle: style.id, designCustomization: { ...(prev.designCustomization || PRESERVED_DESIGN), sectionTitleFontStyle: true } }))}
                                         className={`rounded-2xl border p-4 text-left transition-all ${
                                             formData.sectionTitleFontStyle === style.id
                                                 ? 'border-primary bg-primary/5 shadow-lg shadow-primary/10'
                                                 : 'border-border bg-neutral/50 hover:border-primary/35 hover:bg-white'
                                         }`}
                                     >
                                         <p className={`text-xl leading-tight text-foreground ${style.className || 'font-serif'}`}>Our Venue</p>
                                         <p className="mt-2 text-[10px] font-black uppercase tracking-[0.2em] text-text-secondary">{style.name}</p>
                                     </button>
                                 ))}
                             </div>
                             <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                                 {SECTION_TITLE_COLOR_STYLES.map((style) => {
                                     const isSelected = formData.sectionTitleColorStyle === style.id;
                                     const gradient = 'gradient' in style ? style.gradient : '';
                                     const motifGradient = style.id === 'motif' ? getMotifSectionTitleGradient(formData.motifColor) : '';
                                     const previewStyle = gradient || motifGradient
                                         ? { backgroundImage: gradient || motifGradient }
                                         : { color: formData.motifColor };
                                     const usesGradient = Boolean(gradient || motifGradient);
                                     return (
                                         <button
                                             key={style.id}
                                             type="button"
                                             onClick={() => setFormData((prev: any) => ({ ...prev, sectionTitleColorStyle: style.id }))}
                                             className={`rounded-2xl border p-4 text-left transition-all ${
                                                 isSelected
                                                     ? 'border-primary bg-primary/5 shadow-lg shadow-primary/10'
                                                     : 'border-border bg-neutral/50 hover:border-primary/35 hover:bg-white'
                                             }`}
                                         >
                                             <p className={`text-lg font-serif font-bold ${usesGradient ? 'bg-clip-text text-transparent' : ''}`} style={previewStyle}>
                                                 Section Title
                                             </p>
                                             <div className="mt-3 flex gap-1.5">
                                                 {style.swatches.map((swatch) => (
                                                     <span
                                                         key={`${style.id}-${swatch}`}
                                                         className="h-5 w-5 rounded-full border border-white shadow-sm"
                                                         style={{ background: swatch === 'var(--primary)' ? formData.motifColor : swatch }}
                                                     />
                                                 ))}
                                             </div>
                                             <p className="mt-2 text-[10px] font-black uppercase tracking-[0.2em] text-text-secondary">{style.name}</p>
                                         </button>
                                     );
                                 })}
                             </div>
                         </div>
                          <div className="space-y-4 rounded-[1.75rem] border border-border bg-white/75 p-4 shadow-sm sm:p-5">
                              <div>
                                  <p className="text-xs font-bold uppercase tracking-widest text-text-secondary">Card & Section Container Style</p>
                                  <p className="mt-1 text-sm leading-6 text-text-secondary">
                                      Choose how cards and sections are framed across your template (bordered cards, borderless glass, hairline rules, soft parchment, architectural arches, or full-bleed strips).
                                  </p>
                              </div>
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                  {CARD_CONTAINER_STYLES.map((style) => {
                                      const isSelected = (formData.cardStyle || 'default') === style.id;
                                      return (
                                          <button
                                              key={style.id}
                                              type="button"
                                              onClick={() => setFormData((prev: any) => ({ ...prev, cardStyle: style.id }))}
                                              className={`rounded-2xl border p-4 text-left transition-all ${
                                                  isSelected
                                                      ? 'border-primary bg-primary/5 shadow-lg shadow-primary/10'
                                                      : 'border-border bg-neutral/50 hover:border-primary/35 hover:bg-white'
                                              }`}
                                          >
                                              <p className="text-sm font-bold text-foreground">{style.name}</p>
                                              <p className="mt-1 text-xs text-text-secondary leading-relaxed">{style.description}</p>
                                          </button>
                                      );
                                  })}
                              </div>
                          </div>
                         <Collapsible title="Typography & Fonts" isOpen={expandedSection === 'fonts'} onToggle={() => toggleSection('fonts')} icon={Layout}>
                            <div className="grid grid-cols-2 gap-2 no-scrollbar sm:max-h-[400px] sm:grid-cols-3 sm:gap-3 sm:overflow-y-auto sm:pr-2 md:gap-4 custom-scrollbar">
                                {FONTS.map((font, index) => {
                                    const isLocked = !isPremium && index >= 10;
                                    return (
                                        <button
                                            key={font.id}
                                            type="button"
                                            onClick={() => setFormData((prev: any) => ({ ...prev, fontStyle: font.id, designCustomization: { ...(prev.designCustomization || PRESERVED_DESIGN), fontStyle: true } }))}
                                            className={`p-3 sm:p-4 rounded-lg sm:rounded-2xl border-2 transition-all text-left flex flex-col gap-1 relative min-h-[100px] ${isLocked ? 'border-border bg-neutral/50 opacity-60 cursor-not-allowed' :
                                                formData.fontStyle === font.id ? 'border-primary bg-primary/5' :
                                                    'border-border bg-white hover:border-primary/30'
                                                }`}
                                        >
                                            {isLocked && (
                                                <div className="absolute inset-0 flex items-center justify-center bg-black/10 rounded-lg sm:rounded-2xl backdrop-blur-[1px]">
                                                    <Sparkles className="w-4 sm:w-5 h-4 sm:h-5 text-primary" />
                                                </div>
                                            )}
                                            <p className={`text-base sm:text-lg leading-none line-clamp-1 ${font.class}`}>{font.name}</p>
                                            <p className="text-[8px] sm:text-[10px] text-text-secondary/70 line-clamp-2">{font.desc}</p>
                                        </button>
                                    );
                                })}
                            </div>
                            {!isPremium && (
                                <div className="mt-4 p-4 bg-gradient-to-r from-primary/10 to-primary/5 rounded-2xl border border-primary/20">
                                    <div className="flex items-start gap-3">
                                        <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                                        <div className="flex-1">
                                            <h4 className="font-bold text-sm text-foreground mb-1">All fonts are included</h4>
                                            <p className="text-xs text-text-secondary mb-3">Use every typography option in the builder for free.</p>
                                            <UpgradeButton weddingId={editId || ''} variant="outlined" className="text-xs px-4 py-2" />
                                        </div>
                                    </div>
                                </div>
                             )}
                         </Collapsible>
                         <div className="space-y-2">
                            <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Wedding Quote</label>
                            <input name="quote" value={formData.quote} onChange={handleChange} placeholder="Love is patient..." className="w-full px-4 py-3 rounded-xl border border-border bg-neutral focus:border-primary outline-none" />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Our Story</label>
                            <AutoResizeTextarea name="story" value={formData.story} onChange={handleChange} placeholder="How we met..." className="w-full min-h-[140px] resize-none rounded-xl border border-border bg-neutral px-4 py-3 outline-none transition-all focus:border-primary focus:bg-white" />
                        </div>
                        <div className="space-y-4 pt-8 border-t border-border">
                            <div className="flex items-center gap-2 text-primary">
                                <Sparkles className="w-4 h-4" />
                                <h3 className="text-sm font-black uppercase tracking-widest text-text-secondary">Decorative Accents</h3>
                            </div>
                            <p className="text-xs text-text-secondary/60 ml-6 -mt-2 mb-4">Choose one signature motif for shared section crests, dividers and page accents. Each follows your motif color. Original artwork built into a template stays part of its composition.</p>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                                {ACCENT_STYLES.map((style) => (
                                    <button
                                        key={style.id}
                                        type="button"
                                        aria-pressed={formData.accentStyle === style.id}
                                        onClick={() => setFormData((prev: any) => ({ ...prev, accentStyle: style.id }))}
                                        className={`group rounded-2xl border-2 p-3 text-left transition-all ${formData.accentStyle === style.id ? 'scale-[1.02] border-primary bg-primary/5 text-primary shadow-lg shadow-primary/10' : 'border-border bg-neutral hover:border-primary/50 hover:bg-white text-text-secondary'}`}
                                    >
                                        <div className="relative mb-3 h-16 overflow-hidden rounded-xl border border-white/70 bg-white shadow-inner">
                                            {['none', 'clean'].includes(style.id) ? (
                                                <div className="flex h-full items-center justify-center">
                                                    <X className="h-5 w-5 opacity-50" />
                                                </div>
                                            ) : (
                                                <>
                                                    <DecorativeLayer
                                                        type={style.id}
                                                        static
                                                        color={formData.motifColor}
                                                        position="center"
                                                        className="absolute left-1/2 top-1/2 h-16 w-16 opacity-70"
                                                    />
                                                    <span className="absolute inset-x-3 bottom-2 h-px bg-gradient-to-r from-transparent via-primary/20 to-transparent" />
                                                </>
                                            )}
                                        </div>
                                        <span className="block text-[10px] font-black uppercase tracking-[0.16em] text-foreground">{style.name}</span>
                                        <span className="mt-1 block text-[10px] leading-4 text-text-secondary">{style.desc}</span>
                                    </button>
                                ))}
                            </div>
                            <DecorationControls value={{ ...formData.decorationSettings, accent: formData.accentStyle }} onChange={value => setFormData(previous => ({ ...previous, accentStyle: value.accent, decorationSettings: value }))} />
                        </div>
                    </div>
                );
            case 3:
                return (
                    <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                        <div className="text-center mb-4">
                            <h2 className="text-3xl font-serif font-bold text-foreground mb-2">Monogram & Branding</h2><BrandingControl weddingId={editId || undefined} />
                            <p className="text-text-secondary">Customize your wedding initials, choose luxury monogram styles & motion animations.</p>
                        </div>
                        <div className="space-y-6">
                                <div className="overflow-hidden rounded-[2rem] border border-primary/10 bg-[radial-gradient(circle_at_top,rgba(192,128,129,0.14),transparent_48%),linear-gradient(135deg,rgba(255,255,255,0.96),rgba(255,248,244,0.78))] p-5 text-center shadow-xl shadow-primary/10 sm:p-8">
                                    <p className="mb-4 text-[10px] font-black uppercase tracking-[0.28em] text-primary/60">Live Monogram</p>
                                    <MonogramMark
                                        key={`${formData.logoAnimation}-${monogramPreviewNonce}`}
                                        ref={monogramExportRef}
                                        initials={formData.logoInitials}
                                        brideName={formData.brideName}
                                        groomName={formData.groomName}
                                        shape={getSafeMonogramConfig({ shape: formData.logoShape, animation: formData.logoAnimation }, hasMonogramPro).shape}
                                        color={formData.logoColor}
                                        motifColor={formData.motifColor}
                                        fontClassName={FONTS.find(f => f.id === formData.logoFont)?.class || 'font-serif'}
                                        animation={hasMonogramPro ? formData.logoAnimation : 'none'}
                                        size="lg"
                                        className="mx-auto"
                                    />
                                    {hasMonogramPro && formData.logoAnimation !== 'none' && (
                                        <button type="button" onClick={() => setMonogramPreviewNonce((value) => value + 1)} className="mx-auto mt-4 inline-flex items-center gap-2 rounded-xl border border-primary/25 bg-white/85 px-3 py-2 text-xs font-bold text-primary transition hover:bg-primary/5">
                                            <Play className="h-3.5 w-3.5 fill-current" /> Replay animated preview
                                        </button>
                                    )}
                                    <div className="mx-auto mt-6 h-px w-28 bg-gradient-to-r from-transparent via-primary/30 to-transparent" />
                                    <p className="mt-4 text-xs font-semibold uppercase tracking-[0.24em] text-text-secondary/70">
                                        {formData.brideName || 'Bride'} & {formData.groomName || 'Groom'}
                                    </p>
                                </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Initials</label>
                                    <input
                                        name="logoInitials"
                                        value={formData.logoInitials}
                                        onChange={handleChange}
                                        placeholder={(formData.brideName?.[0] || 'A') + ' & ' + (formData.groomName?.[0] || 'B')}
                                        className="w-full px-4 py-3.5 rounded-xl border border-border bg-neutral focus:border-primary outline-none text-sm font-medium"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Monogram Font</label>
                                    <select
                                        name="logoFont"
                                        value={formData.logoFont}
                                        onChange={handleChange}
                                        className="w-full px-4 py-3.5 rounded-xl border border-border bg-neutral focus:border-primary outline-none text-sm font-medium"
                                    >
                                        {FONTS.map(f => (
                                            <option key={f.id} value={f.id}>{f.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <label className="text-[10px] uppercase tracking-[0.2em] font-black text-text-secondary/50 block">Monogram Color</label>
                                <div className="flex flex-wrap gap-2.5">
                                    {["#D16C78", "#D6B87C", "#B85C7A", "#3A2A2D", "#7A5A61", "#6B7A62", "#8F6A45", "#C5A059", "#CFB53B", "#537A57", "#8D7BC4", "#0B8F7B", "#A56D52", "#C7704D", "#A0616A", "#FFF8F4", "#F2C1CC", "#F8EEEA", "#EBD4C4"].map((color) => (
                                        <button
                                            key={color}
                                            type="button"
                                            onClick={() => setFormData((prev: any) => ({ ...prev, logoColor: color }))}
                                            className={`w-10 h-10 rounded-xl border-2 transition-all ${formData.logoColor === color ? 'border-white ring-2 ring-primary shadow-xl scale-110' : 'border-border/50 hover:border-primary/50'}`}
                                            style={{ backgroundColor: color }}
                                            aria-label={`Select monogram color ${color}`}
                                        />
                                    ))}
                                </div>
                                <div className="flex items-center gap-3 pt-2">
                                    <input
                                        type="color"
                                        value={formData.logoColor || formData.motifColor}
                                        onChange={(e) => setFormData((prev: any) => ({ ...prev, logoColor: e.target.value }))}
                                        className="w-10 h-10 rounded-xl border border-border p-0 cursor-pointer bg-transparent"
                                        aria-label="Pick a custom monogram color"
                                    />
                                    <input
                                        type="text"
                                        value={formData.logoColor || ''}
                                        onChange={(e) => setFormData((prev: any) => ({ ...prev, logoColor: e.target.value }))}
                                        placeholder="Custom Hex (e.g. #000000)"
                                        className="flex-1 px-4 py-3 rounded-xl border border-border bg-neutral/30 text-sm font-mono outline-none focus:bg-white transition-all min-h-[44px]"
                                    />
                                </div>
                            </div>

                            <div className="space-y-3 pt-4">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Monogram Style</label>
                                    {!hasMonogramPro && (
                                        <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                                            Pro unlocks 14+ luxury crest styles
                                        </span>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                                    {MONOGRAM_SHAPES.map((shape) => {
                                        const isLocked = !hasMonogramPro && shape.pro;
                                        const isSelected = formData.logoShape === shape.id;
                                        return (
                                            <button
                                                key={shape.id}
                                                type="button"
                                                onClick={() => {
                                                    if (isLocked) {
                                                        setShowMonogramProModal(true);
                                                    } else {
                                                        setFormData((prev: any) => ({ ...prev, logoShape: shape.id }));
                                                    }
                                                }}
                                                className={`relative rounded-2xl border p-3 text-left transition-all ${
                                                    isSelected
                                                        ? 'border-primary bg-primary/5 shadow-lg shadow-primary/10 ring-2 ring-primary/20'
                                                        : 'border-border bg-neutral/60 hover:border-primary/40 hover:bg-white'
                                                }`}
                                            >
                                                {!hasMonogramPro && shape.pro && (
                                                    <span className="absolute top-2 right-2 rounded-md bg-gradient-to-r from-amber-500 to-rose-500 px-1.5 py-0.5 text-[9px] font-black uppercase text-white shadow-sm">
                                                        PRO
                                                    </span>
                                                )}
                                                <MonogramMark
                                                    initials={formData.logoInitials}
                                                    brideName={formData.brideName}
                                                    groomName={formData.groomName}
                                                    shape={shape.id}
                                                    color={formData.logoColor}
                                                    motifColor={formData.motifColor}
                                                    fontClassName={FONTS.find(f => f.id === formData.logoFont)?.class || 'font-serif'}
                                                    size="sm"
                                                    className="mx-auto mb-2"
                                                />
                                                <span className="block text-[11px] font-black uppercase tracking-[0.14em] text-foreground truncate">{shape.name}</span>
                                                <span className="mt-0.5 block text-[9px] leading-3.5 text-text-secondary line-clamp-2">{shape.desc}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="space-y-3 pt-4">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Monogram Motion Animation</label>
                                    {!hasMonogramPro && (
                                        <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                                            Pro unlocks Website Motion Animations
                                        </span>
                                    )}
                                </div>
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                                    {MONOGRAM_ANIMATIONS.map((anim) => {
                                        const isLocked = !hasMonogramPro && anim.id !== 'none';
                                        const isSelected = (formData.logoAnimation || 'none') === anim.id;
                                        return (
                                            <button
                                                key={anim.id}
                                                type="button"
                                                onClick={() => {
                                                    if (isLocked) {
                                                        setShowMonogramProModal(true);
                                                    } else {
                                                        setFormData((prev: any) => ({ ...prev, logoAnimation: anim.id }));
                                                    }
                                                }}
                                                className={`relative rounded-2xl border p-3 text-left transition-all ${
                                                    isSelected
                                                        ? 'border-primary bg-primary/5 shadow-lg shadow-primary/10 ring-2 ring-primary/20'
                                                        : 'border-border bg-neutral/60 hover:border-primary/40 hover:bg-white'
                                                }`}
                                            >
                                                {!hasMonogramPro && anim.id !== 'none' && (
                                                    <span className="absolute top-2 right-2 rounded-md bg-gradient-to-r from-amber-500 to-rose-500 px-1.5 py-0.5 text-[9px] font-black uppercase text-white shadow-sm">
                                                        PRO
                                                    </span>
                                                )}
                                                <span className="block text-xs font-black uppercase tracking-wider text-foreground mb-1">{anim.name}</span>
                                                <span className="block text-[10px] text-text-secondary leading-normal">{anim.desc}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="pt-6">
                                <MonogramExporter
                                    initials={formData.logoInitials}
                                    brideName={formData.brideName}
                                    groomName={formData.groomName}
                                    shape={formData.logoShape}
                                    animation={formData.logoAnimation}
                                    color={formData.logoColor}
                                    motifColor={formData.motifColor}
                                    fontClassName={FONTS.find(f => f.id === formData.logoFont)?.class || 'font-serif'}
                                    isPro={hasMonogramPro}
                                    onRequirePro={() => setShowMonogramProModal(true)}
                                />
                                <div className="mt-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
                                    <div className="mb-3 flex items-center justify-between gap-3">
                                        <div>
                                            <p className="text-xs font-black uppercase tracking-[0.18em] text-foreground">Invitation-ready downloads</p>
                                            <p className="mt-1 text-xs text-text-secondary">PNG has transparency. JPG and MP4 use a pure-white background.</p>
                                        </div>
                                        {!hasMonogramPro && <Lock className="h-4 w-4 text-text-secondary" />}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {(['png', 'jpg', 'mp4'] as const).map((format) => (
                                            <button
                                                key={format}
                                                type="button"
                                                disabled={Boolean(monogramExporting)}
                                                onClick={() => handleMonogramExport(format)}
                                                className={`inline-flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-bold text-primary transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50 ${!hasMonogramPro ? 'opacity-65' : ''}`}
                                            >
                                                <Download className="h-3.5 w-3.5" />
                                                {monogramExporting === format ? `Preparing ${format.toUpperCase()}…` : `Download ${format.toUpperCase()}`}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {showMonogramProModal && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md animate-in fade-in">
                                <div className="relative w-full max-w-md rounded-3xl border border-primary/20 bg-white p-8 shadow-2xl text-center">
                                    <button
                                        type="button"
                                        onClick={() => setShowMonogramProModal(false)}
                                        className="absolute top-4 right-4 text-text-secondary hover:text-foreground"
                                    >
                                        <X className="h-5 w-5" />
                                    </button>
                                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-tr from-amber-100 to-rose-100">
                                        <Sparkles className="h-8 w-8 text-amber-600 animate-pulse" />
                                    </div>
                                    <h3 className="font-serif text-2xl font-bold text-foreground mb-2">Unlock Premium Monograms</h3>
                                    <p className="text-xs leading-relaxed text-text-secondary mb-6">
                                        Upgrade to QuickWeds Pro to access 14+ luxury monogram crest styles, smooth motion animations for your website, and high-definition video exports (MP4/WebM) for video invitations and paper stationery!
                                    </p>
                                    <div className="space-y-3 mb-6 text-left text-xs text-foreground/80 font-medium">
                                        <div className="flex items-center gap-2">
                                            <CheckCircle2 className="h-4 w-4 text-amber-500 flex-shrink-0" />
                                            <span>14+ Exclusive Luxury & Botanical Crest Styles</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <CheckCircle2 className="h-4 w-4 text-amber-500 flex-shrink-0" />
                                            <span>6 Motion Animations for your Generated Wedding Site</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <CheckCircle2 className="h-4 w-4 text-amber-500 flex-shrink-0" />
                                            <span>Export HD Animated Video Files (MP4/WebM)</span>
                                        </div>
                                    </div>
                                    <UpgradeButton weddingId={editId || ''} className="w-full justify-center py-3.5 text-sm" />
                                </div>
                            </div>
                        )}
                    </div>
                );
            case 4:
                return (
                    <div className="space-y-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Hero Image</label>
                                <div className="relative h-44 rounded-2xl border-2 border-dashed border-border bg-neutral flex flex-col items-center justify-center overflow-hidden">
                                    {previews.heroImage ? <img src={previews.heroImage} className="w-full h-full object-cover" /> : <ImageIcon className="w-8 h-8 text-primary/40" />}
                                    <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'heroImage')} className="absolute inset-0 opacity-0 cursor-pointer" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Couple Photo</label>
                                <div className="relative h-44 rounded-2xl border-2 border-dashed border-border bg-neutral flex flex-col items-center justify-center overflow-hidden">
                                    {previews.couplePhoto ? <img src={previews.couplePhoto} className="w-full h-full object-cover" /> : <ImageIcon className="w-8 h-8 text-primary/40" />}
                                    <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'couplePhoto')} className="absolute inset-0 opacity-0 cursor-pointer" />
                                </div>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Teaser Video (Optional)</label>
                            <div className="relative min-h-[12rem] rounded-2xl border-2 border-dashed border-border flex items-center justify-center overflow-hidden bg-neutral hover:bg-neutral/80 transition-colors group">
                                {mediaFiles.teaserVideo || previews.teaserVideo ? (
                                    <div className="relative z-10 flex h-full w-full flex-col items-center justify-center p-4 text-center">
                                        {previews.teaserVideo ? (
                                            <video src={previews.teaserVideo} controls className="max-h-28 max-w-full rounded-xl object-contain shadow-sm mb-2" />
                                        ) : (
                                            <Video className="w-8 h-8 text-primary mx-auto mb-2" />
                                        )}
                                        <p className="text-xs font-bold text-foreground truncate max-w-xs">
                                            {mediaFiles.teaserVideo?.name || 'Save the Date Video'}
                                        </p>
                                        <div className="flex items-center gap-3 mt-2">
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    removeFile('teaserVideo');
                                                }}
                                                className="text-xs text-red-500 hover:underline font-bold"
                                            >
                                                Remove
                                            </button>
                                            <span className="text-xs text-text-secondary">•</span>
                                            <label className="text-xs text-primary hover:underline font-bold cursor-pointer">
                                                Change Video
                                                <input type="file" accept="video/*" onChange={(e) => handleFileChange(e, 'teaserVideo')} className="sr-only" />
                                            </label>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <div className="text-center group-hover:scale-105 transition-transform">
                                            <Video className="w-8 h-8 text-primary/40 mx-auto mb-2" />
                                            <span className="text-sm text-text-secondary font-medium">Upload Video {!isPremium ? '(Free < 50MB)' : '(Max 50MB)'}</span>
                                            {!isPremium && <p className="text-[10px] text-primary mt-1 font-bold italic">Upgrade for larger files</p>}
                                        </div>
                                        <input type="file" accept="video/*" onChange={(e) => handleFileChange(e, 'teaserVideo')} className="absolute inset-0 opacity-0 cursor-pointer" />
                                    </>
                                )}
                            </div>
                        </div>


                        <div className="space-y-4 rounded-[2rem] border border-primary/15 bg-white/75 p-5 shadow-sm">
                            <div className="flex items-start gap-3">
                                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                                    <Music className="h-5 w-5" />
                                </div>
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-widest text-text-secondary">Background Music</p>
                                    <p className="mt-1 text-sm leading-6 text-text-secondary">
                                        Upload one song that guests can play while scrolling the wedding invitation.
                                    </p>
                                </div>
                            </div>

                            <div className="grid gap-4 md:grid-cols-[1fr_0.85fr]">
                                <div className="space-y-2">
                                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Song File</label>
                                    <div className="relative min-h-[112px] rounded-2xl border-2 border-dashed border-border bg-neutral p-4 transition-colors hover:bg-neutral/80">
                                        {mediaFiles.backgroundMusic || previews.backgroundMusic ? (
                                            <div className="flex h-full min-h-[78px] items-center justify-between gap-4">
                                                <div className="min-w-0">
                                                    <Music className="mb-2 h-6 w-6 text-primary" />
                                                    <p className="truncate text-sm font-bold text-foreground">
                                                        {mediaFiles.backgroundMusic?.name || formData.backgroundMusicTitle || 'Uploaded wedding song'}
                                                    </p>
                                                    <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-text-secondary">Ready for invitation page</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => removeFile('backgroundMusic')}
                                                    className="relative z-10 rounded-full border border-red-200 bg-white px-3 py-2 text-[10px] font-black uppercase tracking-[0.16em] text-red-500 hover:bg-red-50"
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="flex min-h-[78px] flex-col items-center justify-center text-center">
                                                <Upload className="mb-2 h-7 w-7 text-primary/45" />
                                                <p className="text-sm font-semibold text-text-secondary">Upload MP3, M4A, WAV, or OGG</p>
                                                <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-text-secondary/70">Max 15MB</p>
                                            </div>
                                        )}
                                        <input type="file" accept="audio/*" onChange={(e) => handleFileChange(e, 'backgroundMusic')} className="absolute inset-0 cursor-pointer opacity-0" />
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <div className="space-y-2">
                                        <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Song Title</label>
                                        <input
                                            name="backgroundMusicTitle"
                                            value={formData.backgroundMusicTitle}
                                            onChange={handleChange}
                                            placeholder="Our Wedding Song"
                                            className="w-full rounded-xl border border-border bg-neutral px-4 py-3 text-sm outline-none transition-colors focus:border-primary focus:bg-white"
                                        />
                                    </div>

                                    <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-4 rounded-2xl border border-border bg-neutral/60 px-4 py-3">
                                        <span>
                                            <span className="block text-xs font-bold uppercase tracking-widest text-foreground">Play on page</span>
                                            <span className="mt-1 block text-[10px] leading-4 text-text-secondary">Starts after the guest taps or interacts.</span>
                                        </span>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(formData.backgroundMusicEnabled)}
                                            disabled={!mediaFiles.backgroundMusic && !previews.backgroundMusic}
                                            onChange={(event) => setFormData((prev: any) => ({ ...prev, backgroundMusicEnabled: event.target.checked }))}
                                            className="h-5 w-5 rounded border-border text-primary focus:ring-primary"
                                        />
                                    </label>
                                </div>
                            </div>
                        </div>


                        <div className="p-8 bg-black/5 rounded-[2.5rem] border-2 border-primary/10 space-y-6 mb-8 hover:bg-primary/5 transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-primary shadow-lg shadow-primary/20 rounded-full flex items-center justify-center">
                                    <Camera className="w-5 h-5 text-white" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-serif font-bold text-foreground">Invitation Photos / Screenshots</h3>
                                    <p className="text-[10px] uppercase tracking-widest text-text-secondary font-black opacity-50">Upload 1 or more pages of your invitation</p>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                                {previews.invitationImages.map((src: string, index: number) => (
                                    <div key={index} className="relative h-40 rounded-2xl border-2 border-border bg-white flex items-center justify-center overflow-hidden group hover:shadow-lg transition-all">
                                        <img src={src} className="w-full h-full object-contain p-2" />
                                        <button 
                                            type="button" 
                                            onClick={() => removeFile('invitationImages', index)} 
                                            className="absolute top-2 right-2 w-7 h-7 bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg hover:scale-110 active:scale-95 transition-all opacity-0 group-hover:opacity-100"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                        <div className="absolute bottom-2 left-2 bg-black/50 text-white text-[8px] px-2 py-0.5 rounded-full font-bold">
                                            Page {index + 1}
                                        </div>
                                    </div>
                                ))}
                                
                                <div className="relative h-40 rounded-2xl border-2 border-dashed border-primary/20 bg-white flex flex-col items-center justify-center overflow-hidden hover:border-primary transition-all group hover:bg-primary/5 cursor-pointer">
                                    <Plus className="w-8 h-8 text-primary/30 mb-2 group-hover:scale-110 transition-transform" />
                                    <span className="text-[10px] text-text-secondary font-bold uppercase tracking-widest text-center px-4">Add {previews.invitationImages.length > 0 ? 'Another Page' : 'Invitation Card'}</span>
                                    <input type="file" multiple accept="image/*" onChange={(e) => handleFileChange(e, 'invitationImages')} className="absolute inset-0 opacity-0 cursor-pointer" />
                                </div>
                            </div>
                        </div>



                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Gallery</label>
                                {!isPremium && (
                                    <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-bold">{mediaFiles.galleryImages.length}/12 Free Photos</span>
                                )}
                            </div>
                            <div className="grid grid-cols-4 gap-4">
                                {previews.galleryImages.map((src: string, i: number) => (
                                    <div key={i} className="relative aspect-square rounded-xl overflow-hidden group border border-border">
                                        <img src={src} className="w-full h-full object-cover" />
                                        <button type="button" onClick={() => removeFile('galleryImages', i)} className="absolute top-1 right-1 w-6 h-6 bg-primary text-white rounded-full flex items-center justify-center hover:bg-red-500 transition-colors">
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                ))}
                                <div className="relative aspect-square rounded-xl border-2 border-dashed border-border bg-neutral flex items-center justify-center hover:bg-neutral/80 transition-colors">
                                    <ImageIcon className="w-6 h-6 text-primary/40" />
                                    <input type="file" multiple accept="image/*" onChange={(e) => handleFileChange(e, 'galleryImages')} className="absolute inset-0 opacity-0 cursor-pointer" />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3 rounded-[2rem] border border-border bg-white/70 p-4 shadow-sm sm:p-5">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-widest text-text-secondary">Gallery Preview Style</p>
                                <p className="mt-1 text-sm leading-6 text-text-secondary">
                                    Choose how uploaded photos appear on the wedding page. Auto keeps each template&apos;s default.
                                </p>
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                                {GALLERY_LAYOUTS.map((layout) => (
                                    <button
                                        key={layout.id}
                                        type="button"
                                        onClick={() => setFormData((prev: any) => ({ ...prev, galleryLayout: layout.id }))}
                                        className={`rounded-2xl border p-3 text-left transition-all ${
                                            formData.galleryLayout === layout.id
                                                ? 'border-primary bg-primary/5 shadow-lg shadow-primary/10'
                                                : 'border-border bg-neutral/50 hover:border-primary/35 hover:bg-white'
                                        }`}
                                    >
                                        <div className={`mb-3 grid h-20 grid-cols-2 gap-1 overflow-hidden rounded-xl border border-white/70 bg-white p-1 ${
                                            layout.id === 'horizontal' ? 'grid-cols-3' : ''
                                        }`}>
                                            {layout.cells.map((cell, index) => (
                                                <span
                                                    key={`${layout.id}-${index}`}
                                                    className={`rounded-md bg-primary/20 ${cell} ${layout.id === 'vertical' ? 'min-h-[1.1rem]' : ''}`}
                                                />
                                            ))}
                                        </div>
                                        <span className="block text-[10px] font-black uppercase tracking-[0.16em] text-foreground">{layout.name}</span>
                                        <span className="mt-1 block text-[10px] leading-4 text-text-secondary">{layout.desc}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-2 pt-4 border-t border-border">
                            <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Spotify Playlist URL (Optional)</label>
                            <div className="relative">
                                <Music className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-green-500 pointer-events-none" />
                                <input name="spotifyUrl" value={formData.spotifyUrl} onChange={handleChange} placeholder="https://open.spotify.com/playlist/..." className="icon-field-left w-full pl-14 pr-4 py-3 rounded-xl border border-border bg-neutral focus:border-primary outline-none min-h-[44px]" />
                            </div>
                            <p className="text-[10px] text-text-secondary ml-1">Embed a Spotify playlist for your guests to enjoy.</p>
                        </div>
                    </div >
                );
            case 5: {
    const attireGroups = [
        {
            id: 'sponsors',
            label: 'Principal Sponsors',
            description: 'Set formal attire guidelines, dress and suit colors, and palette reserved for principal sponsors.',
            attireField: 'sponsorDressCode',
            colorField: 'sponsorDressCodeColor',
            suitColorField: 'sponsorDressCodeSuitColor',
            colorsField: 'sponsorDressCodeColors',
            notesField: 'sponsorDressCodeNotes',
            variant: 'sponsors' as const,
        },
        {
            id: 'guests',
            label: 'Wedding Guests',
            description: 'Set dress code, dress and suit colors, and color palette options for all wedding guests.',
            attireField: 'dressCode',
            colorField: 'dressCodeColor',
            suitColorField: 'dressCodeSuitColor',
            colorsField: 'dressCodeColors',
            notesField: 'dressCodeNotes',
            variant: 'guests' as const,
        },
    ] as const;

    const togglePaletteColor = (field: string, color: string, fallbackColor?: string) => {
        setFormData((prev: any) => {
            const raw = Array.isArray(prev[field]) ? prev[field] : [];
            const current = raw.length > 0 ? raw : (fallbackColor ? [fallbackColor] : []);
            if (current.includes(color)) {
                const next = current.filter((c: string) => c !== color);
                return { ...prev, [field]: next };
            }
            return { ...prev, [field]: [...current, color] };
        });
    };

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
            <div className="text-center mb-4">
                <h2 className="text-3xl font-serif font-bold text-foreground mb-2">Dress Code & Attire Colors</h2>
                <p className="text-text-secondary">Customize dress and suit colors, palettes, and style guidelines for sponsors and guests.</p>
            </div>

            <div className="space-y-6 rounded-2xl border border-border bg-white/70 p-2 shadow-sm sm:rounded-[2rem] sm:p-6">
                {attireGroups.map((group) => {
                    const attireValue = formData[group.attireField];
                    const colorValue = formData[group.colorField];
                    const suitColorValue = formData[group.suitColorField];
                    const notesValue = formData[group.notesField];
                    const paletteColors = Array.isArray(formData[group.colorsField]) && formData[group.colorsField].length > 0
                        ? formData[group.colorsField]
                        : [colorValue];

                    return (
                        <section key={group.id} className="overflow-hidden rounded-xl border border-border bg-white p-3 sm:rounded-[1.75rem] sm:p-5">
                            <div className="mb-5 flex items-start justify-between gap-4">
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-primary">{group.label}</p>
                                    <p className="mt-1 text-sm leading-6 text-text-secondary">{group.description}</p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    <span className="h-9 w-9 shrink-0 rounded-xl border-2 border-white shadow-md" style={{ backgroundColor: colorValue }} title="Dress color" />
                                    <span className="h-9 w-9 shrink-0 rounded-xl border-2 border-white shadow-md" style={{ backgroundColor: suitColorValue }} title="Suit color" />
                                </div>
                            </div>

                            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] xl:items-stretch">
                                <div className="space-y-5 rounded-xl bg-neutral/45 p-3 sm:rounded-2xl sm:p-5">
                                    <div className="space-y-2">
                                        <label htmlFor={`${group.id}-attire`} className="ml-1 text-xs font-bold uppercase tracking-widest text-text-secondary">Attire Type</label>
                                        <input
                                            id={`${group.id}-attire`}
                                            name={group.attireField}
                                            value={attireValue}
                                            onChange={handleChange}
                                            placeholder={group.id === 'sponsors' ? 'e.g. Formal, Barong and Evening Gown' : 'e.g. Semi-Formal, Cocktail, Garden Formal'}
                                            className="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-all focus:border-primary"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <label htmlFor={`${group.id}-notes`} className="ml-1 text-xs font-bold uppercase tracking-widest text-text-secondary">Style Guidelines / Notes</label>
                                        <input
                                            id={`${group.id}-notes`}
                                            name={group.notesField}
                                            value={notesValue}
                                            onChange={handleChange}
                                            placeholder={group.id === 'sponsors' ? 'e.g. Champagne with a touch of Red (Never White) - Formal Attire' : 'e.g. Nude Beige & Brick Rose - Semi-formal attire'}
                                            className="w-full rounded-xl border border-border bg-white px-4 py-3 text-sm outline-none transition-all focus:border-primary"
                                        />
                                    </div>

                                    {/* Dress & Gown Color */}
                                    <div className="space-y-2 pt-2 border-t border-border/60">
                                        <div className="flex items-center justify-between">
                                            <label className="ml-1 text-xs font-bold uppercase tracking-widest text-text-secondary">Dress / Gown Color</label>
                                            <span className="font-mono text-xs font-bold text-primary">{colorValue}</span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="color"
                                                name={group.colorField}
                                                value={colorValue}
                                                onChange={handleChange}
                                                className="h-10 w-10 cursor-pointer rounded-xl border border-border bg-transparent p-0"
                                                aria-label={`Pick dress color for ${group.label}`}
                                            />
                                            <input
                                                type="text"
                                                name={group.colorField}
                                                value={colorValue}
                                                onChange={handleChange}
                                                placeholder="#HEX"
                                                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-border bg-white px-4 py-2 font-mono text-sm outline-none transition-all focus:border-primary"
                                            />
                                        </div>
                                    </div>

                                    {/* Suit & Tuxedo Color */}
                                    <div className="space-y-2 pt-2 border-t border-border/60">
                                        <div className="flex items-center justify-between">
                                            <label className="ml-1 text-xs font-bold uppercase tracking-widest text-text-secondary">Suit / Tuxedo Color</label>
                                            <span className="font-mono text-xs font-bold text-primary">{suitColorValue}</span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="color"
                                                name={group.suitColorField}
                                                value={suitColorValue}
                                                onChange={handleChange}
                                                className="h-10 w-10 cursor-pointer rounded-xl border border-border bg-transparent p-0"
                                                aria-label={`Pick suit color for ${group.label}`}
                                            />
                                            <input
                                                type="text"
                                                name={group.suitColorField}
                                                value={suitColorValue}
                                                onChange={handleChange}
                                                placeholder="#HEX"
                                                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-border bg-white px-4 py-2 font-mono text-sm outline-none transition-all focus:border-primary"
                                            />
                                        </div>
                                    </div>

                                    {/* Multiple Color Palette Options */}
                                    <div className="space-y-3 pt-2 border-t border-border/60">
                                        <div className="flex items-center justify-between">
                                            <label className="ml-1 text-xs font-bold uppercase tracking-widest text-text-secondary">
                                                Attire Palette ({paletteColors.length} selected)
                                            </label>
                                            <span className="text-[10px] text-text-secondary">Click swatches to add/remove</span>
                                        </div>

                                        {/* Selected Palette Tags */}
                                        <div className="flex flex-wrap gap-2">
                                            {paletteColors.map((color: string) => (
                                                <span
                                                    key={color}
                                                    className="flex items-center gap-1.5 rounded-full border border-border bg-white px-2.5 py-1 text-xs shadow-xs"
                                                >
                                                    <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ backgroundColor: color }} />
                                                    <span className="font-mono text-[10px] uppercase font-bold">{color}</span>
                                                    {paletteColors.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => togglePaletteColor(group.colorsField, color, colorValue)}
                                                            className="ml-0.5 text-text-secondary/70 hover:text-red-500"
                                                            aria-label={`Remove color ${color}`}
                                                        >
                                                            ×
                                                        </button>
                                                    )}
                                                </span>
                                            ))}
                                        </div>

                                        {/* Swatch grid */}
                                        <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 max-h-36 overflow-y-auto p-1 rounded-xl border border-border/50 bg-white/70">
                                            {ATTIRE_COLOR_OPTIONS.map((color) => {
                                                const isSelected = paletteColors.includes(color);
                                                return (
                                                    <button
                                                        key={color}
                                                        type="button"
                                                        onClick={() => togglePaletteColor(group.colorsField, color, colorValue)}
                                                        className={`relative h-8 rounded-lg border-2 transition-all ${
                                                            isSelected ? 'scale-105 border-primary ring-2 ring-primary/40 shadow-md' : 'border-border/60 hover:border-primary/50'
                                                        }`}
                                                        style={{ backgroundColor: color }}
                                                        aria-label={`Toggle color ${color}`}
                                                        title={color}
                                                    >
                                                        {isSelected && <CheckCircle2 className="absolute inset-0 m-auto h-3.5 w-3.5 text-white drop-shadow" />}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>

                                {/* Live preview card */}
                                <div
                                    className="relative flex min-h-[280px] flex-col justify-between overflow-hidden rounded-xl border border-border bg-neutral p-4 sm:min-h-[320px] sm:rounded-2xl"
                                    style={{ boxShadow: `0 20px 55px ${colorValue}18` }}
                                >
                                    <div className="absolute inset-0 opacity-70" style={{ background: `radial-gradient(circle at 50% 30%, ${colorValue}22, transparent 48%)` }} />
                                    <div className="relative">
                                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-text-secondary/60">Live preview · {group.label}</p>
                                        <p className="mt-1 font-serif text-xl font-bold text-foreground">{attireValue || 'Formal Attire'}</p>
                                        {notesValue && <p className="mt-0.5 text-xs italic text-text-secondary">{notesValue}</p>}
                                    </div>
                                    <div className="relative flex flex-1 items-center justify-center py-2">
                                        <AttireIllustration color={colorValue} suitColor={suitColorValue} variant={group.variant} artwork={{ ...formData.attireArtwork[group.id], referenceImage: previews[`${group.id}AttireReference`] }} className="max-w-[360px]" />
                                    </div>
                                    {paletteColors.length > 0 && (
                                        <div className="relative flex flex-wrap items-center justify-center gap-1.5 pt-2 border-t border-border/40">
                                            {paletteColors.map((c: string, idx: number) => (
                                                <span key={idx} className="h-4 w-4 rounded-full border border-white shadow-xs" style={{ backgroundColor: c }} title={c} />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </section>
                    );
                })}

                {/* Bridesmaids Attire Section (Image 1 reference: Garnet Red Only) */}
                <section className="overflow-hidden rounded-xl border border-border bg-white p-3 sm:rounded-[1.75rem] sm:p-5">
                    <div className="flex items-center justify-between gap-4 mb-4">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-primary">Bridesmaids Attire</p>
                            <p className="mt-1 text-sm leading-6 text-text-secondary">
                                Specify dedicated dress color and instructions for bridesmaids (e.g. Garnet Red Only).
                            </p>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={formData.includeBridesmaidAttire}
                            aria-label="Toggle bridesmaids attire"
                            onClick={() => setFormData((prev: any) => ({ ...prev, includeBridesmaidAttire: !prev.includeBridesmaidAttire }))}
                            className={`grid h-9 w-[78px] shrink-0 grid-cols-2 rounded-lg border p-0.5 text-[9px] font-black uppercase tracking-widest transition-colors ${
                                formData.includeBridesmaidAttire ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-white text-text-secondary'
                            }`}
                        >
                            <span className={`flex items-center justify-center rounded-md ${!formData.includeBridesmaidAttire ? 'bg-neutral text-foreground shadow-sm' : ''}`}>Off</span>
                            <span className={`flex items-center justify-center rounded-md ${formData.includeBridesmaidAttire ? 'bg-primary text-white shadow-sm' : ''}`}>On</span>
                        </button>
                    </div>

                    {formData.includeBridesmaidAttire && (
                        <div className="pt-4 border-t border-border">
                            <div className="grid gap-6 lg:grid-cols-2">
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <label className="ml-1 text-xs font-bold uppercase tracking-widest text-text-secondary">Attire Type</label>
                                        <input
                                            name="bridesmaidDressCode"
                                            value={formData.bridesmaidDressCode}
                                            onChange={handleChange}
                                            placeholder="e.g. Floor-length Gown, Garnet Red Only"
                                            className="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-all focus:border-primary"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="ml-1 text-xs font-bold uppercase tracking-widest text-text-secondary">Attire Notes</label>
                                        <input
                                            name="bridesmaidDressCodeNotes"
                                            value={formData.bridesmaidDressCodeNotes}
                                            onChange={handleChange}
                                            placeholder="e.g. Bridesmaids Attire - Garnet Red Only"
                                            className="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none transition-all focus:border-primary"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="ml-1 text-xs font-bold uppercase tracking-widest text-text-secondary">Dress Color</label>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="color"
                                                name="bridesmaidDressCodeColor"
                                                value={formData.bridesmaidDressCodeColor || '#9B1D20'}
                                                onChange={handleChange}
                                                className="h-10 w-10 cursor-pointer rounded-xl border border-border bg-transparent p-0"
                                                aria-label="Pick bridesmaid dress color"
                                            />
                                            <input
                                                type="text"
                                                name="bridesmaidDressCodeColor"
                                                value={formData.bridesmaidDressCodeColor || '#9B1D20'}
                                                onChange={handleChange}
                                                placeholder="#9B1D20"
                                                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-border bg-white px-4 py-2 font-mono text-sm outline-none transition-all focus:border-primary"
                                            />
                                        </div>
                                        {/* Quick Color Presets */}
                                        <div className="pt-2">
                                            <p className="text-[10px] font-bold uppercase tracking-wider text-text-secondary mb-1.5">Color Presets</p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {[
                                                    { name: 'Garnet Red (Ref)', hex: '#9B1D20' },
                                                    { name: 'Champagne Rose', hex: '#D6A79A' },
                                                    { name: 'Brick Rose', hex: '#B94E48' },
                                                    { name: 'Dusty Rose', hex: '#D16C78' },
                                                    { name: 'Sage Green', hex: '#8A9A86' },
                                                    { name: 'Emerald', hex: '#1B4D3E' },
                                                    { name: 'Midnight Navy', hex: '#1D2A44' },
                                                    { name: 'Plum Berry', hex: '#5A2A42' },
                                                ].map((preset) => (
                                                    <button
                                                        key={preset.hex}
                                                        type="button"
                                                        onClick={() => setFormData((prev: any) => ({ ...prev, bridesmaidDressCodeColor: preset.hex }))}
                                                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${
                                                            (formData.bridesmaidDressCodeColor || '#9B1D20').toLowerCase() === preset.hex.toLowerCase()
                                                                ? 'border-primary bg-primary/10 text-primary font-bold shadow-xs'
                                                                : 'border-border/70 bg-white hover:border-primary/50 text-text-secondary'
                                                        }`}
                                                    >
                                                        <span className="h-3 w-3 rounded-full border border-white shadow-xs" style={{ backgroundColor: preset.hex }} />
                                                        <span>{preset.name}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Live Preview Card */}
                                <div
                                    className="relative flex min-h-[280px] flex-col justify-between overflow-hidden rounded-xl border border-border bg-neutral p-4 sm:min-h-[320px] sm:rounded-2xl"
                                    style={{ boxShadow: `0 20px 55px ${(formData.bridesmaidDressCodeColor || '#9B1D20')}18` }}
                                >
                                    <div className="absolute inset-0 opacity-70" style={{ background: `radial-gradient(circle at 50% 30%, ${(formData.bridesmaidDressCodeColor || '#9B1D20')}22, transparent 48%)` }} />
                                    <div className="relative">
                                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-text-secondary/60">Live preview · Bridesmaids</p>
                                        <p className="mt-1 font-serif text-xl font-bold text-foreground">{formData.bridesmaidDressCode || 'Floor-length Gown'}</p>
                                        {formData.bridesmaidDressCodeNotes && (
                                            <p className="mt-0.5 text-xs italic text-text-secondary">{formData.bridesmaidDressCodeNotes}</p>
                                        )}
                                    </div>
                                    <div className="relative flex flex-1 items-center justify-center py-2">
                                        <AttireIllustration
                                            color={formData.bridesmaidDressCodeColor || '#9B1D20'}
                                            variant="bridesmaids" artwork={{ ...formData.attireArtwork.bridesmaids, referenceImage: previews.bridesmaidsAttireReference }}
                                            className="max-w-[380px]"
                                        />
                                    </div>
                                    <div className="relative flex items-center justify-center gap-2 pt-2 border-t border-border/40">
                                        <span className="h-4 w-4 rounded-full border border-white shadow-xs" style={{ backgroundColor: formData.bridesmaidDressCodeColor || '#9B1D20' }} />
                                        <span className="font-mono text-xs font-bold text-text-secondary">{formData.bridesmaidDressCodeColor || '#9B1D20'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </section>

                <section className="overflow-hidden rounded-xl border border-border bg-white p-3 sm:rounded-[1.75rem] sm:p-5">
                    <div className="mb-4 flex items-center justify-between gap-4">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-primary">Groomsmen Attire</p>
                            <p className="mt-1 text-sm leading-6 text-text-secondary">Add a separate suit color and attire instructions for your groomsmen.</p>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={formData.includeGroomsmenAttire}
                            aria-label="Toggle groomsmen attire"
                            onClick={() => setFormData((prev: typeof INITIAL_FORM_DATA) => ({ ...prev, includeGroomsmenAttire: !prev.includeGroomsmenAttire }))}
                            className={`grid h-11 w-[88px] shrink-0 grid-cols-2 rounded-lg border p-0.5 text-[10px] font-bold uppercase tracking-widest ${formData.includeGroomsmenAttire ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-white text-text-secondary'}`}
                        >
                            <span className={`flex items-center justify-center rounded-md ${!formData.includeGroomsmenAttire ? 'bg-neutral text-foreground shadow-sm' : ''}`}>Off</span>
                            <span className={`flex items-center justify-center rounded-md ${formData.includeGroomsmenAttire ? 'bg-primary text-white shadow-sm' : ''}`}>On</span>
                        </button>
                    </div>
                    {formData.includeGroomsmenAttire && (
                        <div className="grid gap-6 border-t border-border pt-4 lg:grid-cols-2">
                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <label htmlFor="groomsmenDressCode" className="text-xs font-bold uppercase tracking-widest text-text-secondary">Attire Type</label>
                                    <input id="groomsmenDressCode" name="groomsmenDressCode" value={formData.groomsmenDressCode} onChange={handleChange} placeholder="e.g. Three-piece suit" className="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none focus:border-primary" />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="groomsmenDressCodeNotes" className="text-xs font-bold uppercase tracking-widest text-text-secondary">Attire Notes</label>
                                    <input id="groomsmenDressCodeNotes" name="groomsmenDressCodeNotes" value={formData.groomsmenDressCodeNotes} onChange={handleChange} placeholder="e.g. White shirt and black shoes" className="w-full rounded-xl border border-border bg-white px-4 py-3 outline-none focus:border-primary" />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="groomsmenSuitColor" className="text-xs font-bold uppercase tracking-widest text-text-secondary">Suit Color</label>
                                    <div className="flex items-center gap-3">
                                        <input type="color" name="groomsmenSuitColor" value={formData.groomsmenSuitColor || '#1D2330'} onChange={handleChange} aria-label="Pick groomsmen suit color" className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-border bg-transparent p-0" />
                                        <input id="groomsmenSuitColor" name="groomsmenSuitColor" value={formData.groomsmenSuitColor} onChange={handleChange} placeholder="#1D2330" className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-white px-4 py-2 font-mono text-sm outline-none focus:border-primary" />
                                    </div>
                                    <div className="flex flex-wrap gap-2 pt-2">
                                        {[{ name: 'Midnight Navy', hex: '#1D2330' }, { name: 'Charcoal', hex: '#36363A' }, { name: 'Forest Green', hex: '#2D4D38' }, { name: 'Warm Sand', hex: '#D8C3A5' }].map(preset => (
                                            <button key={preset.hex} type="button" onClick={() => setFormData((prev: typeof INITIAL_FORM_DATA) => ({ ...prev, groomsmenSuitColor: preset.hex }))} aria-pressed={formData.groomsmenSuitColor.toLowerCase() === preset.hex.toLowerCase()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-text-secondary hover:border-primary">
                                                <span aria-hidden="true" className="h-3 w-3 rounded-full border border-white" style={{ backgroundColor: preset.hex }} />{preset.name}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div className="flex min-h-[280px] flex-col justify-between rounded-xl border border-border bg-neutral p-4 sm:rounded-2xl">
                                <div>
                                    <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-text-secondary">Live preview · Groomsmen</p>
                                    <p className="mt-1 font-serif text-xl font-bold text-foreground">{formData.groomsmenDressCode || 'Formal Suit'}</p>
                                    {formData.groomsmenDressCodeNotes && <p className="mt-1 text-xs italic text-text-secondary">{formData.groomsmenDressCodeNotes}</p>}
                                </div>
                                <AttireIllustration suitColor={formData.groomsmenSuitColor || '#1D2330'} variant="groomsmen" artwork={{ ...formData.attireArtwork.groomsmen, referenceImage: previews.groomsmenAttireReference }} className="my-4 max-w-[380px]" />
                                <p className="border-t border-border/40 pt-2 text-center font-mono text-xs text-text-secondary">{formData.groomsmenSuitColor || '#1D2330'}</p>
                            </div>
                        </div>
                    )}
                </section>
                <div className="space-y-3 border-t border-border pt-6">
                    <h3 className="font-serif text-xl">Personalize your attire artwork</h3>
                    {(['sponsors', 'guests', ...(formData.includeBridesmaidAttire ? ['bridesmaids'] : []), ...(formData.includeGroomsmenAttire ? ['groomsmen'] : [])] as AttireGroup[]).map(group => {
                        const key = `${group}AttireReference` as const;
                        const dressColor = group === 'sponsors' ? formData.sponsorDressCodeColor : group === 'bridesmaids' ? formData.bridesmaidDressCodeColor : formData.dressCodeColor;
                        const suitColor = group === 'sponsors' ? formData.sponsorDressCodeSuitColor : group === 'groomsmen' ? formData.groomsmenSuitColor : formData.dressCodeSuitColor;
                        const palette = group === 'sponsors' ? formData.sponsorDressCodeColors : group === 'bridesmaids' ? formData.bridesmaidDressCodeColors : formData.dressCodeColors;
                        return <AttireArtworkEditor key={group} group={group} label={{ sponsors: 'Sponsors', guests: 'Guests', bridesmaids: 'Bridesmaids', groomsmen: 'Groomsmen' }[group]} value={formData.attireArtwork[group]} dressColor={dressColor} suitColor={suitColor} palette={palette} reference={previews[key]}
                            onChange={value => setFormData(previous => ({ ...previous, attireArtwork: { ...previous.attireArtwork, [group]: value } }))}
                            onUpload={event => handleFileChange(event, key)}
                            onRemove={() => {
                                releaseLocalPreview(previews[key]);
                                setMediaFiles(previous => ({ ...previous, [key]: null }));
                                setPreviews(previous => ({ ...previous, [key]: '' }));
                                setFormData(previous => ({ ...previous, attireArtwork: { ...previous.attireArtwork, [group]: { ...previous.attireArtwork[group], referenceImage: undefined, referenceCaption: undefined } } }));
                            }} />;
                    })}
                </div>
            </div>
        </div>
    );
            }
            case 6:
    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-500">
            <div>
                <h3 className="flex items-center gap-2 text-xl font-serif font-bold text-foreground sm:text-2xl">
                    <Heart className="h-5 w-5 text-primary" /> Gift Options
                </h3>
                <p className="mt-1 text-sm leading-6 text-text-secondary">
                    Keep gift details tidy for guests, whether they prefer direct transfers, registries, or cash funds.
                </p>
            </div>

            {/* Basic Bank Details */}
            <div className="rounded-[2rem] border border-border bg-white/75 p-4 shadow-sm sm:p-6">
                <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h4 className="text-sm font-bold text-foreground">Direct Transfer</h4>
                        <p className="mt-1 text-xs leading-5 text-text-secondary">Bank, wallet, or QR code details guests can use directly.</p>
                    </div>
                    <span className="inline-flex w-fit rounded-full border border-primary/15 bg-primary/5 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-primary">
                        Optional
                    </span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    <div className="space-y-2 col-span-1">
                        <label className="text-[10px] sm:text-xs uppercase tracking-widest font-bold text-text-secondary ml-1 truncate">Bank Name</label>
                        <input name="giftBank" value={formData.giftBank} onChange={handleChange} placeholder="GCash, BDO..." className="w-full px-3 sm:px-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none transition-all text-[13px] sm:text-base min-h-[44px]" />
                    </div>
                    <div className="space-y-2 col-span-1">
                        <label className="text-[10px] sm:text-xs uppercase tracking-widest font-bold text-text-secondary ml-1 truncate">Account #</label>
                        <input name="giftAccountNumber" value={formData.giftAccountNumber} onChange={handleChange} placeholder="0917..." className="w-full px-3 sm:px-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none transition-all text-[13px] sm:text-base min-h-[44px]" />
                    </div>
                    <div className="space-y-2 col-span-2">
                        <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Account Name</label>
                        <input name="giftAccountName" value={formData.giftAccountName} onChange={handleChange} placeholder="Account holder name" className="w-full px-4 py-3 sm:py-4 rounded-lg sm:rounded-xl border border-border bg-neutral focus:border-primary outline-none transition-all text-base min-h-[44px]" />
                    </div>
                </div>
                <div className="mt-5 space-y-2">
                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Upload QR Code (Optional)</label>
                    <div className="relative flex min-h-[156px] items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-primary/20 bg-neutral transition-colors hover:bg-primary/5">
                        {previews.giftQr ? (
                            <img src={previews.giftQr} className="h-full max-h-[150px] w-full object-contain p-3" />
                        ) : (
                            <div className="flex flex-col items-center gap-2 text-center">
                                <ImageIcon className="h-7 w-7 text-primary/40" />
                                <span className="px-4 text-[10px] font-bold uppercase tracking-widest text-text-secondary">Upload QR code</span>
                            </div>
                        )}
                        <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'giftQr')} className="absolute inset-0 opacity-0 cursor-pointer" />
                    </div>
                </div>
            </div>

            {/* Registry Links */}
            <div className="space-y-4 rounded-[2rem] border border-border bg-white/75 p-4 shadow-sm sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h4 className="text-sm font-bold text-foreground">Registry Links</h4>
                        <p className="mt-1 text-xs leading-5 text-text-secondary">Add store registries or wishlists with clean guest-facing labels.</p>
                    </div>
                    <button type="button" onClick={() => handleArrayAdd('registryLinks', { title: 'Amazon Registry', url: '' })} className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2 text-xs font-bold uppercase tracking-widest text-primary transition-all hover:bg-primary hover:text-white sm:w-auto">
                        <Plus className="w-3 h-3" /> Add Registry
                    </button>
                </div>
                {formData.registryLinks?.map((link: any, i: number) => (
                    <div key={i} className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-neutral/40 p-3 sm:grid-cols-[minmax(150px,0.45fr)_minmax(0,1fr)_44px] sm:items-center">
                        <input placeholder="Store name" value={link.title} onChange={(e) => handleArrayChange('registryLinks', i, 'title', e.target.value)} className="min-h-[44px] w-full rounded-xl border border-border bg-white px-3 py-2 text-sm outline-none transition-all focus:border-primary" />
                        <div className="relative min-w-0">
                            <LinkIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary/50 pointer-events-none" />
                            <input placeholder="https://..." value={link.url} onChange={(e) => handleArrayChange('registryLinks', i, 'url', e.target.value)} className="icon-field-left min-h-[44px] w-full rounded-xl border border-border bg-white py-2 pl-12 pr-3 text-sm outline-none transition-all focus:border-primary" />
                        </div>
                        <button type="button" onClick={() => handleArrayRemove('registryLinks', i)} className="flex min-h-[44px] w-full items-center justify-center rounded-xl text-red-500 transition-colors hover:bg-red-50 sm:w-11" title="Remove registry link"><Trash2 className="w-4 h-4" /></button>
                    </div>
                ))}
            </div>

            {/* Cash Funds */}
            <div className="space-y-4 rounded-[2rem] border border-border bg-white/75 p-4 shadow-sm sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h4 className="text-sm font-bold text-foreground">Cash Funds</h4>
                        <p className="mt-1 text-xs leading-5 text-text-secondary">Create funds for honeymoon, home, or other shared goals.</p>
                    </div>
                    <button type="button" onClick={() => handleArrayAdd('cashFunds', { title: 'Honeymoon Fund', description: 'Help us travel to Bali!', targetAmount: 5000, currency: '$' })} className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2 text-xs font-bold uppercase tracking-widest text-primary transition-all hover:bg-primary hover:text-white sm:w-auto">
                        <Plus className="w-3 h-3" /> Add Fund
                    </button>
                </div>
                {formData.cashFunds?.map((fund: any, i: number) => (
                    <div key={i} className="rounded-2xl border border-border bg-neutral/40 p-3 sm:p-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_44px]">
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                                <input placeholder="Fund title" value={fund.title} onChange={(e) => handleArrayChange('cashFunds', i, 'title', e.target.value)} className="min-h-[44px] w-full rounded-xl border border-border bg-white px-3 py-2 text-sm outline-none transition-all focus:border-primary" />
                                <input placeholder="Short description" value={fund.description} onChange={(e) => handleArrayChange('cashFunds', i, 'description', e.target.value)} className="min-h-[44px] w-full rounded-xl border border-border bg-white px-3 py-2 text-sm outline-none transition-all focus:border-primary" />
                                <div className="grid grid-cols-1 gap-3 md:col-span-2 sm:grid-cols-[minmax(0,1fr)_minmax(120px,0.35fr)]">
                                    <div className="relative">
                                        <DollarSign className="absolute left-4 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-secondary/50 pointer-events-none" />
                                        <input 
                                            type="number" 
                                            inputMode="decimal"
                                            placeholder="0" 
                                            value={fund.targetAmount} 
                                            onChange={(e) => handleArrayChange('cashFunds', i, 'targetAmount', e.target.value)} 
                                            className="icon-field-left min-h-[44px] w-full rounded-xl border border-border bg-white py-2 pl-12 pr-3 text-sm tabular-nums outline-none transition-all focus:border-primary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        />
                                    </div>
                                    <input placeholder="Currency" value={fund.currency} onChange={(e) => handleArrayChange('cashFunds', i, 'currency', e.target.value)} className="min-h-[44px] w-full rounded-xl border border-border bg-white px-3 py-2 text-sm outline-none transition-all focus:border-primary" />
                                </div>
                            </div>
                            <button type="button" onClick={() => handleArrayRemove('cashFunds', i)} className="flex min-h-[44px] w-full items-center justify-center rounded-xl text-red-500 transition-colors hover:bg-red-50 sm:w-11" title="Remove cash fund"><Trash2 className="w-4 h-4" /></button>
                        </div>
                    </div>
                ))}
            </div>

            {/* Payment Links */}
            <div className="space-y-4 rounded-[2rem] border border-border bg-white/75 p-4 shadow-sm sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h4 className="text-sm font-bold text-foreground">Payment Links</h4>
                        <p className="mt-1 text-xs leading-5 text-text-secondary">Add PayPal, Venmo, GCash, Maya, or other direct links.</p>
                    </div>
                    <button type="button" onClick={() => handleArrayAdd('paymentLinks', { title: 'PayPal', url: '' })} className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2 text-xs font-bold uppercase tracking-widest text-primary transition-all hover:bg-primary hover:text-white sm:w-auto">
                        <Plus className="w-3 h-3" /> Add Link
                    </button>
                </div>
                {formData.paymentLinks?.map((link: any, i: number) => (
                    <div key={i} className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-neutral/40 p-3 sm:grid-cols-[minmax(150px,0.45fr)_minmax(0,1fr)_44px] sm:items-center">
                        <input placeholder="Service name" value={link.title} onChange={(e) => handleArrayChange('paymentLinks', i, 'title', e.target.value)} className="min-h-[44px] w-full rounded-xl border border-border bg-white px-3 py-2 text-sm outline-none transition-all focus:border-primary" />
                        <div className="relative min-w-0">
                            <LinkIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary/50 pointer-events-none" />
                            <input placeholder="https://..." value={link.url} onChange={(e) => handleArrayChange('paymentLinks', i, 'url', e.target.value)} className="icon-field-left min-h-[44px] w-full rounded-xl border border-border bg-white py-2 pl-12 pr-3 text-sm outline-none transition-all focus:border-primary" />
                        </div>
                        <button type="button" onClick={() => handleArrayRemove('paymentLinks', i)} className="flex min-h-[44px] w-full items-center justify-center rounded-xl text-red-500 transition-colors hover:bg-red-50 sm:w-11" title="Remove payment link"><Trash2 className="w-4 h-4" /></button>
                    </div>
                ))}
            </div>
        </div>
    );
            case 7:
    return (
        <div className="space-y-8">
            <div className="p-6 rounded-2xl border border-border bg-neutral/30 space-y-4">
                <div className="flex justify-between items-center mb-4">
                    <div>
                        <h4 className="text-sm font-bold text-foreground">Post-Wedding Mode</h4>
                        <p className="text-[10px] text-text-secondary">Switch your site to a &quot;Thank You&quot; page after the wedding.</p>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={formData.isThankYouMode}
                        aria-label="Toggle post-wedding mode"
                        onClick={() => setFormData((prev: any) => ({ ...prev, isThankYouMode: !prev.isThankYouMode }))}
                        className={`grid h-9 w-[78px] shrink-0 grid-cols-2 rounded-lg border p-0.5 text-[9px] font-black uppercase tracking-widest transition-colors focus:outline-none focus:ring-4 focus:ring-primary/15 ${
                            formData.isThankYouMode ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-white text-text-secondary'
                        }`}
                    >
                        <span className={`flex items-center justify-center rounded-md transition ${!formData.isThankYouMode ? 'bg-neutral text-foreground shadow-sm' : ''}`}>Off</span>
                        <span className={`flex items-center justify-center rounded-md transition ${formData.isThankYouMode ? 'bg-primary text-white shadow-sm' : ''}`}>On</span>
                    </button>
                </div>

                {formData.isThankYouMode && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-5 pt-4 border-t border-border">
                        <div className="space-y-2">
                            <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Thank You Message</label>
                            <textarea name="thankYouMessage" value={formData.thankYouMessage} onChange={handleChange} placeholder="Thank you so much for celebrating with us..." className="w-full px-4 py-3 rounded-xl border border-border bg-white focus:border-primary outline-none h-24 resize-none" />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">External Photo Album Link (Optional)</label>
                            <input name="photoAlbumLink" value={formData.photoAlbumLink} onChange={handleChange} placeholder="https://photos.google.com/..." className="w-full px-4 py-3 rounded-xl border border-border bg-white focus:border-primary outline-none" />
                            <p className="text-[11px] text-text-secondary ml-1">Optional external gallery link (Google Photos, Dropbox, etc.)</p>
                        </div>

                        {/* Toggle: Display Approved Disposable Camera / Guest Photos */}
                        <div className="rounded-2xl border border-border bg-neutral/40 p-4 space-y-3">
                            <div className="flex items-center justify-between gap-4">
                                <div>
                                    <p className="text-sm font-bold text-foreground">Display Approved Guest Photos</p>
                                    <p className="text-xs text-text-secondary">Show approved pictures from your Disposable Camera &amp; Photo Portal directly on the wedding page.</p>
                                </div>
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={formData.showPhotosInThankYouMode}
                                    onClick={() => setFormData((prev: any) => ({ ...prev, showPhotosInThankYouMode: !prev.showPhotosInThankYouMode }))}
                                    className={`grid h-8 w-16 shrink-0 grid-cols-2 rounded-lg border p-0.5 text-[8px] font-black uppercase tracking-widest transition-colors ${
                                        formData.showPhotosInThankYouMode ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-white text-text-secondary'
                                    }`}
                                >
                                    <span className={`flex items-center justify-center rounded transition ${!formData.showPhotosInThankYouMode ? 'bg-neutral text-foreground shadow-sm' : ''}`}>Off</span>
                                    <span className={`flex items-center justify-center rounded transition ${formData.showPhotosInThankYouMode ? 'bg-primary text-white shadow-sm' : ''}`}>On</span>
                                </button>
                            </div>

                            {formData.showPhotosInThankYouMode && (
                                <div className="pt-2 border-t border-border/50">
                                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-secondary block mb-2">Photo Gallery Layout</label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setFormData((prev: any) => ({ ...prev, photoRecapStyle: 'polaroid' }))}
                                            className={`p-3 rounded-xl border text-left text-xs transition ${
                                                formData.photoRecapStyle !== 'grid'
                                                    ? 'border-primary bg-primary/5 text-primary font-bold shadow-sm'
                                                    : 'border-border bg-white text-text-secondary hover:border-text-secondary'
                                            }`}
                                        >
                                            <span className="block font-bold">Polaroid Film Roll</span>
                                            <span className="block text-[10px] opacity-75 mt-0.5">Nostalgic retro frames with guest captions</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setFormData((prev: any) => ({ ...prev, photoRecapStyle: 'grid' }))}
                                            className={`p-3 rounded-xl border text-left text-xs transition ${
                                                formData.photoRecapStyle === 'grid'
                                                    ? 'border-primary bg-primary/5 text-primary font-bold shadow-sm'
                                                    : 'border-border bg-white text-text-secondary hover:border-text-secondary'
                                            }`}
                                        >
                                            <span className="block font-bold">Clean Modern Grid</span>
                                            <span className="block text-[10px] opacity-75 mt-0.5">Sleek gallery grid layout</span>
                                        </button>
                                    </div>
                                    <p className="mt-2 text-[11px] text-text-secondary italic">
                                        💡 Only photos approved in your Photo Portal Manager appear publicly.
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Toggle: Display Guestbook Notes */}
                        <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-neutral/40 p-4">
                            <div>
                                <p className="text-sm font-bold text-foreground">Display Guestbook &amp; Wishes</p>
                                <p className="text-xs text-text-secondary">Highlight heartfelt guest wishes and let visitors leave post-wedding blessings.</p>
                            </div>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={formData.showGuestbookInThankYouMode}
                                onClick={() => setFormData((prev: any) => ({ ...prev, showGuestbookInThankYouMode: !prev.showGuestbookInThankYouMode }))}
                                className={`grid h-8 w-16 shrink-0 grid-cols-2 rounded-lg border p-0.5 text-[8px] font-black uppercase tracking-widest transition-colors ${
                                    formData.showGuestbookInThankYouMode ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-white text-text-secondary'
                                }`}
                            >
                                <span className={`flex items-center justify-center rounded transition ${!formData.showGuestbookInThankYouMode ? 'bg-neutral text-foreground shadow-sm' : ''}`}>Off</span>
                                <span className={`flex items-center justify-center rounded transition ${formData.showGuestbookInThankYouMode ? 'bg-primary text-white shadow-sm' : ''}`}>On</span>
                            </button>
                        </div>
                    </motion.div>
                )}
            </div>

            <div className="space-y-6 pt-4 border-t border-border">
                <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-foreground mx-1">RSVP Settings</h4>
                </div>

                <div className="space-y-2">
                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">RSVP Deadline</label>
                    <input type="date" name="rsvpDeadline" value={formData.rsvpDeadline} onChange={handleChange} className="icon-field-right w-full pl-4 pr-12 py-3 rounded-xl border border-border bg-neutral focus:border-primary outline-none" />
                </div>

                <div className="space-y-2">
                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Contact Person</label>
                    <input name="contactPerson" value={formData.contactPerson} onChange={handleChange} placeholder="Name" className="w-full px-4 py-3 rounded-xl border border-border bg-neutral focus:border-primary outline-none" />
                </div>

                {/* RSVP Options requested by users: remove plus-ones, remove children, searchable guest list */}
                <div className="space-y-4 pt-4 border-t border-border/60">
                    <p className="text-xs font-bold uppercase tracking-widest text-primary ml-1">Guest Response Customizations</p>

                    {/* Toggle: Allow Plus-Ones */}
                    <div className="flex items-center justify-between rounded-2xl border border-border bg-white p-4">
                        <div>
                            <p className="text-sm font-bold text-foreground">Allow Plus-Ones & Additional Guests</p>
                            <p className="text-xs text-text-secondary mt-0.5">Allow guests to RSVP for +1s or additional party members. Turn off to remove plus-ones from RSVPs.</p>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={formData.rsvpAllowPlusOnes}
                            aria-label="Toggle allow plus-ones"
                            onClick={() => setFormData((prev: any) => ({ ...prev, rsvpAllowPlusOnes: !prev.rsvpAllowPlusOnes }))}
                            className={`grid h-9 w-[78px] shrink-0 grid-cols-2 rounded-lg border p-0.5 text-[9px] font-black uppercase tracking-widest transition-colors ${
                                formData.rsvpAllowPlusOnes ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-neutral text-text-secondary'
                            }`}
                        >
                            <span className={`flex items-center justify-center rounded-md ${!formData.rsvpAllowPlusOnes ? 'bg-white text-foreground shadow-sm' : ''}`}>Off</span>
                            <span className={`flex items-center justify-center rounded-md ${formData.rsvpAllowPlusOnes ? 'bg-primary text-white shadow-sm' : ''}`}>On</span>
                        </button>
                    </div>

                    {/* Toggle: Allow Children */}
                    <div className="flex items-center justify-between rounded-2xl border border-border bg-white p-4">
                        <div>
                            <p className="text-sm font-bold text-foreground">Allow Children Attending</p>
                            <p className="text-xs text-text-secondary mt-0.5">Let guests indicate children count. Turn off for adults-only celebrations or to remove children from RSVPs.</p>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={formData.rsvpAllowChildren}
                            aria-label="Toggle allow children"
                            onClick={() => setFormData((prev: any) => ({ ...prev, rsvpAllowChildren: !prev.rsvpAllowChildren }))}
                            className={`grid h-9 w-[78px] shrink-0 grid-cols-2 rounded-lg border p-0.5 text-[9px] font-black uppercase tracking-widest transition-colors ${
                                formData.rsvpAllowChildren ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-neutral text-text-secondary'
                            }`}
                        >
                            <span className={`flex items-center justify-center rounded-md ${!formData.rsvpAllowChildren ? 'bg-white text-foreground shadow-sm' : ''}`}>Off</span>
                            <span className={`flex items-center justify-center rounded-md ${formData.rsvpAllowChildren ? 'bg-primary text-white shadow-sm' : ''}`}>On</span>
                        </button>
                    </div>

                    {/* Toggle: Searchable Guest List */}
                    <div className="flex items-center justify-between rounded-2xl border border-border bg-white p-4">
                        <div>
                            <p className="text-sm font-bold text-foreground">Searchable Guest List Dropdown</p>
                            <p className="text-xs text-text-secondary mt-0.5">Enable guests to search and select their name from your invited guest list to update their status and email.</p>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={formData.rsvpSearchGuestList}
                            aria-label="Toggle searchable guest list"
                            onClick={() => setFormData((prev: any) => ({ ...prev, rsvpSearchGuestList: !prev.rsvpSearchGuestList }))}
                            className={`grid h-9 w-[78px] shrink-0 grid-cols-2 rounded-lg border p-0.5 text-[9px] font-black uppercase tracking-widest transition-colors ${
                                formData.rsvpSearchGuestList ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border bg-neutral text-text-secondary'
                            }`}
                        >
                            <span className={`flex items-center justify-center rounded-md ${!formData.rsvpSearchGuestList ? 'bg-white text-foreground shadow-sm' : ''}`}>Off</span>
                            <span className={`flex items-center justify-center rounded-md ${formData.rsvpSearchGuestList ? 'bg-primary text-white shadow-sm' : ''}`}>On</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
            case 8:
    return (
        <div className="space-y-6">
            <div className="rounded-[1.75rem] border border-primary/15 bg-gradient-to-br from-primary/10 via-white to-neutral p-5 sm:p-6">
                <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-white text-primary shadow-sm">
                        <Clock className="h-6 w-6 stroke-[1.6]" />
                    </div>
                    <div>
                        <h3 className="font-serif text-2xl font-bold text-foreground">Wedding Timeline</h3>
                        <p className="mt-2 text-sm leading-6 text-text-secondary">
                            Add one event per line. Guests will see this as an alternating vertical infographic with monoline icons.
                        </p>
                    </div>
                </div>
            </div>

            <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                    <label className="text-xs uppercase tracking-widest font-bold text-text-secondary ml-1">Event Flow</label>
                    <button
                        type="button"
                        onClick={() => setFormData((prev: any) => ({
                            ...prev,
                            programTimeline: prev.programTimeline || '2:00 PM - Guest Arrival\n3:00 PM - Ceremony\n4:00 PM - Cocktail Hour\n6:00 PM - Dinner & Toasts\n8:00 PM - First Dance\n9:00 PM - Party & Send-off',
                        }))}
                        className="rounded-full border border-primary/20 bg-white px-3 py-2 text-[10px] font-black uppercase tracking-[0.18em] text-primary hover:bg-primary hover:text-white"
                    >
                        Use Sample
                    </button>
                </div>
                <AutoResizeTextarea
                    name="programTimeline"
                    value={formData.programTimeline}
                    onChange={handleChange}
                    placeholder={'2:00 PM - Guest Arrival\n3:00 PM - Ceremony\n4:00 PM - Cocktail Hour\n6:00 PM - Dinner & Toasts\n8:00 PM - First Dance'}
                    className="min-h-[260px] w-full resize-none rounded-2xl border border-border bg-neutral px-4 py-4 font-mono text-sm leading-7 outline-none transition-all focus:border-primary focus:bg-white"
                />
                <p className="text-[10px] leading-relaxed text-text-secondary ml-1">
                    Recommended format: time, dash, event name. The landing page also shows guest reminders below the timeline: Be on Time, Finish the Event, Enjoy and Have Fun.
                </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
                {['Thin line icons', 'Alternating layout', 'Guest reminders'].map((item) => (
                    <div key={item} className="rounded-2xl border border-border bg-white p-4 text-center shadow-sm">
                        <Sparkles className="mx-auto mb-3 h-5 w-5 text-primary" />
                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-text-secondary">{item}</p>
                    </div>
                ))}
            </div>
        </div>
    );
            case 9:
    return (
        <div className="space-y-6">
            <div className="rounded-[1.75rem] border border-primary/15 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <HelpCircle className="h-6 w-6 stroke-[1.6]" />
                    </div>
                    <div>
                        <h3 className="font-serif text-2xl font-bold text-foreground">Optional FAQs</h3>
                        <p className="mt-2 text-sm leading-6 text-text-secondary">
                            {CANVA_WEDDING_DESIGNS.some(item => item.id === formData.templateStyle) ? 'Add your guests’ questions here. Questions titled Flights or Accommodation appear in Travel + Stay; other completed questions appear in the FAQ section.' : 'Recommended style: a clean two-column accordion with soft cards, question icons, and airy spacing. It only appears on the landing page when you add completed questions and answers.'}
                        </p>
                    </div>
                </div>
            </div>

            {CANVA_WEDDING_DESIGNS.some(item => item.id === formData.templateStyle) && <button type="button" className="min-h-11 rounded-xl border border-border px-4 py-3 text-sm" onClick={() => setFormData((prev: typeof INITIAL_FORM_DATA) => ({ ...prev, faqItems: [...prev.faqItems, ...['Flights', 'Accommodation'].filter(question => !prev.faqItems.some((item: { question?: string }) => item.question?.trim().toLowerCase() === question.toLowerCase())).map(question => ({ question, answer: '' }))] }))}>Add flight &amp; hotel notes</button>}
            <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-bold text-foreground">Guest Questions</h4>
                <button
                    type="button"
                    onClick={() => handleArrayAdd('faqItems', { question: '', answer: '' })}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-bold uppercase tracking-widest text-white shadow-lg shadow-primary/20"
                >
                    <Plus className="h-4 w-4" /> Add FAQ
                </button>
            </div>

            {formData.faqItems?.filter((item: { question: string }) => !isHiddenFaq(item.question)).length === 0 && (
                <div className="rounded-2xl border border-dashed border-border bg-neutral/50 p-8 text-center">
                    <p className="font-serif text-lg italic text-text-secondary">No FAQs yet. Leave this empty to hide the FAQ section.</p>
                    <button
                        type="button"
                        onClick={() => setFormData((prev: any) => ({
                            ...prev,
                            faqItems: [
                                ...prev.faqItems,
                                { question: 'What time should guests arrive?', answer: 'Please arrive 20 to 30 minutes before the ceremony so everyone can be seated comfortably.' },
                                { question: 'Is there parking at the venue?', answer: 'Yes, parking is available at the venue. Follow the signs near the main entrance.' },
                                { question: 'Can we bring children?', answer: 'Please check your invitation details or contact our RSVP person for guest-specific arrangements.' },
                            ],
                        }))}
                        className="mt-5 rounded-full border border-primary/20 bg-white px-4 py-2 text-[10px] font-black uppercase tracking-[0.18em] text-primary hover:bg-primary hover:text-white"
                    >
                        Add Suggested FAQs
                    </button>
                </div>
            )}

            <div className="space-y-3">
                {formData.faqItems?.map((item: any, i: number) => isHiddenFaq(item.question) ? null : (
                    <div key={i} className="rounded-2xl border border-border bg-neutral/40 p-4">
                        <div className="mb-3 flex items-center justify-between gap-3">
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Question {i + 1}</span>
                            <button type="button" onClick={() => handleArrayRemove('faqItems', i)} className="flex h-9 w-9 items-center justify-center rounded-xl text-red-500 hover:bg-red-50">
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="space-y-3">
                            <input
                                placeholder="Question"
                                value={item.question}
                                onChange={(e) => handleArrayChange('faqItems', i, 'question', e.target.value)}
                                className="w-full rounded-xl border border-border bg-white px-4 py-3 text-sm outline-none focus:border-primary"
                            />
                            <AutoResizeTextarea
                                placeholder="Answer"
                                value={item.answer}
                                onChange={(e) => handleArrayChange('faqItems', i, 'answer', e.target.value)}
                                className="min-h-[112px] w-full resize-none rounded-xl border border-border bg-white px-4 py-3 text-sm leading-6 outline-none transition-all focus:border-primary"
                            />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
            default:
    return null;
}
    };

    const monogramFilename = `${(formData.brideName || 'wedding').trim().replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${(formData.groomName || 'monogram').trim().replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-monogram`;

    const handleMonogramExport = async (format: 'png' | 'jpg' | 'mp4') => {
        if (!hasMonogramPro) {
            openProUpgrade({
                scope: 'account',
                title: 'Unlock High-Res Monogram Exports',
                description: 'PNG, JPG, and MP4 video monogram downloads are available with Account Pro.',
                featureHighlight: 'Export HD crest animations and print-ready transparent monograms',
            });
            return;
        }
        if (!monogramExportRef.current) {
            alert('Your monogram preview is still loading. Please try again in a moment.');
            return;
        }
        if (monogramExporting) return;
        setMonogramExporting(format);
        try {
            if (format === 'png' || format === 'jpg') {
                await downloadMonogramImage(monogramExportRef.current, format, monogramFilename);
            } else {
                const { data } = await getCachedSession();
                const token = data.session?.access_token;
                if (!token) throw new Error('Please sign in again to export an MP4.');
                const video = await createMonogramWebm(monogramExportRef.current, formData.logoAnimation);
                await requestMonogramMp4(video, token, monogramFilename, editId || undefined);
            }
        } catch (error) {
            alert(getErrorMessage(error));
        } finally {
            setMonogramExporting(null);
        }
    };

if (invalidTemplateUseIntent) {
    return <p role="status" className="p-8 text-center text-text-secondary">Returning to the template gallery…</p>;
}

if (editId && editLoadError) {
    return (
        <div className="mx-auto flex min-h-[520px] w-full max-w-2xl items-center justify-center px-6">
            <div className="w-full rounded-3xl border border-border bg-white p-8 text-center shadow-lg">
                <p className="text-xs font-black uppercase tracking-[0.2em] text-error-text">Unable to load wedding</p>
                <h2 className="mt-2 font-serif text-2xl font-bold text-foreground">Your saved wedding could not be opened</h2>
                <p className="mt-3 text-sm leading-relaxed text-text-secondary">
                    {editLoadError} We blocked the blank editor so your existing wedding details stay safe.
                </p>
                <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                    <button
                        type="button"
                        onClick={() => {
                            setEditLoadError(null);
                            setEditLoadAttempt((attempt) => attempt + 1);
                        }}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white transition hover:bg-primary-hover"
                    >
                        Retry Loading
                    </button>
                    <button
                        type="button"
                        onClick={() => router.push('/dashboard')}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border bg-neutral px-6 py-2.5 text-sm font-bold text-foreground transition hover:bg-neutral/70"
                    >
                        Back to Dashboard
                    </button>
                </div>
            </div>
        </div>
    );
}

if (editId && loadedEditId !== editId) {
    return (
        <div className="mx-auto flex min-h-[520px] w-full max-w-6xl items-center justify-center px-6">
            <div className="text-center">
                <Heart className="mx-auto h-9 w-9 animate-pulse text-primary" />
                <p className="mt-4 font-serif text-xl text-foreground">Loading your wedding design…</p>
                <p className="mt-1 text-sm text-text-secondary">Your saved details will be ready in a moment.</p>
            </div>
        </div>
    );
}

return (
    <>
        <AnimatePresence>
            {isGenerating && <GenerationLoading />}
        </AnimatePresence>

        <div className="qw-builder-layout w-full max-w-7xl mx-auto grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start">
            <div className="qw-builder min-w-0 w-full lg:mt-16 bg-white/80 backdrop-blur-md rounded-2xl sm:rounded-3xl p-4 sm:p-8 soft-shadow border border-primary/10">
                <nav aria-label="Builder steps" className="qw-builder-steps mb-4 lg:mb-6">
                    <div className="lg:mb-3 flex items-baseline justify-between gap-2">
                        <h2 className="sr-only lg:not-sr-only lg:text-xl lg:font-serif lg:font-bold lg:text-foreground">{STEPS[currentStep].title}</h2>
                        <p className="hidden text-xs font-bold text-text-secondary lg:block">Step {currentStep + 1} of {STEPS.length}</p>
                    </div>
                    <select
                        aria-label="Jump to builder step"
                        value={currentStep}
                        onChange={(event) => setCurrentStep(Number(event.target.value))}
                        className="min-h-11 w-full rounded-xl border border-primary/20 bg-neutral px-3 py-2 text-base font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:hidden"
                    >
                        {STEPS.map((step, idx) => (
                            <option key={step.id} value={idx}>Step {idx + 1} of {STEPS.length} · {step.title}</option>
                        ))}
                    </select>
                    <ol className="hidden grid-cols-5 gap-2 lg:grid">
                        {STEPS.map((step, idx) => (
                            <li key={step.id} className="min-w-0">
                                <button
                                    type="button"
                                    onClick={() => setCurrentStep(idx)}
                                    aria-label={step.title}
                                    aria-current={idx === currentStep ? 'step' : undefined}
                                    className={`qw-builder-step flex w-full min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${idx === currentStep ? 'bg-primary/10 text-primary' : 'text-text-secondary hover:bg-neutral hover:text-primary'}`}
                                >
                                    <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${idx === currentStep ? 'bg-primary text-white' : idx < currentStep ? 'bg-secondary text-foreground' : 'border border-border bg-neutral'}`}>
                                        {idx < currentStep ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                                    </span>
                                    <span className="hidden max-w-full text-[10px] font-bold leading-tight sm:block">{step.title}</span>
                                </button>
                            </li>
                        ))}
                    </ol>
                    <div role="progressbar" aria-label="Builder progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={currentStep + 1} className="mt-3 h-1 overflow-hidden rounded-full bg-neutral">
                        <motion.div className="h-full bg-primary" animate={{ width: `${((currentStep + 1) / STEPS.length) * 100}%` }} transition={{ duration: 0.3 }} />
                    </div>
                </nav>

                {currentStep !== STEPS.length - 1 && (
                    <section aria-label="Your invitation launch plan" className="mb-5 rounded-2xl border border-primary/20 bg-primary/5 p-4">
                        <h3 className="font-serif text-lg font-bold">{editId ? 'Keep your invitation ready for guests' : 'Publish your first invitation'}</h3>
                        <p className="mt-1 text-sm text-text-secondary">Add your wedding details, choose a design, preview it, then review and publish.</p>
                        <p className="mt-2 text-sm font-semibold">{publishHealth.completedChecks} of {publishHealth.totalChecks} readiness checks complete</p>
                        {publishHealth.items[0] && <p className="mt-1 text-sm">Next up · {publishHealth.items[0].title}</p>}
                        <div className="mt-2 flex flex-wrap gap-2">
                            {publishHealth.items[0] && <button type="button" onClick={() => setCurrentStep(publishHealth.items[0].stepIndex)} className="min-h-11 rounded-lg bg-white px-3 text-sm font-bold text-primary">Complete next detail</button>}
                            <button type="button" onClick={() => setIsPreviewModalOpen(true)} className="min-h-11 rounded-lg bg-white px-3 text-sm font-bold text-primary lg:hidden">Preview my invitation</button>
                            <button type="button" onClick={() => setCurrentStep(STEPS.length - 1)} className="min-h-11 rounded-lg border border-primary/20 px-3 text-sm font-bold text-primary">Review publish checklist</button>
                        </div>
                    </section>
                )}

                {/* Undo/Redo Controls */}
                <div className="flex items-center justify-between mb-4 px-1">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={undo}
                            disabled={!canUndo}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-text-secondary hover:text-primary hover:bg-neutral disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="Undo (Ctrl+Z)"
                        >
                            <Undo2 className="w-4 h-4" />
                            <span className="hidden sm:inline">Undo</span>
                        </button>
                        <button
                            type="button"
                            onClick={redo}
                            disabled={!canRedo}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-text-secondary hover:text-primary hover:bg-neutral disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            title="Redo (Ctrl+Y or Ctrl+Shift+Z)"
                        >
                            <Redo2 className="w-4 h-4" />
                            <span className="hidden sm:inline">Redo</span>
                        </button>
                    </div>
                    <div className="text-[10px] text-text-secondary/50">
                        {canUndo && <span>Press Ctrl+Z to undo</span>}
                    </div>
                </div>

                {templateUseIntent && (
                    <p className="mb-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-foreground">
                        Starting a new wedding with <strong>{signatureName && signatureDesign?.id === templateUseIntent.style ? signatureName : templateUseIntent.name}</strong>. Your other websites and drafts are kept separately.
                    </p>
                )}
                <p role="status" className="mb-3 text-xs text-text-secondary">{draftStatus}</p>
                <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8">
                    {detectedDraft && !draftDismissed && (
                        <div className="rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/10 via-primary/5 to-amber-500/10 p-4 shadow-sm sm:p-5">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex items-start gap-3">
                                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-sm">
                                        <Sparkles className="h-5 w-5 animate-pulse" />
                                    </div>
                                    <div>
                                        <p className="text-xs font-black uppercase tracking-wider text-primary">Unsaved Draft Found</p>
                                        <p className="mt-0.5 text-sm font-medium text-foreground">
                                            An unsaved draft is available on this browser ({new Date(detectedDraft.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}).
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            restoreDraft(detectedDraft);
                                        }}
                                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-md shadow-primary/20 hover:bg-primary-hover"
                                    >
                                        Resume Draft
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (detectedDraft.legacyImport && typeof window !== 'undefined') window.localStorage.removeItem(BUILDER_DRAFT_STORAGE_KEY);
                                            setDetectedDraft(null);
                                            setDraftDismissed(true);
                                            if (scopeKey && !detectedDraft.legacyImport) void deleteBuilderDraft(scopeKey);
                                        }}
                                        className="min-h-[40px] rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold text-text-secondary hover:bg-neutral"
                                    >
                                        Discard
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                    {freeWebsiteLimitReached && (
                        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-primary">Account Pro required</p>
                                    <p className="mt-1 text-sm font-semibold text-foreground">
                                        Free accounts include 3 active wedding websites. Unlock Account Pro to create more.
                                    </p>
                                </div>
                                <UpgradeButton
                                    scope="account"
                                    plan="account_pro"
                                    label="Unlock Account Pro"
                                    className="w-full justify-center text-sm sm:w-auto"
                                />
                            </div>
                        </div>
                    )}

                    <AnimatePresence mode="wait">
                        <motion.div key={currentStep} data-builder-step={currentStep} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="min-h-[300px] min-w-0">
                            {renderStep()}
                        </motion.div>
                    </AnimatePresence>

                    {currentStep === STEPS.length - 1 && (
                        <>
                            {requiresProToPublish && selectedProTemplateLabel && (
                                <div className="mt-6 rounded-2xl border border-primary/25 bg-gradient-to-r from-primary/5 via-amber-50/60 to-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                    <div className="text-left">
                                        <p className="text-[11px] font-black uppercase tracking-wider text-primary">
                                            Pro Template · Free to Build &amp; Preview
                                        </p>
                                        <p className="mt-1 text-xs sm:text-sm text-foreground/85">
                                            You&apos;re using a <strong>{selectedProTemplateLabel}</strong> template. Upgrade to Pro when you click publish, or switch to a free template anytime without losing your details.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={switchToFreeTemplate}
                                        className="shrink-0 rounded-xl border border-border bg-white px-3.5 py-2 text-xs font-bold text-foreground hover:bg-neutral transition-colors"
                                    >
                                        Switch to Free Template
                                    </button>
                                </div>
                            )}
                            <PublishHealthPanel health={publishHealth} onGoToStep={setCurrentStep} />
                        </>
                    )}

                    {currentStep === 1 && (
                        <MarketplacePanel
                            presets={savedPresets}
                            onApplyPreset={applyPreset}
                            onDeletePreset={handleDeletePreset}
                            onSaveCurrent={handleSaveCurrentPreset}
                            onApplyBlock={applySectionBlock}
                        />
                    )}

                    <div className="qw-builder-actions sticky bottom-0 sm:relative bg-white/95 backdrop-blur-md sm:bg-transparent mt-6 py-3 sm:pb-0 border-t border-border z-20 flex flex-wrap justify-between items-center sm:pt-6 gap-2 sm:gap-4">
                        <button type="button" onClick={prevStep} aria-label="Previous step" className={`flex items-center gap-2 px-4 sm:px-6 py-2 sm:py-2 rounded-lg sm:rounded-xl text-primary font-bold text-sm sm:text-base min-h-[44px] min-w-[44px] ${currentStep === 0 ? 'opacity-0 pointer-events-none' : 'hover:bg-neutral transition-colors'}`}>
                            <ArrowLeft className="w-4 h-4 flex-shrink-0" /> <span className="hidden sm:inline">Back</span>
                        </button>
                        {editId && (
                            <button
                                type="button"
                                onClick={handleSaveChanges}
                                disabled={isSubmitting}
                                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-primary/25 bg-white px-4 py-2 text-sm font-bold text-primary shadow-sm transition-all hover:-translate-y-0.5 hover:bg-primary/10 disabled:translate-y-0 disabled:opacity-50 sm:rounded-xl sm:px-5"
                            >
                                <Save className="h-4 w-4 flex-shrink-0" />
                                <span className="hidden sm:inline">Save Changes</span>
                                <span className="sm:hidden">Save</span>
                            </button>
                        )}
                        <button type="submit" disabled={isSubmitting} className="bg-primary text-white px-6 sm:px-10 py-3 sm:py-4 rounded-lg sm:rounded-xl font-bold flex items-center gap-2 hover:bg-primary-hover shadow-lg shadow-primary/20 disabled:opacity-50 text-sm sm:text-base min-h-[44px] transition-all flex-1 sm:flex-none justify-center sm:justify-start">
                            {isSubmitting ? 'Processing...' : currentStep === STEPS.length - 1 ? <><span className="hidden sm:inline">{editId ? 'Update Invitation' : 'Create Invitation'}</span><span className="sm:hidden">Finish</span> <Send className="w-4 sm:w-5 h-4 sm:h-5 flex-shrink-0" /></> : <>Next <ArrowRight className="w-4 sm:w-5 h-4 sm:h-5 flex-shrink-0" /></>}
                        </button>
                    </div>
                </form>
            </div>

            {/* Desktop Preview */}
            {isDesktopPreview && (
                <div className="hidden lg:block min-w-0 w-full sticky top-3 h-[calc(100dvh-1.5rem)] max-h-[58rem]">
                    <LivePreview formData={formData} previews={previews} hasMonogramPro={hasMonogramPro} signatureControls={previewControls} signatureAction={signatureAction} signatureName={signatureName} announcementOnly={announcementOnly} />
                </div>
            )}

            {/* Mobile Preview Toggle & Modal */}
            <div className="lg:hidden">
                <button
                    type="button"
                    aria-label="Open mobile preview"
                    onClick={() => setIsPreviewModalOpen(true)}
                    className="fixed bottom-24 right-6 w-14 h-14 bg-white text-primary rounded-full shadow-2xl flex items-center justify-center z-50 border border-primary/20 animate-bounce-slow"
                >
                    <Smartphone className="w-6 h-6" />
                </button>

                <AnimatePresence>
                    {isPreviewModalOpen && (
                        <motion.div
                            initial={{ opacity: 0, y: '100%' }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: '100%' }}
                            className="fixed inset-0 z-[100] flex h-[100dvh] w-full flex-col bg-white"
                        >
                            <div className="flex shrink-0 items-center justify-between border-b border-border bg-white/95 px-4 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur-md">
                                <div className="min-w-0">
                                    <h3 className="text-sm font-bold leading-tight text-foreground">Live Preview</h3>
                                    <p className="text-[10px] uppercase tracking-widest text-text-secondary">Full Screen</p>
                                </div>
                                <button
                                    type="button"
                                    aria-label="Close mobile preview"
                                    onClick={() => setIsPreviewModalOpen(false)}
                                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-full bg-neutral px-3 text-xs font-semibold text-foreground transition hover:bg-border/60 active:scale-95"
                                >
                                    <X className="h-4 w-4" />
                                    <span>Close</span>
                                </button>
                            </div>
                            <div className="flex-1 min-h-0 w-full overflow-hidden bg-white">
                                <LivePreview formData={formData} previews={previews} isMobileView hasMonogramPro={hasMonogramPro} signatureControls={previewControls} signatureAction={signatureAction} announcementOnly={announcementOnly} />
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            <UpgradeModal
                feature="templates"
                isOpen={upgradeModal.isOpen}
                onClose={() => setUpgradeModal((prev) => ({ ...prev, isOpen: false }))}
                weddingId={editId || undefined}
                scope={upgradeModal.scope}
                title={upgradeModal.title}
                description={upgradeModal.description}
                featureHighlight={upgradeModal.featureHighlight}
                secondaryAction={upgradeModal.secondaryAction}
            />
        </div>
    </>
);
}
