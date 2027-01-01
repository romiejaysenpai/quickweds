import { test, expect } from "@playwright/test";
import { TEMPLATES } from "../src/lib/template-catalog";
import { CANVA_WEDDING_DESIGNS } from "../src/lib/canva-wedding-designs";
import { CINEMATIC_INVITATIONS } from "../src/lib/cinematic-invitations";
import { REFERENCE_INVITATIONS } from "../src/lib/reference-invitations";
import { weddingForTemplate } from "./fixtures/wedding-preview";
test.use({ serviceWorkers: "block" });
const designs = [
  ...TEMPLATES.map((t) => ({
    id: "native-" + t.id,
    templateId: t.id,
    style: "default",
    cinematic: false,
    canva: false,
    compact: false,
  })),
  ...CANVA_WEDDING_DESIGNS.map((t) => ({
    id: t.id,
    templateId: t.templateId,
    style: t.id,
    cinematic: false,
    canva: t.id !== "sofia-sand",
    compact: false,
  })),
  ...CINEMATIC_INVITATIONS.map((t) => ({
    id: t.id,
    templateId: t.templateId,
    style: t.id,
    cinematic: t.renderer !== "canva" && t.renderer !== "studio" && t.slug !== "istudio-amara" && (t.renderer !== "editorial" || ["crimson-seal", "garnet-suite"].includes(t.slug)),
    canva: t.renderer === "canva",
    compact: t.format === "save-the-date",
  })),
  ...REFERENCE_INVITATIONS.map((t) => ({
    id: t.id,
    templateId: t.templateId,
    style: t.id,
    cinematic: false,
    canva: false,
    compact: false,
  })),
];
for (const width of [390, 1440])
  for (const design of designs)
    test(`${design.id} RSVP fields, recovery and confirmation at ${width}`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("**/api/**", (r) =>
        r.fulfill({ json: { entries: [], photos: [] } }),
      );
      await page.route(/^https:\/\//, (r) =>
        r.fulfill({ body: "", contentType: "text/plain" }),
      );
      const wedding = weddingForTemplate(design.templateId, {
        template_style: design.style,
        wedding_date: "2073-11-17",
        rsvp_deadline: "2073-10-01",
        rsvp_search_guest_list: false,
        rsvp_allow_plus_ones: false,
        rsvp_allow_children: false,
      });
      await page.goto("/preview?preview=qa", { waitUntil: "domcontentloaded" });
      await page.evaluate(
        (w) =>
          sessionStorage.setItem(
            "quickweds-builder-preview:qa",
            JSON.stringify({
              type: "UPDATE_PREVIEW",
              wedding: w,
              gallery: JSON.parse(w.gallery_images),
              previewRevision: 1,
            }),
          ),
        wedding,
      );
      await page.reload({ waitUntil: "domcontentloaded" });
      if (design.cinematic) {
        await page.locator("[data-cinematic-open]").first().click();
        await expect(
          page.locator("[data-cinematic-phase]").first(),
        ).toHaveAttribute("data-cinematic-phase", "open");
      }
      if (design.id === "cinematic-crimson-seal") {
        for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Next card" }).click();
      }
      if (design.id === "cinematic-garnet-suite") {
        await page.getByRole("button", { name: "Pull cord to open wedding menu" }).first().click();
        await page.locator(".qw-ed-garnet-card-btn").filter({ hasText: /rsvp/i }).last().click();
      }
      if (design.id === "cinematic-noir-edition") {
        await page.locator("[data-ed-noir-spine]").filter({ hasText: /rsvp/i }).first().click();
      }
      if (design.id === "cinematic-moonlit-fable") await page.getByRole('button', { name: 'Turn the page for me', exact: true }).click();
      if (design.canva) {
        await page.locator("[data-canva-page]").first().waitFor();
        const opener = page.locator('[data-canva-open-envelope]').filter({ visible: true }).first();
        if (await opener.count()) await opener.click();
      }
      if ((design.canva || design.id === "sofia-sand") && !design.compact)
        await page
          .locator('a[href="#rsvp"]')
          .filter({ visible: true })
          .last()
          .click();
      if (design.compact) {
        await expect(
          page
            .locator("[data-cinematic-invitation],[data-canva-wedding]")
            .first(),
        ).toBeAttached();
        await expect(page.locator("form")).toHaveCount(0);
        return;
      }
      const form = page.locator("#rsvp form").filter({ visible: true }).first();
      await expect(form).toBeVisible();
      await form.scrollIntoViewIfNeeded();
      if (design.id === "cinematic-emerald-lace") {
        await expect(form.locator("label").first()).toHaveCSS(
          "color",
          "rgb(241, 230, 200)",
        );
        await expect(
          form.getByRole("button", { name: /Regretfully Declines/ }),
        ).toHaveCSS("background-color", "rgb(16, 43, 36)");
        await page.screenshot({
          path: `/tmp/qw-rsvp-emerald-final-${width}.png`,
        });
      }
      await form
        .getByPlaceholder("Enter your full name")
        .fill("Synthetic RSVP Guest");
      await form.locator("input[type=email]").fill("guest@example.test");
      await form
        .getByPlaceholder("e.g. The Santos Family")
        .fill("Synthetic Household");
      await form.locator("select").selectOption("Other (see message)");
      await form
        .getByPlaceholder(/food allergies or dietary notes/i)
        .fill("Synthetic nut allergy");
      await form
        .getByPlaceholder("e.g. 'Dancing Queen' by ABBA")
        .fill("Synthetic Song");
      await form
        .getByPlaceholder("Write a note for the couple...")
        .fill("Synthetic message");
      const drink = form.getByRole("button", { name: "Wine", exact: true });
      if (await drink.count()) await drink.click();
      let calls = 0;
      const mailOk = width === 1440;
      await page.route("**/api/public/rsvp", (r) => {
        calls++;
        const p = r.request().postDataJSON();
        expect(p.weddingId).toBe(wedding.id);
        expect(p.guestName).toBe("Synthetic RSVP Guest");
        expect(p.guestEmail).toBe("guest@example.test");
        expect(p.numGuests).toBe(1);
        expect(p.childrenCount).toBe(0);
        expect(p.householdName).toBe("Synthetic Household");
        expect(p.mealPreference).toBe("Other (see message)");
        expect(p.dietaryDetails).toBe("Synthetic nut allergy");
        expect(p.songRequest).toBe("Synthetic Song");
        expect(p.message).toContain("Synthetic message");
        return r.fulfill(
          calls === 1
            ? { status: 503, json: { error: "Synthetic retryable error" } }
            : {
                json: {
                  success: true,
                  manageRsvpUrl: "/rsvp/manage#synthetic-receipt",
                  notifications: { success: mailOk },
                },
              },
        );
      });
      await form
        .getByRole("button", { name: "Submit RSVP", exact: true })
        .click();
      await expect(
        page
          .getByRole("alert")
          .filter({ hasText: "Synthetic retryable error" }),
      ).toBeVisible();
      await expect(form.getByPlaceholder("Enter your full name")).toHaveValue(
        "Synthetic RSVP Guest",
      );
      await form
        .getByRole("button", { name: "Submit RSVP", exact: true })
        .click();
      const confirmation = page.getByRole("status", {
        name: "RSVP confirmation",
      });
      await expect(confirmation).toBeVisible();
      await expect(confirmation).toBeFocused();
      await expect(confirmation).toBeInViewport();
      await expect(confirmation).toContainText("Thank You!");
      await expect(confirmation).toContainText(
        mailOk ? "A confirmation email was sent" : "Your RSVP is saved",
      );
      await expect(confirmation.locator("a")).toHaveAttribute(
        "href",
        "/rsvp/manage#synthetic-receipt",
      );
      if (design.id === "cinematic-emerald-lace") {
        await expect(confirmation).toHaveCSS("opacity", "1");
        await page.screenshot({
          path: `/tmp/qw-rsvp-emerald-confirmation-final-${width}.png`,
        });
      }
      expect(calls).toBe(2);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBeLessThanOrEqual(2);
    });
