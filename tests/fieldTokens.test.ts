import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Spec: docs/ui-specs/create-dish-v2-v2.md (frozen), UI-031. jsdom cannot compute CSS variables,
// so the token values and their Tailwind registration are read from the stylesheet.
const css = readFileSync('src/index.css', 'utf8');
const block = (selector: string) => css.split(`${selector} {`)[1].split('}')[0];
const declaration = (source: string, name: string) => new RegExp(`--${name}:\\s*([^;]+);`).exec(source)?.[1].trim();

describe('UI-031 field border tokens', () => {
    it.each([
        [':root', 'field-border', '#E9E1D5'], [':root', 'field-border-hover', '#CCBFAC'], [':root', 'field-border-active', '#AEA18E'],
        ['.dark', 'field-border', '#403A32'], ['.dark', 'field-border-hover', '#5A5246'], ['.dark', 'field-border-active', '#81745F']
    ])('%s defines --%s as %s', (selector, name, value) => {
        expect(declaration(block(selector), name)?.toUpperCase()).toBe(value);
    });
    it.each(['field-border', 'field-border-hover', 'field-border-active'])('exposes --%s as a Tailwind color', name => {
        expect(declaration(block('@theme inline'), `color-${name}`)).toBe(`var(--${name})`);
    });
    it('keeps --input and --ring unchanged', () => {
        expect(declaration(block(':root'), 'input')).toBe('#9C8F7B');
        expect(declaration(block(':root'), 'ring')).toBe('#66734F');
        expect(declaration(block('.dark'), 'input')).toBe('#81745F');
        expect(declaration(block('.dark'), 'ring')).toBe('#A5B58A');
    });
});
