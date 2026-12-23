import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Issue #128 (owner decision 2026-12-22) supersedes the issue #85 colour decision: the selected list option uses
// --primary (Figma Select Content), so the --option-selected token is removed. jsdom cannot compute CSS variables,
// so the stylesheet is read directly.
const css = readFileSync('src/index.css', 'utf8');

describe('issue #128 option-selected token removal', () => {
    it('the stylesheet declares and references no --option-selected token', () => {
        expect(css).not.toMatch(/option-selected/);
    });
});
