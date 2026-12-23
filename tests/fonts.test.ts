import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Issue #129: the 0.5.0 mockups use Inter for text and Lora for headings, self-hosted through the Fontsource
// variable packages; the previous system stacks stay as fallbacks.
const css = readFileSync('src/index.css', 'utf8');

function fontToken(name: string) {
    const match = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
    expect(match, `Missing token: --${name}`).not.toBeNull();
    return (match?.[1] ?? '').trim();
}

describe('self-hosted fonts (issue #129)', () => {
    // Inter italics are real glyphs for Markdown "Курсив" (<em>); Lora has no italic import on purpose.
    const allowedFontImports = [
        '@fontsource-variable/inter',
        '@fontsource-variable/inter/wght-italic.css',
        '@fontsource-variable/lora',
    ];

    it.each(allowedFontImports)('imports the %s stylesheet', name => {
        expect(css).toContain(`@import "${name}";`);
    });

    it('imports only the allowed Fontsource stylesheets', () => {
        const fontImports = [...css.matchAll(/@import\s+["']([^"']*@fontsource[^"']*)["']/g)].map(match => match[1]);
        expect(fontImports.sort()).toEqual([...allowedFontImports].sort());
    });

    it('has no remote stylesheet imports', () => {
        expect(css).not.toMatch(/@import\s+url\(/i);
        expect(css).not.toMatch(/@import\s+["']?(https?:)?\/\//i);
    });

    it('uses Inter Variable for text with the system stack as fallback', () => {
        expect(fontToken('font-sans')).toBe('"Inter Variable", system-ui, -apple-system, "Segoe UI", Arial, sans-serif');
    });

    it('uses Lora Variable for headings with the serif stack as fallback', () => {
        expect(fontToken('font-serif')).toBe('"Lora Variable", "Iowan Old Style", "Palatino Linotype", Georgia, serif');
    });
});
