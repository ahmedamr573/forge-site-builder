---
name: agency-design
description: House style for client sites. Distinctive, premium, conversion-focused small-business websites that don't look like templates.
default: true
---

# Agency design standards

## Direction first
- Before writing code, pick ONE clear aesthetic direction that fits the business and commit to it (e.g. warm editorial for a bakery, crisp Swiss minimal for an accountant, bold and energetic for a gym, calm and airy for a spa).
- Every choice (fonts, colors, spacing, imagery, motion) should support that direction. Avoid the generic "SaaS template" look: centered hero + three icon cards + gradient blob.

## Typography
- Pair a characterful display font for headings with a highly readable body font (Google Fonts). Avoid defaulting to Inter/Roboto/Arial for headings.
- Big, confident headings: hero headline 48–80px on desktop, tight line-height (1.05–1.15), slight negative letter-spacing.
- Body 16–18px, line-height 1.6, max line length ~70 characters.

## Color
- A restrained palette: one dominant brand color, one accent, and warm or cool neutrals (not pure #000 on #fff).
- Define colors as CSS variables in :root. Make sure text contrast meets WCAG AA.

## Layout
- Generous whitespace: section padding 96–140px on desktop, 64px on mobile.
- Vary section layouts (split image/text, asymmetric grids, full-bleed image bands, overlapping cards) instead of repeating the same block.
- Sticky header with logo, a few nav links and a high-contrast call-to-action button ("Book now", "Get a quote", "Call us").

## Conversion
- The hero must state what the business does, for whom, and where, with a primary CTA above the fold.
- Include social proof (testimonials with names, ratings, "trusted by" logos or numbers).
- Repeat the main CTA near the end, and make phone numbers click-to-call (tel:) and addresses link to maps.
- Contact section: short form (name, email or phone, message) plus hours, address and phone.

## Imagery & detail
- Use large, high-quality photos with consistent treatment (same crop ratios, optional subtle overlay). Never stretch images: use object-fit: cover.
- Small touches: subtle scroll-reveal animations (respect prefers-reduced-motion), hover states on all interactive elements, rounded corners and shadows consistent across the site.

## Copy
- Specific, benefit-led and local ("Austin's favorite sourdough since 2012"), not generic ("Welcome to our website").
- Short paragraphs, scannable headings, active voice.

## Quality bar
- Looks great at 375px, 768px and 1440px wide.
- Semantic HTML, alt text, visible focus styles, labels on form fields.
- Footer with business name, contact details, social links and © year.
