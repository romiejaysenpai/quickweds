import { expect, test } from "@playwright/test";
import { mockWeddingPage } from "./fixtures/wedding-preview";

for (const width of [390, 1440]) {
  for (const [template, style, ink] of [
    ["royal", "cinematic-emerald-lace", "rgb(64, 59, 54)"],
    ["royal", "cinematic-bordeaux-jewel", "rgb(64, 59, 54)"],
    ["royal", "burgundy-silver-tray", "rgb(245, 241, 232)"],
    ["celestial", "midnight-velvet", "rgb(245, 241, 232)"],
  ]) {
    for (const gradient of [false, true]) {
      test(`${style} shared paper chapters preserve readable ink and title choices at ${width}px (gradient ${gradient})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await mockWeddingPage(page, template, {
          template_style: style,
          section_title_color_style: gradient ? "rose-gold" : "motif",
          story: "Synthetic story for paper chapter contrast.",
          faq_items: [
            {
              question: "Traditions",
              answer: Array.from(
                { length: 5 },
                (_, i) => `Tradition ${i + 1} | Synthetic description`,
              ).join("\n"),
            },
          ],
        });
        if (style.startsWith("cinematic-"))
          await page.locator("[data-cinematic-open]").first().click();
        else
          await page
            .locator('a[href="#details"],a[href="#page-details"]')
            .filter({ visible: true })
            .last()
            .click();
        const chapter = page.locator(
          '[data-invitation-content] [data-invitation-field="traditions"]',
        );
        await expect(chapter).toBeVisible();
        const heading = chapter.locator("h2");
        if (gradient) {
          await expect(heading).toHaveCSS("color", "rgba(0, 0, 0, 0)");
          await expect(heading).toHaveCSS(
            "background-image",
            /linear-gradient/,
          );
        } else {
          await expect(heading).toHaveCSS("color", ink);
        }
        await expect(chapter.locator("h3").first()).toHaveCSS("color", ink);
        await expect(chapter.locator("p").first()).toHaveCSS("color", ink);
        const contrast = await chapter.evaluate((element) => {
          const background = getComputedStyle(
            element.closest("[data-invitation-content]")!,
          ).backgroundColor;
          const foreground = getComputedStyle(
            element.querySelector("p")!,
          ).color;
          const luminance = (color: string) => {
            const [r, g, b] = color
              .match(/[\d.]+/g)!
              .slice(0, 3)
              .map((value) => {
                const channel = Number(value) / 255;
                return channel <= 0.04045
                  ? channel / 12.92
                  : ((channel + 0.055) / 1.055) ** 2.4;
              });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          const a = luminance(background),
            b = luminance(foreground);
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        });
        expect(contrast).toBeGreaterThanOrEqual(4.5);
        if (!gradient) {
          await chapter.scrollIntoViewIfNeeded();
          await page.screenshot({
            path: `/tmp/qw-release-contrast-${style}-${width}.png`,
          });
        }
      });
    }
  }
}
