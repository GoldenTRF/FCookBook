import { useEffect, useRef, useState } from 'react';
import { useRecipeRead } from '@/components/recipes/recipe-state';
import { isRecipeGroupFull } from '@/lib/recipe-group-rules';
import { RecipeGroupFullError, RecipeGroupUnavailableError, recipeService } from '@/services/recipes';
import type { RecipeGroup, RecipeGroupSummary } from '@/types/recipes';

const notices = {
    failed: 'Не удалось сохранить. Попробуйте ещё раз.',
    full: 'Одна из выбранных групп уже заполнена. Проверьте отметки и сохраните снова.',
    deleted: 'Одна из выбранных групп удалена. Проверьте отметки и сохраните снова.'
} as const;

interface GroupsRead { groups: RecipeGroupSummary[]; held: ReadonlySet<string> }
interface Selection extends GroupsRead { source: GroupsRead; checked: ReadonlySet<string> }

// UI-020: the groups with their counters and the recipe's memberships, read in parallel.
async function readGroups(recipeId: string): Promise<GroupsRead> {
    const [groups, held] = await Promise.all([recipeService.listGroupSummaries(), recipeService.listRecipeGroupIds(recipeId)]);
    return { groups, held: new Set(held) };
}

/**
 * The checks after a read: on opening exactly the stored memberships (UI-011); after a re-read (UI-028 … UI-030) the
 * user's checks of groups that still exist and can take the recipe.
 */
function checksAfter(read: GroupsRead, previous: ReadonlySet<string> | undefined): ReadonlySet<string> {
    if (!previous) return read.held;
    return new Set(read.groups.filter(group => previous.has(group.id) && !isRecipeGroupFull(group.recipe_count, read.held.has(group.id)))
        .map(group => group.id));
}

const sameIds = (ids: readonly string[], set: ReadonlySet<string>) => ids.length === set.size && ids.every(id => set.has(id));

/**
 * State of the «Группы рецепта» dialog (docs/ui-specs/recipe-groups-dialog.md UI-011 … UI-014, UI-020 … UI-030): one read
 * per opening and per refusal, no reads per toggle, one save request, nothing sent when the checks equal the stored set.
 * Results after the dialog unmounted change nothing.
 */
export function useRecipeGroupSelection(recipeId: string, onSaved: (groups: RecipeGroup[]) => void, onClose: () => void) {
    const [revision, setRevision] = useState(0);
    const read = useRecipeRead(() => readGroups(recipeId), revision);
    const [selection, setSelection] = useState<Selection>();
    if (read.value && selection?.source !== read.value) {
        setSelection({ source: read.value, ...read.value, checked: checksAfter(read.value, selection?.checked) });
    }
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const running = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    const phase = read.loading ? 'loading' : read.error || !selection ? 'error' : 'ready';
    const current = phase === 'ready' ? selection : undefined;

    async function save() {
        if (running.current || !current) return;
        const chosen = current.groups.filter(group => current.checked.has(group.id));
        const ids = chosen.map(group => group.id);
        if (sameIds(ids, current.held)) { onClose(); return; }
        running.current = true; setSaving(true); setNotice(null);
        try {
            await recipeService.setRecipeGroups(recipeId, ids);
            if (!active.current) return;
            onSaved(chosen.map(({ id, name }) => ({ id, name })));
            onClose();
        } catch (error) {
            if (!active.current) return;
            const refusal = error instanceof RecipeGroupFullError ? 'full' : error instanceof RecipeGroupUnavailableError ? 'deleted' : null;
            setNotice(notices[refusal ?? 'failed']);
            // Nothing was saved: read the groups and counters again, keeping the user's other checks (UI-028, UI-029).
            if (refusal) setRevision(value => value + 1);
        } finally {
            running.current = false;
            if (active.current) setSaving(false);
        }
    }
    const update = (change: (value: Selection) => Selection) => setSelection(value => value && change(value));
    return {
        phase, saving, notice,
        groups: current?.groups ?? [],
        retry: read.retry,
        isChecked: (groupId: string) => current?.checked.has(groupId) ?? false,
        // UI-013, UI-014: a full group stays enabled while it holds the recipe as stored.
        isFull: (group: RecipeGroupSummary) => isRecipeGroupFull(group.recipe_count, current?.held.has(group.id) ?? false),
        toggle: (groupId: string) => update(value => {
            const checked = new Set(value.checked);
            if (!checked.delete(groupId)) checked.add(groupId);
            return { ...value, checked };
        }),
        // UI-018: a created group is appended and checked, unsaved.
        addCreated: (group: RecipeGroupSummary) => update(value => ({
            ...value, groups: [...value.groups, group], checked: new Set([...value.checked, group.id])
        })),
        save: () => void save()
    };
}

export type RecipeGroupSelection = ReturnType<typeof useRecipeGroupSelection>;
