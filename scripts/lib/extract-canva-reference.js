// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Read as a browser extraction function by capture-pixaro-canva.mjs.
async function extractReference() {
    const animationRecords = new WeakMap();
    for (const section of document.querySelectorAll('section')) {
        section.scrollIntoView({ block: 'center', behavior: 'instant' });
        await new Promise(resolve => setTimeout(resolve, 220));
        for (const animation of section.getAnimations({ subtree: true })) {
            const timing = animation.effect.getTiming();
            if (Number.isFinite(timing.iterations) && timing.duration > 0 && timing.duration < 6000) {
                const target = animation.effect.target;
                animationRecords.set(target, { timing, keyframes: animation.effect.getKeyframes() });
                try { animation.finish(); } catch {}
            }
        }
    }
    await document.fonts.ready;
    await Promise.all([...document.images].map(image => Promise.race([image.decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, 3000))])));
    const round = n => Math.round(n * 1000) / 1000;
    const rect = element => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const ancestors = element => { const nodes = []; for (let node = element; node && node.tagName !== 'SECTION'; node = node.parentElement) nodes.push(node); return nodes; };
    const geometry = element => {
        const box = rect(element); let scale = 1, matrix = new DOMMatrix();
        for (const node of ancestors(element)) {
            const transform = getComputedStyle(node).transform;
            if (transform !== 'none') { const current = new DOMMatrix(transform); scale *= Math.hypot(current.a, current.b); matrix = current.multiply(matrix); }
        }
        const w = (element.offsetWidth || element.clientWidth || box.w) * scale;
        const h = (element.offsetHeight || element.clientHeight || box.h) * scale;
        return { x: round(box.x + box.w / 2 - w / 2), y: round(box.y + box.h / 2 - h / 2), w: round(w), h: round(h), rotate: round(Math.atan2(matrix.b, matrix.a) * 180 / Math.PI), flipY: matrix.a * matrix.d - matrix.b * matrix.c < 0, scale };
    };
    const faces = [];
    const readRules = rules => { for (const rule of rules) { if (rule.type === CSSRule.FONT_FACE_RULE) faces.push({ family: rule.style.fontFamily, src: rule.style.src, weight: rule.style.fontWeight, style: rule.style.fontStyle }); if (rule.cssRules) readRules(rule.cssRules); } };
    for (const sheet of document.styleSheets) try { readRules(sheet.cssRules); } catch {}
    await new Promise(resolve => setTimeout(resolve, 900));
    const sections = [];
    for (const section of document.querySelectorAll('section')) {
        section.scrollIntoView({block: 'center', behavior: 'instant'});
        await new Promise(resolve => setTimeout(resolve, 2200));
        for (const animation of section.getAnimations({subtree: true})) {
            const timing = animation.effect.getTiming();
            if (Number.isFinite(timing.iterations) && timing.duration > 0 && timing.duration < 6000) {
                animationRecords.set(animation.effect.target, {timing, keyframes: animation.effect.getKeyframes()});
                try { animation.finish(); } catch {}
            }
        }
        const sectionBox = rect(section);
        if (!sectionBox.w || !sectionBox.h) continue;
        const layers = [];
        for (const element of section.querySelectorAll('div,img,p,svg')) {
            const tag = element.tagName.toLowerCase();
            if (tag === 'svg' ? element.parentElement.closest('svg') : element.closest('svg')) continue;
            const style = getComputedStyle(element), box = rect(element), lineage = ancestors(element);
            if (!box.w || !box.h || style.visibility === 'hidden' || lineage.some(node => getComputedStyle(node).opacity === '0')) continue;
            if (tag === 'div' && (style.backgroundColor === 'rgba(0, 0, 0, 0)' || style.backgroundColor === 'transparent') && !(parseFloat(style.borderTopWidth) > 0)) continue;
            const g = geometry(element);
            const layer = { kind: tag === 'p' ? 'text' : 'image', x: round(g.x - sectionBox.x), y: round(g.y - sectionBox.y), w: g.w, h: g.h, rotate: g.rotate, flipY: g.flipY, opacity: lineage.reduce((opacity, node) => opacity * Number(getComputedStyle(node).opacity), 1) };
            const link = element.closest('a'); if (link) layer.href = link.href;
            const recorded = lineage.map(node => animationRecords.get(node)).find(Boolean);
            if (recorded) layer.animation = recorded;
            if (tag === 'p') {
                const textNode = element.querySelector('span,a') || element, textStyle = getComputedStyle(textNode);
                layer.text = element.innerText.trim(); layer.leadingLines = (element.innerText.match(/^\n+/)?.[0] || "").length; if (!layer.text) continue;
                layer.font = style.fontFamily; layer.fontSize = round(parseFloat(textStyle.fontSize) * g.scale);
                layer.lineHeight = round((parseFloat(style.lineHeight) || parseFloat(textStyle.fontSize) * 1.3) * g.scale);
                layer.color = textStyle.color; layer.weight = textStyle.fontWeight; layer.fontStyle = textStyle.fontStyle;
                layer.align = style.textAlign; layer.letterSpacing = style.letterSpacing === 'normal' ? 0 : round(parseFloat(style.letterSpacing) * g.scale);
                layer.textTransform = style.textTransform;
            } else if (tag === 'div') {
                const width = element.offsetWidth, height = element.offsetHeight;
                const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
                const clipId = style.clipPath.match(/#([^"')]+)/)?.[1];
                const clip = clipId ? document.getElementById(clipId) : null;
                const defs = clip ? '<defs>' + new XMLSerializer().serializeToString(clip) + '</defs>' : '';
                const border = parseFloat(style.borderTopWidth) || 0;
                const radius = parseFloat(style.borderTopLeftRadius) || 0;
                layer.paint = true;
                layer.svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${defs}<rect x="${border/2}" y="${border/2}" width="${Math.max(0,width-border)}" height="${Math.max(0,height-border)}" rx="${radius}" fill="${escape(style.backgroundColor)}" stroke="${escape(style.borderTopColor)}" stroke-width="${border}"${clip ? ` clip-path="url(#${clipId})"` : ''}/></svg>`;
                if(style.backgroundImage !== 'none' || style.boxShadow !== 'none') layer.unhandledPaint = {backgroundImage:style.backgroundImage,boxShadow:style.boxShadow};
            } else if (tag === 'img') {
                layer.source = element.currentSrc; layer.naturalWidth = element.naturalWidth; layer.naturalHeight = element.naturalHeight;
                const clip = lineage.find(node => node !== element && ['hidden', 'clip'].includes(getComputedStyle(node).overflow));
                if (clip) { const c = rect(clip); layer.clip = { x: round(c.x - sectionBox.x), y: round(c.y - sectionBox.y), w: round(c.w), h: round(c.h), radius: getComputedStyle(clip).borderRadius }; }
            } else {
                const clone = element.cloneNode(true), copies = [clone, ...clone.querySelectorAll('*')], originals = [element, ...element.querySelectorAll('*')];
                copies.forEach((node, index) => {
                    node.removeAttribute('class');
                    if (['path','rect','circle','ellipse','polygon','polyline','line','text'].includes(node.tagName)) {
                        const s = getComputedStyle(originals[index]);
                        for (const key of ['fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','opacity']) node.setAttribute(key, s.getPropertyValue(key));
                    }
                });
                clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
                layer.svg = new XMLSerializer().serializeToString(clone);
            }
            layers.push(layer);
        }
        sections.push({ id: section.id, width: round(sectionBox.w), height: round(sectionBox.h), background: getComputedStyle(section).backgroundColor, layers });
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    const blobs = {};
    for (const source of new Set(sections.flatMap(section => section.layers.map(layer => layer.source).filter(source => source?.startsWith('blob:'))))) {
        const blob = await (await fetch(source)).blob();
        const data = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.readAsDataURL(blob); });
        blobs[source] = { mime: blob.type, data };
    }
    const fontDefinitions = [];
    const visit = value => {
        if (!value || typeof value !== 'object') return;
        if (typeof value.A === 'string' && value.A.startsWith('YA') && Array.isArray(value.D)) {
            for (const variant of value.D) {
                const file = variant.files?.find(file => file.format === 'WOFF2') || variant.files?.[0];
                if (file) fontDefinitions.push({family: value.A + '_' + value.B, name: value.C, style: variant.style, url: new URL(location.pathname.replace(/\/$/, '') + '/' + file.url, location.origin).href});
            }
        }
        for (const child of Object.values(value)) if (child && typeof child === 'object') visit(child);
    };
    visit(window.__qwBootstrap || window.bootstrap);
    window.__qwReference = JSON.stringify({ blobs, fontDefinitions, url: location.href, title: document.title, width: innerWidth, height: document.documentElement.scrollHeight, faces, sections, links: [...document.querySelectorAll('a')].map(a => ({ href: a.href, text: a.textContent.trim().slice(0, 120) })) });
    return { bytes: window.__qwReference.length, sections: sections.length, layers: sections.map(s => s.layers.length) };
}
