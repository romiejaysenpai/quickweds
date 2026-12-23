import { STUDIO_REVISION, STUDIO_ROOT } from './InvitationsStudioScene';

export function prepareStudioStyles(doc: Document) {
  // A failed stylesheet can expose an empty sheet. Peony intentionally has
  // no design overrides and uses the common rules alone.
  const links = [...doc.querySelectorAll<HTMLLinkElement>('head link[rel="stylesheet"]')];
  const emptyTheme = STUDIO_ROOT + 'istudio-peony.css' + STUDIO_REVISION;
  if (links.length !== 2 || links.some(link => !link.sheet ||
    (!link.sheet.cssRules.length && link.getAttribute('href') !== emptyTheme))) {
    throw Error('Invitation stylesheet unavailable');
  }
  // A long iframe's viewport is the entire invitation. Keep the original cover
  // proportions by resolving viewport units against the parent page instead.
  // Use CSSOM declarations so escaped utility selectors are never rewritten.
  function freezeRules(rules: CSSRuleList) {
    for (const rule of rules) {
      // The cover fallback was designed for a single screen. Keep the paper
      // and ink of each following chapter when the couple supplies no photos.
      if ('selectorText' in rule && typeof rule.selectorText === 'string' &&
        rule.selectorText.startsWith('html[data-no-photo] :is(section,')) {
        rule.selectorText = 'html[data-no-photo]:not([data-flow]) :is(section,.t044,.t045),' +
          'html[data-no-photo][data-flow] :is([data-chapter="hero"], .t045, .t039 [data-chapter="countdown"])';
      }
      if ('style' in rule) freezeUnits((rule as CSSStyleRule).style);
      if ('cssRules' in rule) freezeRules((rule as CSSGroupingRule).cssRules);
    }
  }
  for (const sheet of doc.styleSheets) freezeRules(sheet.cssRules);
}

// In a script-free frame WebKit forces a native play button over even muted,
// playing videos. Its CSS canvas can display the decoded frames without the
// player UI. Other engines keep their native video path.
export function presentStudioFilm(video: HTMLVideoElement, index: number) {
  const doc = video.ownerDocument as Document & {
    getCSSCanvasContext?: (type: '2d', name: string, width: number, height: number) => CanvasRenderingContext2D | null;
  };
  if (!doc.getCSSCanvasContext || !video.requestVideoFrameCallback) return;
  const name = 'qw-film-' + index;
  const still = doc.createElement('img');
  still.alt = '';
  still.className = video.className;
  still.style.cssText = video.style.cssText;
  still.style.pointerEvents = 'none';
  if (video.poster) still.src = video.poster;
  video.before(still);
  video.hidden = true;

  let context: CanvasRenderingContext2D | null = null;
  function draw() {
    if (!context) {
      still.width = video.videoWidth;
      still.height = video.videoHeight;
      context = doc.getCSSCanvasContext!('2d', name, video.videoWidth, video.videoHeight);
      if (!context) {
        still.remove();
        video.hidden = false;
        return;
      }
      const fit = getComputedStyle(still).objectFit === 'contain' ? 'contain' : 'cover';
      still.style.background = `center / ${fit} no-repeat -webkit-canvas(${name})`;
      still.removeAttribute('src');
    }
    context.drawImage(video, 0, 0);
    callback = video.requestVideoFrameCallback(draw);
  }
  let callback = video.requestVideoFrameCallback(draw);
  return () => {
    video.cancelVideoFrameCallback(callback);
    still.remove();
    video.hidden = false;
  };
}

function followTimeline(doc: Document, frame: HTMLIFrameElement) {
  const markers = [...doc.querySelectorAll<HTMLElement>('[data-track-scroll]')].map(marker => {
    const track = marker.parentElement!;
    const path = track.querySelector<SVGPathElement>(':scope > svg > path');
    return { marker, track, path, length: path?.getTotalLength() || 0 };
  });
  if (!markers.length) return;
  let pending = 0;
  function move() {
    pending = 0;
    const middle = window.innerHeight / 2 - frame.getBoundingClientRect().top;
    for (const { marker, track, path, length } of markers) {
      const rect = track.getBoundingClientRect();
      if (!rect.height) continue;
      const progress = Math.min(1, Math.max(0, (middle - rect.top) / rect.height));
      if (path && length) {
        const point = path.getPointAtLength(progress * length);
        const box = path.ownerSVGElement!.viewBox.baseVal;
        if (!box.width || !box.height) continue;
        marker.style.transform = `translate(${point.x * rect.width / box.width}px, ${point.y * rect.height / box.height}px)`;
      } else {
        marker.style.top = progress * Math.max(0, rect.height - marker.offsetHeight) + 'px';
      }
    }
  }
  function schedule() {
    if (!pending) pending = window.requestAnimationFrame(move);
  }
  window.addEventListener('scroll', schedule, { passive: true });
  const observer = new ResizeObserver(schedule);
  observer.observe(doc.body);
  schedule();
  return () => {
    window.removeEventListener('scroll', schedule);
    window.cancelAnimationFrame(pending);
    observer.disconnect();
  };
}

function freezeUnits(style: CSSStyleDeclaration) {
  if (!/\d[lsd]?vh\b/i.test(style.cssText)) return;
  for (const key of Array.from(style)) {
    const value = style.getPropertyValue(key);
    const fixed = value.replace(/(-?(?:\d+\.)?\d+)[lsd]?vh\b/gi, 'calc($1 * var(--qw-vh, 1svh))');
    if (fixed !== value) style.setProperty(key, fixed, style.getPropertyPriority(key));
  }
}

// The guest scrolls the QuickWeds page, including across sandbox boundaries.
// Measure the body's intrinsic box, never scrollHeight (which includes the iframe height).
export function observeStudioLayout(doc: Document, frame: HTMLIFrameElement, closing: boolean, reduced: boolean, sampleAttire?: HTMLElement | null) {
  for (const node of doc.querySelectorAll<HTMLElement>('[style]')) freezeUnits(node.style);
  doc.documentElement.dataset.flow = closing ? 'closing' : 'open';
  const host = frame.parentElement!;
  const slot = sampleAttire && doc.querySelector<HTMLElement>('[data-studio-attire-slot]');
  let pending = 0;
  let height = 0;
  function measure() {
    pending = 0;
    // Keep React, its styles and event handling outside the script-free frame.
    // The slot preserves the original order as images and local fonts settle.
    if (slot && sampleAttire) {
      const rect = slot.getBoundingClientRect();
      sampleAttire.style.left = rect.left + 'px';
      sampleAttire.style.top = rect.top + 'px';
      sampleAttire.style.width = rect.width + 'px';
      slot.style.height = Math.ceil(sampleAttire.getBoundingClientRect().height) + 'px';
    }
    const size = Math.max(closing ? 0 : height, Math.ceil(doc.body.getBoundingClientRect().height));
    const next = size + 'px';
    if (host.style.height !== next) host.style.height = next;
  }
  function resize() {
    height = Math.round(window.visualViewport?.height || window.innerHeight);
    doc.documentElement.style.setProperty('--qw-vh', height / 100 + 'px');
    measure();
  }
  const observer = new ResizeObserver(() => {
    if (!pending) pending = window.requestAnimationFrame(measure);
  });
  observer.observe(doc.body);
  if (slot && sampleAttire) {
    observer.observe(slot);
    observer.observe(sampleAttire);
  }
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  resize();
  const stopTracking = reduced ? undefined : followTimeline(doc, frame);
  const reveal = !reduced && new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !reveal) continue;
      reveal.unobserve(target);
      target.animate([{ opacity: .2, translate: '0 18px' }, { opacity: 1, translate: '0 0' }],
        { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  });
  if (reveal) doc.querySelectorAll('[data-qw-reveal="true"]').forEach(el => reveal.observe(el));
  return () => {
    stopTracking?.();
    observer.disconnect();
    if (reveal) reveal.disconnect();
    window.removeEventListener('resize', resize);
    window.visualViewport?.removeEventListener('resize', resize);
    window.cancelAnimationFrame(pending);
    delete doc.documentElement.dataset.flow;
    doc.documentElement.style.removeProperty('--qw-vh');
    host.style.removeProperty('height');
  };
}

export function runStudioCountdown(doc: Document, date: Date | null) {
  const counters = [...doc.querySelectorAll<HTMLElement>('[data-count]')];
  if (!date || !counters.length) return;
  const digits = counters.every(el => el.dataset.count === 'days') ? 1 : 2;
  const target = date.getTime();
  let timer: number | undefined;
  function tick() {
    const seconds = Math.max(0, Math.floor((target - Date.now()) / 1000));
    const parts: Record<string, number> = {
      days: Math.floor(seconds / 86400), hours: Math.floor(seconds / 3600) % 24,
      minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60,
    };
    for (const el of counters) {
      const unit = el.dataset.count || '';
      if (Object.hasOwn(parts, unit)) el.textContent = String(parts[unit]).padStart(digits, '0');
    }
    if (seconds > 0) timer = window.setTimeout(tick, 1000);
  }
  tick();
  return () => window.clearTimeout(timer);
}
