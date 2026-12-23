import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Issue #128 (owner decision 2026-12-22, Figma 0.5.0 form components): field borders use --input at rest,
// --muted-foreground on hover, --ring on focus and --destructive on error. The former UI-031 field border tokens are
// removed. jsdom cannot compute CSS variables, so the stylesheet is read directly.
const css = readFileSync('src/index.css', 'utf8');
const block = (selector: string) => css.split(`${selector} {`)[1].split('}')[0];

describe('issue #128 field border tokens', () => {
    it.each([':root', '.dark', '@theme inline'])('%s declares no --field-border* token', selector => {
        expect(block(selector)).not.toMatch(/field-border/);
    });
    it('the stylesheet references no field-border token at all', () => {
        expect(css).not.toMatch(/field-border/);
    });
});
