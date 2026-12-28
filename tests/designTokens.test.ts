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
    ['warning', 'card', 3],
    // Issue #128: new 0.5.0 tokens.
    ['sidebar-foreground', 'sidebar-hover', 4.5], ['accent-foreground', 'accent-pressed', 4.5], ['icon', 'card', 3],
    ['destructive', 'destructive-soft', 4.5], ['destructive-hover', 'card', 4.5], ['warning-strong', 'warning-soft', 4.5],
    ['secondary-foreground', 'secondary', 4.5], ['input', 'popover', 3],
    // Issue #128 (owner decisions 2026-12-22): the highlighted selected unit option, the filled delete-user button and
    // the dark field border against the page background.
    ['primary-hover', 'background', 4.5], ['primary-foreground', 'destructive', 4.5], ['input', 'background', 3],
    // Issue #128 review: the selected unit option at rest sits on the popover menu; the confirm-delete hover fill.
    ['primary', 'popover', 4.5], ['primary-foreground', 'destructive-hover', 4.5]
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
    it.each([['light', ':root {', '#B7811A'], ['dark', '.dark {', '#D9A447']])('UN-07 defines --warning for the %s theme', (_mode, selector, value) => {
        const block = css.split(selector)[1].split('}')[0];
        expect(block).toMatch(new RegExp(`--warning:\\s*${value};`, 'i'));
    });
    it('UN-07 maps --warning to the Tailwind color-warning utility', () => {
        expect(css).toMatch(/--color-warning:\s*var\(--warning\);/);
    });
});

// Issue #128 (Redesign 0.5.0 step 0): every code token equals the same-named Figma variable in `Colors` (light) and
// `Colors — Dark`. jsdom cannot compute CSS variables, so the stylesheet is read directly. Deliberate exception (ADR 0020):
// dark --input is #857B6D in code, while Figma keeps #A89D8C until the Figma follow-up re-aligns it.
const palette = {
    light: {
        background: '#F9F4EB', foreground: '#2F2A22', card: '#FFFCF7', 'card-foreground': '#2F2A22', popover: '#FFFCF7',
        'popover-foreground': '#2F2A22', primary: '#21852B', 'primary-hover': '#1A7029', 'primary-foreground': '#FFFCF7',
        secondary: '#EBE0CE', 'secondary-foreground': '#4F483E', muted: '#F1E7D5', 'muted-foreground': '#675F53', accent: '#F4EEE3',
        'accent-foreground': '#2F2A22', destructive: '#C03C1F', warning: '#B7811A', border: '#EBE0CE', input: '#857B6D', ring: '#21852B',
        sidebar: '#F4EEE3', 'sidebar-foreground': '#4F483E', 'sidebar-active-item': '#E4EED3', 'sidebar-hover': '#ECE4D5',
        'accent-pressed': '#E4DACA', icon: '#857B6D', overlay: 'rgb(47 42 34 / 0.4)', 'destructive-soft': '#FBEAE4',
        'destructive-hover': '#A3331A', 'warning-soft': '#F6E9CF', 'warning-strong': '#8A5A0E'
    },
    dark: {
        background: '#1E1C19', foreground: '#F2ECE2', card: '#27241F', 'card-foreground': '#F2ECE2', popover: '#2F2B26',
        'popover-foreground': '#F2ECE2', primary: '#7BC076', 'primary-hover': '#8ACB85', 'primary-foreground': '#1E1C19',
        secondary: '#36322C', 'secondary-foreground': '#F2ECE2', muted: '#2F2B26', 'muted-foreground': '#A89D8C', accent: '#3A352E',
        'accent-foreground': '#F2ECE2', destructive: '#F4896B', warning: '#D9A447', border: '#36322C', input: '#857B6D', ring: '#7BC076',
        sidebar: '#24211D', 'sidebar-foreground': '#F2ECE2', 'sidebar-active-item': '#2D432E', 'sidebar-hover': '#3A352E',
        'accent-pressed': '#443E36', icon: '#A89D8C', overlay: 'rgb(0 0 0 / 0.5)', 'destructive-soft': '#44241F',
        'destructive-hover': '#F69F86', 'warning-soft': '#463820', 'warning-strong': '#E8BE6E'
    }
} as const;
const newTokens = ['sidebar-hover', 'accent-pressed', 'icon', 'overlay', 'destructive-soft', 'destructive-hover', 'warning-soft', 'warning-strong'];
const themeBlock = (selector: string) => css.split(`${selector} {`)[1].split('}')[0];
const declaration = (source: string, name: string) => new RegExp(`--${name}:\\s*([^;]+);`).exec(source)?.[1].trim();

describe('issue #128 0.5.0 palette', () => {
    describe.each([['light', ':root'], ['dark', '.dark']] as const)('%s theme', (mode, selector) => {
        it.each(Object.entries(palette[mode]))('defines --%s as %s', (name, value) => {
            expect(declaration(themeBlock(selector), name)?.toUpperCase()).toBe(value.toUpperCase());
        });
    });
    // Owner decision 2026-12-22: the dark rest border is darker than the hover border (--muted-foreground) so hover is visible.
    it('keeps the field rest border distinct from the hover border in both themes', () => {
        for (const selector of [':root', '.dark']) {
            const block = themeBlock(selector);
            expect(declaration(block, 'input')?.toUpperCase()).not.toBe(declaration(block, 'muted-foreground')?.toUpperCase());
        }
    });
    it.each(newTokens)('exposes the new --%s token as a Tailwind color', name => {
        expect(declaration(themeBlock('@theme inline'), `color-${name}`)).toBe(`var(--${name})`);
    });
});

// sidebar-desktop UI-050 (issue #132): the account menu shadow is a theme token. It is applied as `shadow-(--shadow-menu)`
// because `cn` does not merge a custom `shadow-menu` utility over the shared dropdown's `shadow-md`.
describe('menu shadow token', () => {
    it.each([['light', ':root', '0 20px 64px rgb(47 42 34 / 0.18)'], ['dark', '.dark', '0 20px 64px rgb(0 0 0 / 0.5)']] as const)(
        'UI-050 defines --shadow-menu for the %s theme', (_mode, selector, value) => {
            expect(declaration(themeBlock(selector), 'shadow-menu')).toBe(value);
        });
});

// mobile-top-bar-sheet UI-019 and mobile-bottom-bar UI-019 (issue #133): bar shadows are theme tokens, applied as
// `shadow-(--shadow-bar)` and `shadow-(--shadow-bar-up)` like `--shadow-menu`.
describe('bar shadow tokens', () => {
    it.each([
        ['light', 'shadow-bar', ':root', '0 1px 3px rgb(47 42 34 / 0.08), 0 4px 12px rgb(47 42 34 / 0.06)'],
        ['dark', 'shadow-bar', '.dark', '0 1px 3px rgb(0 0 0 / 0.4), 0 4px 12px rgb(0 0 0 / 0.3)'],
        ['light', 'shadow-bar-up', ':root', '0 -1px 3px rgb(47 42 34 / 0.12), 0 -4px 12px rgb(47 42 34 / 0.10)'],
        ['dark', 'shadow-bar-up', '.dark', '0 -1px 3px rgb(0 0 0 / 0.5), 0 -4px 12px rgb(0 0 0 / 0.4)']
    ] as const)('UI-019 defines the %s theme --%s', (_mode, name, selector, value) => {
        expect(declaration(themeBlock(selector), name)).toBe(value);
    });
});

// recipe-card-0-5-0 UI-020 (issue #138): the light card hover shadow is a token, applied as `shadow-(--shadow-card-hover)`
// like `--shadow-menu`; the dark theme uses `--shadow-bar` instead, so the token lives in `:root` only.
describe('card hover shadow token', () => {
    it('UI-020 defines --shadow-card-hover for the light theme', () => {
        expect(declaration(themeBlock(':root'), 'shadow-card-hover')).toBe('0 2px 8px rgb(47 42 34 / 0.08)');
    });
});

// groups-page UI-063, UI-066 (issue #173): the eight group colours are theme tokens, exposed as Tailwind colours.
describe('group colour tokens', () => {
    const groupPalette = {
        light: ['#F04438', '#12B5A5', '#FB8A1E', '#8B5CF6', '#34C25A', '#EC4899', '#FFC727', '#2F8CFF'],
        dark: ['#FF5A4F', '#2DD4BF', '#FF9F43', '#A78BFA', '#4ADE80', '#F472B6', '#FFD43B', '#4DA3FF']
    } as const;
    describe.each([['light', ':root'], ['dark', '.dark']] as const)('UI-063 %s theme', (mode, selector) => {
        it.each(groupPalette[mode].map((value, index) => [index + 1, value] as const))('defines --group-%s as %s', (index, value) => {
            expect(declaration(themeBlock(selector), `group-${index}`)?.toUpperCase()).toBe(value);
        });
    });
    it.each([1, 2, 3, 4, 5, 6, 7, 8])('UI-063 exposes --group-%s as a Tailwind colour', index => {
        expect(declaration(themeBlock('@theme inline'), `color-group-${index}`)).toBe(`var(--group-${index})`);
    });
});
