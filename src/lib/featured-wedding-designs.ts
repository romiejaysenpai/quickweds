import { CANVA_WEDDING_DESIGNS } from './canva-wedding-designs';

const featuredDesignIds = ['old-money-burgundy', 'flora-burgundy', 'dora', 'ambra'] as const;

export const featuredWeddingDesigns = featuredDesignIds.map(
    id => CANVA_WEDDING_DESIGNS.find(design => design.id === id)!,
);

export const catalogWeddingDesigns = [
    ...featuredWeddingDesigns,
    ...CANVA_WEDDING_DESIGNS.filter(design => !featuredWeddingDesigns.includes(design)),
];
