'use client';

import { useEffect, type CSSProperties } from 'react';
import type { Wedding, WeddingPartyMember } from '@/types/wedding';
import { useSectionActions } from '@/context/SectionContext';
import { getSectionTitleStyle, getTemplateVisualProfile } from '@/lib/theme-engine';
import { motion } from 'framer-motion';
import SafeWeddingImage from './SafeWeddingImage';
import { SectionTemplateElement } from './SectionTemplateElement';
import TemplateFrame from '@/components/templates/TemplateFrame';
import { getTemplateDesignFamily, usesQuietSectionOrnaments } from '@/lib/template-design';
import { TEMPLATE_FINISH_ASSETS } from '@/lib/template-finish-assets';

interface WeddingPartySectionProps {
    members: WeddingPartyMember[];
    wedding: Wedding;
}

function getMemberInitials(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '♥';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function WeddingPartySection({ members, wedding }: WeddingPartySectionProps) {
    const { registerSection, unregisterSection } = useSectionActions();
    const visibleMembers = (members || []).filter((member) => member?.name?.trim());
    const shouldRender = Boolean(wedding && wedding.include_entourage_section !== false && visibleMembers.length > 0);

    useEffect(() => {
        if (shouldRender) registerSection('entourage', 'Wedding Party');
        return () => unregisterSection('entourage');
    }, [shouldRender, registerSection, unregisterSection]);

    if (!shouldRender) return null;

    const visual = getTemplateVisualProfile(wedding.template || 'classic', wedding.motif_color || '#D16C78', false, wedding.card_style);
    const titleStyle = getSectionTitleStyle(wedding, visual.headingClass);
    const motifColor = wedding.motif_color || '#D16C78';
    const invitationStyle = getEntourageInvitationStyle(visual, motifColor);
    const hasPhotos = visibleMembers.some((member) => Boolean(member.photo));
    const roleGroups = Array.from(new Set(visibleMembers.map((member) => member.role || 'Wedding Party')));

    if (hasPhotos) {
        return (
            <section data-wedding-section="entourage" id="entourage" className={`relative overflow-x-clip px-5 py-16 md:py-24 ${visual.sectionClass}`} style={visual.sectionStyle}>
                <SectionTemplateElement wedding={wedding} isDark={visual.isDark} placement="corner-top-right" />
                <div className="relative z-10 mx-auto max-w-5xl">
                    <div className="mb-12 text-center">
                        <div className="mb-4 flex items-center justify-center">
                            <span data-wedding-badge="true" className={visual.badgeStyleClass || `text-[11px] font-medium uppercase ${visual.eyebrowClass}`}>
                                The Wedding Party
                            </span>
                        </div>
                        <h2 className={`text-4xl md:text-5xl ${titleStyle.className}`} style={titleStyle.style}>Our Entourage</h2>
                        <SectionTemplateElement wedding={wedding} isDark={visual.isDark} placement="divider" className="mt-6" />
                    </div>
                    <div className="space-y-12">
                        {roleGroups.map((role) => (
                            <div key={role}>
                                <h3 className={`mb-7 text-center text-xs font-medium uppercase tracking-[0.26em] text-primary`}>{role}</h3>
                                <div className="flex flex-wrap justify-center gap-x-8 gap-y-10">
                                    {visibleMembers.filter((member) => (member.role || 'Wedding Party') === role).map((member, index) => (
                                        <div data-wedding-card="true" key={member.id || `${member.name}-${index}`} className={`w-[min(100%,15rem)] overflow-hidden p-4 text-center ${visual.cardClass}`}>
                                            {member.photo && (
                                                <SafeWeddingImage
                                                    src={member.photo}
                                                    alt={member.name}
                                                    fallbackText={getMemberInitials(member.name)}
                                                    loading="lazy"
                                                    decoding="async"
                                                    className={`mb-4 aspect-[4/5] w-full object-cover object-[50%_20%] ${
                                                        visual.isSharp ? 'rounded-none' : visual.isOrganic ? 'rounded-t-[6rem] rounded-b-lg' : 'rounded-xl'
                                                    }`}
                                                />
                                            )}
                                            <p className={`font-serif text-xl sm:text-2xl ${visual.isDark ? 'text-white' : 'text-[#352C2C]'}`}>{member.name}</p>
                                            {member.bio && <p className={`mt-2 text-sm leading-relaxed ${visual.bodyClass}`}>{member.bio}</p>}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>
        );
    }

    return (
        <section data-wedding-section="entourage" id="entourage" className={`relative px-4 py-16 sm:px-5 md:py-24 ${visual.sectionClass}`} style={visual.sectionStyle}>
            <div className={`pointer-events-none absolute inset-0 overflow-hidden ${invitationStyle.overlayClass}`}>
                <SectionTemplateElement wedding={wedding} isDark={visual.isDark} placement="corner-top-right" />
                <SectionTemplateElement wedding={wedding} isDark={visual.isDark} placement="corner-bottom-left" />
            </div>

            <div className="relative mx-auto max-w-5xl">
                <div data-wedding-card="true" className={`relative isolate mx-auto overflow-hidden px-5 py-14 text-center sm:px-10 md:px-14 md:py-16 ${invitationStyle.paperClass} wedding-family-card`} style={invitationStyle.paperStyle}>
                    {invitationStyle.paperTexture && (
                        <span aria-hidden="true" data-template-finish="entourageMaterial" className="pointer-events-none absolute inset-0 -z-10" style={{ backgroundImage: `url("${invitationStyle.paperTexture}")`, backgroundSize: '256px 256px', opacity: invitationStyle.textureOpacity }} />
                    )}
                    {(!wedding.card_style || wedding.card_style === 'default') && !usesQuietSectionOrnaments(wedding.template) && (
                        <TemplateFrame variant={getTemplateDesignFamily(wedding.template) === 'gilded' ? wedding.template === 'artdeco' ? 'deco' : 'gilded' : 'ink'} className="inset-3 opacity-40" />
                    )}
                    <div data-entourage-rule="true" className="pointer-events-none absolute inset-x-8 top-7 h-px opacity-70" style={{ background: invitationStyle.ruleGradient }} />
                    <div data-entourage-rule="true" className="pointer-events-none absolute inset-x-8 bottom-7 h-px opacity-70" style={{ background: invitationStyle.ruleGradient }} />

                    <div className="relative mx-auto mb-11 max-w-3xl">
                        <div className="mb-5 flex items-center justify-center gap-4">
                            <span className="h-px w-10 opacity-70" style={{ backgroundColor: motifColor }} />
                            <span data-wedding-badge="true" className={visual.badgeStyleClass || `text-[11px] font-medium uppercase tracking-[0.28em] ${visual.eyebrowClass}`}>
                                {visual.badgePrefix ? `${visual.badgePrefix}Entourage` : 'The Wedding Party'}
                            </span>
                            <span className="h-px w-10 opacity-70" style={{ backgroundColor: motifColor }} />
                        </div>
                        <h2 className={`text-4xl leading-tight md:text-6xl ${titleStyle.className}`} style={titleStyle.style}>Our Entourage</h2>
                        <p className={`mx-auto mt-5 max-w-xl text-sm leading-7 md:text-base ${invitationStyle.introClass}`}>
                            With grateful hearts, we honor the family and friends standing beside us on this day.
                        </p>
                        <SectionTemplateElement wedding={wedding} isDark={visual.isDark} motifColor={motifColor} placement="divider" className="mt-7" />
                    </div>

                    <div className={`relative mx-auto max-w-4xl space-y-10 ${invitationStyle.listFrameClass}`}>
                        {roleGroups.map((role) => {
                            const groupMembers = visibleMembers.filter((m) => (m.role || 'Wedding Party') === role);
                            return (
                                <div key={role} className="space-y-4">
                                    <h3 className={`text-center text-xs font-medium uppercase tracking-[0.26em] ${invitationStyle.roleClass}`}>
                                        {role}
                                    </h3>
                                    <div className={`grid gap-x-10 gap-y-3 ${groupMembers.length > 1 ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                                        {groupMembers.map((member, idx) => (
                                            <motion.div
                                                key={member.id || `${member.name}-${idx}`}
                                                initial={{ opacity: 0, y: 10 }}
                                                whileInView={{ opacity: 1, y: 0 }}
                                                viewport={{ once: true }}
                                                transition={{ delay: Math.min(idx * 0.03, 0.24) }}
                                                className={`border-b py-3 text-center last:border-b-0 ${invitationStyle.dividerClass}`}
                                            >
                                                <p className={`font-serif text-xl sm:text-2xl ${invitationStyle.nameClass}`}>{member.name}</p>
                                                {member.bio && (
                                                    <p className={`mt-1 font-serif text-sm italic ${invitationStyle.bioClass}`}>{member.bio}</p>
                                                )}
                                            </motion.div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className={`mx-auto mt-12 max-w-2xl text-center ${invitationStyle.footerClass}`}>
                        <span className="inline-block h-px w-12 align-middle opacity-50" style={{ backgroundColor: motifColor }} />
                        <span className="mx-4 align-middle text-[11px] font-medium uppercase tracking-[0.26em]">Thank you for being part of our story</span>
                        <span className="inline-block h-px w-12 align-middle opacity-50" style={{ backgroundColor: motifColor }} />
                    </div>
                </div>
            </div>
        </section>
    );
}

type EntourageInvitationStyle = {
    paperClass: string;
    paperStyle?: CSSProperties;
    paperTexture?: string;
    textureOpacity?: number;
    overlayClass: string;
    introClass: string;
    roleClass: string;
    nameClass: string;
    bioClass: string;
    listFrameClass: string;
    dividerClass: string;
    footerClass: string;
    ruleGradient: string;
};

function getEntourageInvitationStyle(visual: ReturnType<typeof getTemplateVisualProfile>, motifColor: string): EntourageInvitationStyle {

    if (visual.mood === 'dark') {
        return {
            paperClass: 'border border-primary/35 bg-black/30 text-white shadow-[0_30px_90px_rgba(0,0,0,0.42)] backdrop-blur-xl',
            paperTexture: TEMPLATE_FINISH_ASSETS.silk.src,
            textureOpacity: .06,
            overlayClass: 'opacity-80',
            introClass: 'text-white/72',
            roleClass: 'text-primary/85',
            nameClass: 'text-white',
            bioClass: 'text-white/62',
            listFrameClass: 'border-y border-primary/25 py-4',
            dividerClass: 'border-white/14',
            footerClass: 'text-white/55',
            ruleGradient: `linear-gradient(90deg, transparent, ${motifColor}99, transparent)`,
        };
    }

    if (visual.mood === 'editorial') {
        return {
            paperClass: 'rounded-none border-y border-black/15 bg-white text-neutral-950 shadow-none',
            paperStyle: { backgroundImage: `linear-gradient(180deg, #ffffff 0%, ${motifColor}08 100%)` },
            paperTexture: TEMPLATE_FINISH_ASSETS.grid.src,
            textureOpacity: .035,
            overlayClass: 'opacity-60',
            introClass: 'text-neutral-600',
            roleClass: 'text-neutral-500',
            nameClass: 'text-neutral-950',
            bioClass: 'text-neutral-500',
            listFrameClass: 'border-y border-black/10 py-3',
            dividerClass: 'border-black/10',
            footerClass: 'text-neutral-500',
            ruleGradient: 'linear-gradient(90deg, transparent, rgba(0,0,0,0.28), transparent)',
        };
    }

    if (visual.mood === 'cinematic') {
        return {
            paperClass: 'rounded-none border border-white/15 bg-[#101010]/82 text-white shadow-[0_30px_100px_rgba(0,0,0,0.45)]',
            paperTexture: TEMPLATE_FINISH_ASSETS.filmGrain.src,
            textureOpacity: .09,
            overlayClass: 'opacity-70',
            introClass: 'text-white/70',
            roleClass: 'text-primary/90',
            nameClass: 'text-white',
            bioClass: 'text-white/58',
            listFrameClass: 'border-y border-white/15 py-4',
            dividerClass: 'border-white/12',
            footerClass: 'text-white/55',
            ruleGradient: `linear-gradient(90deg, transparent, ${motifColor}88, transparent)`,
        };
    }

    if (visual.isOrganic) {
        return {
            paperClass: 'rounded-[2.5rem] border border-primary/18 bg-white/76 text-[#3f3734] shadow-[0_28px_80px_rgba(80,55,45,0.10)] backdrop-blur-sm',
            paperStyle: { backgroundImage: `radial-gradient(circle at 12% 12%, ${motifColor}14, transparent 28%), radial-gradient(circle at 88% 8%, ${motifColor}10, transparent 26%), linear-gradient(180deg, rgba(255,255,255,0.92), rgba(255,250,246,0.86))` },
            overlayClass: 'opacity-75',
            introClass: 'text-[#6b5d59]',
            roleClass: 'text-primary',
            nameClass: 'text-[#403837]',
            bioClass: 'text-[#7c6d69]',
            listFrameClass: 'py-2',
            dividerClass: 'border-primary/12',
            footerClass: 'text-[#7c6d69]',
            ruleGradient: `linear-gradient(90deg, transparent, ${motifColor}66, transparent)`,
        };
    }

    if (visual.isVintage) {
        return {
            paperClass: 'border border-[#8f7766]/25 bg-[#fff8ed] text-[#483a31] shadow-[0_24px_70px_rgba(90,65,45,0.12)]',
            paperStyle: { backgroundImage: `linear-gradient(180deg, rgba(255,255,255,0.52), rgba(255,248,237,0.94)), radial-gradient(circle at 18% 12%, ${motifColor}18, transparent 32%)` },
            overlayClass: 'opacity-70',
            introClass: 'text-[#7a695d]',
            roleClass: 'text-[#8f6a45]',
            nameClass: 'text-[#483a31]',
            bioClass: 'text-[#826f63]',
            listFrameClass: 'border-y border-[#8f7766]/20 py-4',
            dividerClass: 'border-[#8f7766]/18',
            footerClass: 'text-[#826f63]',
            ruleGradient: 'linear-gradient(90deg, transparent, rgba(143,119,102,0.45), transparent)',
        };
    }

    return {
        paperClass: 'rounded-[2rem] border border-primary/16 bg-white/82 text-[#4A4444] shadow-[0_28px_80px_rgba(80,55,50,0.10)] backdrop-blur-sm',
        paperStyle: { backgroundImage: `radial-gradient(circle at 50% 0%, ${motifColor}12, transparent 34%), linear-gradient(180deg, rgba(255,255,255,0.96), rgba(255,250,248,0.9))` },
        overlayClass: 'opacity-70',
        introClass: 'text-[#736866]',
        roleClass: 'text-primary',
        nameClass: 'text-[#4A4444]',
        bioClass: 'text-[#81716e]',
        listFrameClass: 'py-2',
        dividerClass: 'border-primary/12',
        footerClass: 'text-[#81716e]',
        ruleGradient: `linear-gradient(90deg, transparent, ${motifColor}66, transparent)`,
    };
}
