import styles from './InvitationsStudioTemplate.module.css';

const frameEvents = new WeakMap<Document, boolean>();

// WebKit suppresses listeners on nodes owned by a script-free document,
// including listeners installed from the parent. Test the actual document.
export function supportsStudioEvents(doc: Document) {
  if (!frameEvents.has(doc)) {
    const probe = doc.createElement('span');
    let handled = false;
    probe.addEventListener('studio-probe', () => { handled = true; }, { once: true });
    probe.dispatchEvent(new Event('studio-probe'));
    frameEvents.set(doc, handled);
  }
  return frameEvents.get(doc);
}

// The frame is sized to its full content and never scrolls independently.
// Mirror only its controls, keeping all navigation in the same parent handler.
export function mirrorStudioActions(doc: Document, frame: HTMLIFrameElement, activate: (target: HTMLElement) => void) {
  const layer = document.createElement('div');
  layer.className = styles.actionLayer;
  const controls = [...doc.querySelectorAll<HTMLElement>('[data-action]')]
    .filter(target => !target.matches(':disabled') && !target.closest('[aria-hidden="true"]'))
    .map(target => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.studioAction = target.dataset.action;
      button.setAttribute('aria-label', target.getAttribute('aria-label') || target.textContent?.trim() || 'Invitation action');
      const tabIndex = target.getAttribute('tabindex');
      const hidden = target.getAttribute('aria-hidden');
      // The front photograph is a second pointer target for Next. Keep only
      // the labeled side control in the tab order, as in the original scene.
      if (target.tabIndex < 0) {
        button.tabIndex = -1;
        button.setAttribute('aria-hidden', 'true');
      }
      target.tabIndex = -1;
      target.setAttribute('aria-hidden', 'true');
      button.addEventListener('click', event => {
        if (event.detail) {
          // Stacked photographs partially cover one another. Resolve the
          // actual touched control, never an obscured card underneath it.
          const bounds = frame.getBoundingClientRect();
          const hit = doc.elementFromPoint(event.clientX - bounds.left, event.clientY - bounds.top)
            ?.closest<HTMLElement>('[data-action]');
          if (!hit || !controls.some(control => control.target === hit)) return;
          activate(hit);
        } else activate(target);
        schedule();
      });
      layer.appendChild(button);
      return { target, button, tabIndex, hidden };
    });
  frame.after(layer);

  let pending = 0;
  let disposed = false;
  let followUntil = 0;
  function measure() {
    pending = 0;
    const width = frame.clientWidth, height = frame.clientHeight;
    for (const { target, button } of controls) {
      const rect = target.getBoundingClientRect();
      const left = Math.max(0, rect.left), top = Math.max(0, rect.top);
      const right = Math.min(width, rect.right), bottom = Math.min(height, rect.bottom);
      button.hidden = right <= left || bottom <= top ||
        !target.contains(doc.elementFromPoint((left + right) / 2, (top + bottom) / 2));
      if (button.hidden) continue;
      button.style.left = left + 'px';
      button.style.top = top + 'px';
      button.style.width = right - left + 'px';
      button.style.height = bottom - top + 'px';
      button.ariaCurrent = target.ariaCurrent;
    }
    // Follow the brief chapter reveal and changing carousel dot widths.
    if (performance.now() < followUntil && doc.getAnimations().some(animation =>
      animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().endTime))) {
      pending = window.requestAnimationFrame(measure);
    }
  }
  function schedule() {
    if (disposed) return;
    followUntil = performance.now() + 800;
    if (!pending) pending = window.requestAnimationFrame(measure);
  }
  const observer = new ResizeObserver(schedule);
  observer.observe(doc.body);
  observer.observe(frame);
  for (const { target } of controls) observer.observe(target);
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  void doc.fonts.ready.then(schedule);
  measure();
  return () => {
    disposed = true;
    window.cancelAnimationFrame(pending);
    observer.disconnect();
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    layer.remove();
    for (const { target, tabIndex, hidden } of controls) {
      if (tabIndex === null) target.removeAttribute('tabindex');
      else target.setAttribute('tabindex', tabIndex);
      if (hidden === null) target.removeAttribute('aria-hidden');
      else target.setAttribute('aria-hidden', hidden);
    }
  };
}
