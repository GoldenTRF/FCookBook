import { useRef, useState } from 'react';
import { RecipeMarkdown } from './RecipeMarkdown';
import type { TaskTicks } from './RecipeMarkdown';
import { textHash } from './text-hash';

// M-15: task-list ticks of the recipe card stay on this device, per recipe, and never reach the recipe or the database.
// They are stored with a hash of the description they belong to (not the text itself), so a changed description starts
// again from its `[ ]` and `[x]`. Entries of any other shape are ignored.
const storageKey = (recipeId: string) => `fcookbook:recipe-tasks:${recipeId}`;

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
export function CheckableRecipeMarkdown({ recipeId, description, className }: { recipeId: string; description: string; className?: string }) {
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
    return <RecipeMarkdown taskList={{ ticks, onToggle: toggle }} className={className}>{description}</RecipeMarkdown>;
}
