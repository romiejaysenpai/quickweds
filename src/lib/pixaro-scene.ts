export type PixaroNode = string | {
  tag: string; uid: number; className: string; attrs: Record<string, string>; style: Record<string, string>;
  children: PixaroNode[]; section?: string; slot?: string; action?: string; binding?: string;
  photo?: 'couple' | 'gallery' | 'venue'; index?: number; portraitFrame?: boolean;
  repeat?: 'timeline' | 'menu' | 'story' | 'stay'; row?: string;
};
export type PixaroScene = {
  version: 1; slug: string; family: string; format: 'invitation' | 'save-the-date'; css: string;
  variants: Record<'desktop' | 'mobile', { closed: PixaroNode; open: PixaroNode }>;
};
