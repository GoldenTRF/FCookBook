import { act } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom has no `matchMedia`. This fake answers `(min-width: N)` and `(max-width: N)` in px or rem (16 px, the default
// root font size, like Tailwind's breakpoints; `setRootFontSize` changes it) for a settable viewport width
// and notifies listeners when a resize changes a query's result, like a browser does. Other queries never match.
type Listener = (event: { matches: boolean; media: string }) => void;
interface FakeList { media: string; listeners: Set<Listener>; last: boolean }

let width = 1280;
let rootFontSize = 16;
let lists: FakeList[] = [];

const toPx = (value: string, unit: string) => Number(value) * (unit === 'rem' ? rootFontSize : 1);

function evaluate(media: string) {
    const min = /\(min-width:\s*(\d+(?:\.\d+)?)(px|rem)\)/.exec(media);
    if (min) return width >= toPx(min[1], min[2]);
    const max = /\(max-width:\s*(\d+(?:\.\d+)?)(px|rem)\)/.exec(media);
    if (max) return width <= toPx(max[1], max[2]);
    return false;
}

function matchMedia(media: string): MediaQueryList {
    const list: FakeList = { media, listeners: new Set(), last: evaluate(media) };
    lists.push(list);
    const add = (_type: string, listener: Listener) => list.listeners.add(listener);
    const remove = (_type: string, listener: Listener) => list.listeners.delete(listener);
    return {
        get matches() { return evaluate(media); }, media, onchange: null,
        addEventListener: add, removeEventListener: remove,
        addListener: (listener: Listener) => add('change', listener), removeListener: (listener: Listener) => remove('change', listener),
        dispatchEvent: () => true
    } as unknown as MediaQueryList;
}

/** Sets the viewport width before rendering. */
export function setViewport(next: number) {
    width = next;
    vi.stubGlobal('matchMedia', matchMedia);
}

/** Sets the root font size in px that rem media queries resolve against (a user's browser font setting). */
export function setRootFontSize(px: number) {
    rootFontSize = px;
}

/** Changes the viewport width of a rendered tree and fires `change` on every query whose result flips. */
export function resizeViewport(next: number) {
    act(() => {
        width = next;
        for (const list of lists) {
            const matches = evaluate(list.media);
            if (matches === list.last) continue;
            list.last = matches;
            for (const listener of [...list.listeners]) listener({ matches, media: list.media });
        }
    });
}

afterEach(() => {
    lists = [];
    width = 1280;
    rootFontSize = 16;
    vi.unstubAllGlobals();
});
