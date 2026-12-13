# Editorial mobile performance baseline

Measured nine production previews locally with Chrome, a 390 × 844 viewport, 4× CPU slowdown, 150 ms network latency and 1.6 Mbps download. One sample per design. This is a diagnostic baseline. It does not establish production performance or a before/after gain. Other local verification work overlapped portions of sampling.

| Design | Observed LCP ms | Long tasks | Animation frame gaps over 50 ms |
| --- | ---: | ---: | ---: |
| Como Noir | 4916 | 2 | 0 |
| Siena Script | 5268 | 2 | 0 |
| Cedar Verse | 1812 | 2 | 0 |
| Crimson Seal | 1816 | 1 | 0 |
| Sorrento Sun | 5168 | 2 | 0 |
| Cotswold Manor | 5128 | 1 | 0 |
| Travertine | 1516 | 0 | 0 |
| Garnet Suite | 396 | 0 | 0 |
| Noir Edition | 1820 | 1 | 0 |

LCP was observed for five seconds after DOM ready, then frames were sampled for two seconds after opening. Closed-envelope and accordion designs expose different initial content, so their LCP values should not be directly ranked against scrolling invitations. Image loaded/lazy counts are in the JSON. Resource transfer sizes returned zero and are unavailable for interpreting image bandwidth. Offscreen lazy images may remain unloaded intentionally.

Investigate the initial image and font waterfall on Como Noir, Siena Script, Sorrento Sun and Cotswold Manor first. Repeat with isolated cold-cache runs and real devices before making production performance claims. Run `node scripts/measure-editorial-mobile.mjs` against a local production server with `PLAYWRIGHT_BASE_URL` set as needed. The script defaults to installed Chrome and accepts `PLAYWRIGHT_CHANNEL`.
