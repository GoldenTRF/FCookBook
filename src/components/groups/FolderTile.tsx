import { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { ActionMenu, ActionMenuItem, ActionMenuRadioGroup, ActionMenuRadioItem, ActionMenuSub } from '@/components/common/ActionMenu';
import { formatRecipeCount } from '@/components/recipes/formatRecipeCount';
import { cn } from '@/lib/utils';
import type { RecipeGroupColor, RecipeGroupSummary } from '@/types/recipes';
import { groupColorOptions, groupColorTextClass } from './group-colors';
import { GroupColorDot } from './GroupColorDot';

export interface FolderTileProps {
    group: RecipeGroupSummary;
    /** DOM id of the ⋯ button, so the page can return focus to it (UI-067). */
    actionsId: string;
    onRename: () => void;
    onDelete: () => void;
    /** Only a colour other than the current one (groups-page-v2 UI-018). */
    onColor: (color: RecipeGroupColor) => void;
}

/**
 * One group in the «Группы» grid (docs/ui-specs/groups-page.md UI-010..UI-017): a link to the group page and, beside it,
 * the ⋯ menu. The tile is `group/folder`; with a pointer the ⋯ shows only while the tile is hovered or holds focus.
 */
export function FolderTile({ group, actionsId, onRename, onDelete, onColor }: FolderTileProps) {
    const [label, setLabel] = useState<HTMLSpanElement | null>(null);
    const truncated = useTruncated(label);
    return <li className="group/folder relative min-w-0 md:w-[136px]">
        <Link to={`/groups/${group.id}`}
            className="flex flex-col items-center gap-2 rounded-[8px] px-2 py-3 text-center outline-none [@media(hover:hover)]:group-hover/folder:bg-accent focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-4 focus-visible:outline-ring">
            <FolderGlyph color={group.color} />
            <span ref={setLabel} title={truncated ? group.name : undefined} className="line-clamp-2 w-full text-center text-base font-medium wrap-anywhere text-foreground md:text-sm">{group.name}</span>
            <span className="text-center text-sm text-muted-foreground md:text-xs">{formatRecipeCount(group.recipe_count)}</span>
        </Link>
        <ActionMenu variant="folder" label={`Действия с группой «${group.name}»`} triggerId={actionsId}
            triggerClassName="absolute top-0 right-0 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/folder:opacity-100 [@media(hover:hover)]:group-focus-within/folder:opacity-100 [@media(hover:hover)]:aria-expanded:opacity-100">
            <ActionMenuItem icon={Pencil} onSelect={onRename}>Переименовать</ActionMenuItem>
            <ActionMenuSub label="Цвет" leading={<GroupColorDot color={group.color} className="mx-0.5" />}>
                <ActionMenuRadioGroup value={String(group.color)}>
                    {groupColorOptions.map(option => <ActionMenuRadioItem key={option.color} value={String(option.color)}
                        leading={<GroupColorDot color={option.color} className="mx-0.5" />}
                        onSelect={() => { if (option.color !== group.color) onColor(option.color); }}>{option.name}</ActionMenuRadioItem>)}
                </ActionMenuRadioGroup>
            </ActionMenuSub>
            <ActionMenuItem type="destructive" icon={Trash2} onSelect={onDelete}>Удалить</ActionMenuItem>
        </ActionMenu>
    </li>;
}

/**
 * UI-012: the folder in the group colour, back layer (tab and back panel) at 55 % and the front panel at full opacity.
 * Below 768px the 76 × 58 phone glyph, from 768px the 56 × 44 compact one.
 */
function FolderGlyph({ color }: { color: RecipeGroupColor }) {
    const colour = groupColorTextClass(color);
    return <>
        <svg aria-hidden="true" width="76" height="58" viewBox="0 0 76 58" className={cn('shrink-0 md:hidden', colour)}>
            <g data-layer="back" opacity="0.55" fill="currentColor"><rect width="30" height="14" rx="5" /><rect y="6" width="76" height="52" rx="8" /></g>
            <rect data-layer="front" y="16" width="76" height="42" rx="8" fill="currentColor" />
        </svg>
        <svg aria-hidden="true" width="56" height="44" viewBox="0 0 56 44" className={cn('hidden shrink-0 md:block', colour)}>
            <g data-layer="back" opacity="0.55" fill="currentColor"><rect width="22" height="11" rx="5" /><rect y="4" width="56" height="40" rx="5" /></g>
            <rect data-layer="front" y="12" width="56" height="32" rx="5" fill="currentColor" />
        </svg>
    </>;
}

// UI-011: whether the two-line clamp cuts the element's text; measured by ResizeObserver, which reports once when
// observation starts and again on every size change.
function useTruncated(element: HTMLElement | null) {
    const [truncated, setTruncated] = useState(false);
    useEffect(() => {
        if (!element || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(() => setTruncated(element.scrollHeight > element.clientHeight + 1));
        observer.observe(element);
        return () => observer.disconnect();
    }, [element]);
    return truncated;
}
