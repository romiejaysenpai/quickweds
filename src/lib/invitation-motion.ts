import type { CanvaMotionSpec } from './canva-scene';

type MotionEntry = { element: HTMLElement; motion: CanvaMotionSpec };

/** Own only these entrance animations; published content stays visible without JS. */
export function observeInvitationMotion(entries: MotionEntry[]) {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches || !entries.length || !('IntersectionObserver' in window)) return () => {};
    const animations = new Map<HTMLElement, Animation>();
    const observer = new IntersectionObserver(records => {
        for (const record of records) {
            if (!record.isIntersecting) continue;
            animations.get(record.target as HTMLElement)?.play();
            observer.unobserve(record.target);
        }
    }, { threshold: 0 });
    for (const { element, motion } of entries) {
        if (!element.animate || element.closest('[hidden]') || element.contains(document.activeElement)) continue;
        const animation = element.animate(motion.keyframes, {
            duration: motion.duration, delay: motion.delay,
            fill: 'backwards', easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        });
        animation.id = 'invitation-reveal';
        // Prepare offscreen entrances before observing, avoiding a visible flash.
        animation.pause();
        animations.set(element, animation);
        observer.observe(element);
    }
    const cancel = () => {
        observer.disconnect();
        animations.forEach(animation => animation.cancel());
        animations.clear();
    };
    const preferenceChanged = () => { if (preference.matches) cancel(); };
    // Keyboard and hash navigation must never focus an invisible control.
    const focused = (event: FocusEvent) => {
        if (!(event.target instanceof Node)) return;
        for (const [element, animation] of animations) {
            if (element.contains(event.target)) {
                animation.cancel();
                observer.unobserve(element);
                animations.delete(element);
            }
        }
    };
    preference.addEventListener('change', preferenceChanged);
    document.addEventListener('focusin', focused);
    return () => {
        cancel();
        preference.removeEventListener('change', preferenceChanged);
        document.removeEventListener('focusin', focused);
    };
}

/** Reveal composed sections together so their frames, text and controls stay aligned. */
export function observeInvitationSections(root: HTMLElement, selector: string) {
    const elements = Array.from(root.querySelectorAll<HTMLElement>(selector));
    return observeInvitationMotion(elements.filter(element =>
        !elements.some(parent => parent !== element && parent.contains(element))
    ).map((element, index) => {
        const style = getComputedStyle(element);
        const transform = style.transform === 'none' ? '' : ` ${style.transform}`;
        return { element, motion: {
            duration: 700, delay: (index % 3) * 50,
            keyframes: [
                { opacity: 0, transform: `translateY(18px)${transform}` },
                { opacity: Number(style.opacity), transform: `translateY(0px)${transform}` },
            ],
        } };
    }));
}
