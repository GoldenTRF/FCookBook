import { useRef, useState } from 'react';
import { RecipeMarkdown } from './RecipeMarkdown';
import type { TaskTicks } from './RecipeMarkdown';

// M-15: task-list ticks of the recipe card stay on this device, per recipe, and never reach the recipe or the database.
// They are stored with a hash of the description they belong to (not the text itself), so a changed description starts
// again from its `[ ]` and `[x]`. Entries of any other shape are ignored.
const storageKey = (recipeId: string) => `fcookbook:recipe-tasks:${recipeId}`;

/** cyrb53: a fast deterministic 53-bit string hash; it only detects a changed text and is not a security measure. */
function textHash(text: string) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let index = 0; index < text.length; index++) {
        const code = text.charCodeAt(index);
        h1 = Math.imul(h1 ^ code, 2654435761);
        h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function readTicks(recipeId: string, hash: string): TaskTicks {
    try {
        const stored: unknown = JSON.parse(localStorage.getItem(storageKey(recipeId)) ?? 'null');
        if (!isRecord(stored) || stored.hash !== hash || !isRecord(stored.ticks)) return {};
        return Object.fromEntries(Object.entries(stored.ticks)
            .filter((entry): entry is [string, boolean] => /^\d+$/.test(entry[0]) && typeof entry[1] === 'boolean'));
    } catch {
        return {}; // Storage can be disabled or hold foreign data; the ticks then start from the text.
    }
}

/** The recipe card description with checkable task items. Give it `key={description}` so a new text starts fresh. */
export function CheckableRecipeMarkdown({ recipeId, description }: { recipeId: string; description: string }) {
    const hash = textHash(description);
    const [ticks, setTicks] = useState(() => readTicks(recipeId, hash));
    // The latest ticks, so a toggle never builds on a render that has not happened yet.
    const latest = useRef(ticks);
    function toggle(index: number, checked: boolean) {
        const next = { ...latest.current, [index]: checked };
        latest.current = next;
        setTicks(next);
        try { localStorage.setItem(storageKey(recipeId), JSON.stringify({ hash, ticks: next })); }
        catch { /* The ticks still work in memory until the card is closed. */ }
    }
    return <RecipeMarkdown taskList={{ ticks, onToggle: toggle }}>{description}</RecipeMarkdown>;
}
