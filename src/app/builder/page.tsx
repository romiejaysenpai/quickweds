import BuilderForm from '@/components/BuilderForm';
import WeddingFontProvider from '@/components/WeddingFontProvider';
import Link from 'next/link';
import { Suspense } from 'react';

export default function BuilderPage() {
    return (
        <WeddingFontProvider>
        <div className="qw-builder-page mobile-safe-screen mobile-safe-bottom py-4 sm:py-10 lg:py-3 flex flex-col items-center bg-neutral">
            <div className="text-center mb-5 sm:mb-8 animate-in fade-in slide-in-from-top-4 duration-1000 px-2 sm:px-6 lg:relative lg:mb-0 lg:w-full lg:max-w-7xl lg:px-0">
                <div className="lg:absolute lg:inset-x-0 lg:top-0 lg:flex lg:w-[calc(60%-1.2rem)] lg:items-center lg:justify-center lg:gap-4">
                    <div className="flex justify-center mb-4 sm:mb-6 lg:mb-0 lg:shrink-0">
                        <Link href="/">
                            <img src="/logo.png" alt="QuickWeds Logo" className="h-16 sm:h-24 lg:h-13 w-auto object-contain hover:scale-105 transition-transform" />
                        </Link>
                    </div>
                    <p className="text-sm sm:text-lg lg:text-base text-text-secondary max-w-md mx-auto lg:mx-0 italic font-serif">
                        Tell us about your special day and we&apos;ll handle the rest.
                    </p>
                </div>
            </div>
            <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>}>
                <BuilderForm />
            </Suspense>
        </div>
        </WeddingFontProvider>
    );
}
