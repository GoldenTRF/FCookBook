import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/index.css', 'utf8');
function luminance(hex: string) {
    const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
        .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

const pairs = [
    ['foreground', 'background', 4.5], ['muted-foreground', 'background', 4.5],
    ['muted-foreground', 'card', 4.5], ['primary-foreground', 'primary', 4.5],
    ['primary-foreground', 'primary-hover', 4.5], ['primary', 'card', 4.5],
    ['accent-foreground', 'accent', 4.5], ['destructive', 'card', 4.5],
    ['sidebar-foreground', 'sidebar-active-item', 4.5], ['input', 'card', 3], ['ring', 'card', 3],
    ['warning', 'card', 3]
] as const;

describe.each(['light', 'dark'])('%s semantic color contrast', mode => {
    const block = css.split(mode === 'light' ? ':root {' : '.dark {')[1].split('}')[0];
    const tokens = Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[\da-fA-F]{6})/g)].map(match => [match[1], match[2]]));
    it.each(pairs)('%s against %s meets %s:1', (foreground, background, minimum) => {
        expect(tokens[foreground], `Missing foreground token: ${foreground}`).toBeDefined();
        expect(tokens[background], `Missing background token: ${background}`).toBeDefined();
        const [low, high] = [luminance(tokens[foreground]), luminance(tokens[background])].sort((a, b) => a - b);
        expect((high + 0.05) / (low + 0.05)).toBeGreaterThanOrEqual(minimum);
    });
});

// UN-07 (issue #19): the update prompt's warning icon uses a semantic --warning token in both themes. It is
// also held to the 3:1 non-text contrast pair above (owner chose the darker light value for contrast).
describe('warning token', () => {
    it.each([['light', ':root {', '#B8860B'], ['dark', '.dark {', '#F2C94C']])('UN-07 defines --warning for the %s theme', (_mode, selector, value) => {
        const block = css.split(selector)[1].split('}')[0];
        expect(block).toMatch(new RegExp(`--warning:\\s*${value};`, 'i'));
    });
    it('UN-07 maps --warning to the Tailwind color-warning utility', () => {
        expect(css).toMatch(/--color-warning:\s*var\(--warning\);/);
    });
});
