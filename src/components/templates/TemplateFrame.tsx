import type { CSSProperties } from 'react';
import { TEMPLATE_FINISH_ASSETS } from '@/lib/template-finish-assets';

type FrameVariant = 'gilded' | 'deco' | 'ink';
const frames = { gilded: 'gildedFrame', deco: 'decoFrame', ink: 'inkFrame' } as const;

/** Nine-slice artwork keeps corner details intact as the invitation changes size. */
export default function TemplateFrame({ variant = 'ink', className = '', style }: { variant?: FrameVariant; className?: string; style?: CSSProperties }) {
    const asset = TEMPLATE_FINISH_ASSETS[frames[variant]];
    return <span aria-hidden="true" data-template-frame={variant} className={`pointer-events-none absolute block select-none ${className}`} style={{
        border: '18px solid transparent',
        borderImageSource: `url("${asset.src}")`,
        borderImageSlice: 144,
        borderImageWidth: '18px',
        borderImageRepeat: 'stretch',
        ...style,
    }} />;
}
