# ADR 0021 — Self-hosted Inter and Lora fonts

Date 2026-12-23. Owner-approved. Issue #129. Part of the 0.5.0 redesign, after step 0 ([ADR 0020](0020-redesign-color-tokens-and-field-borders.md)).

## Context

The 0.5.0 mockups set text in Inter and headings in Lora, through the Figma variables `--font-sans` and `--font-serif`. Until now the code used system stacks: `system-ui, …` for text and `"Iowan Old Style", "Palatino Linotype", Georgia, serif` for headings. The frozen specs kept those stacks by owner decision (dish-detail-v2 OP-3, create-dish-v2 OP-9, news-v2). The mockups use Inter 400/500/600/700 and Lora 400/600. The text is Russian, so Cyrillic is required. No third-party font CDN may be used.

## Decision

1. **Delivery.** Two runtime dependencies from Fontsource: `@fontsource-variable/inter` and `@fontsource-variable/lora`, licence OFL-1.1. Vite bundles the woff2 files with the app, so the fonts are served from the app's own origin. No CDN, no preload.
2. **Faces.** `src/index.css` imports each package's default stylesheet: the `wght` axis, normal style, `font-display: swap`. Inter also imports `wght-italic.css`, so recipe Markdown italics render as real italics instead of synthetic oblique. Lora has no italic: headings do not use it. The opsz files are not used.
3. **Subsets.** The stylesheets declare one face per subset with a `unicode-range`. The build therefore emits every subset, but a browser downloads only the subsets the page text needs, normally Latin and Cyrillic. User text with other characters may load more subsets: `₽` loads latin-ext, and `⅓` in a Lora heading loads Lora's symbols subset. Inter has no symbols subset, so `⅓` in body text renders in the fallback stack.
4. **Tokens.** `--font-sans` is `"Inter Variable"` and `--font-serif` is `"Lora Variable"`. The previous system stacks follow as fallbacks.
5. **Tests.** `tests/fonts.test.ts` checks the allowed imports, that no remote import exists, and both stacks.

## Consequences

- Text widths change slightly. In the frozen specs create-dish-v2-v6 UI-075 (the unit "щип" in a 28px text box) and dish-detail-v3-ingredient-columns UI-025, widths were estimated for system-ui. They need a check in a real browser.
- Font updates come through npm and the lockfile.

## Supersedes

- The font decisions of the frozen specs: dish-detail-v2 OP-3, create-dish-v2 OP-9 (fonts only), and the font rows of news-v2. The specs are not edited, and new specs refer to this ADR.
