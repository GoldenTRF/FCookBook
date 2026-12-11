import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Issue #85 (owner decision 2026-12-11): the selected dropdown option uses --option-selected, the Figma
// "Dropdowns" frame (130:12371) value --primary-hover-approved #61BC49 in light; the dark theme reuses the
// dark --primary-hover until the design defines a dark value. jsdom cannot compute CSS variables, so the
// stylesheet is read directly.
const css = readFileSync('src/index.css', 'utf8');
const block = (selector: string) => css.split(`${selector} {`)[1].split('}')[0];
const declaration = (source: string, name: string) => new RegExp(`--${name}:\\s*([^;]+);`).exec(source)?.[1].trim();

describe('issue #85 option-selected token', () => {
    it('defines #61BC49 in the light theme', () => {
        expect(declaration(block(':root'), 'option-selected')?.toUpperCase()).toBe('#61BC49');
    });
    it('defines the dark --primary-hover value in the dark theme', () => {
        expect(declaration(block('.dark'), 'option-selected')?.toUpperCase()).toBe('#B5C598');
    });
    it('exposes --option-selected as a Tailwind color', () => {
        expect(declaration(block('@theme inline'), 'color-option-selected')).toBe('var(--option-selected)');
    });
});
