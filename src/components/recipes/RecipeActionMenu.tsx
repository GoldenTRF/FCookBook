import { useState } from 'react';
import type { RefObject } from 'react';
import { Eye, EyeOff, Folder, Link, Pencil, SmilePlus, Trash2 } from 'lucide-react';
import { ActionMenu, ActionMenuItem, ActionMenuSeparator } from '@/components/common/ActionMenu';
import { RecipeGroupsDialog } from '@/components/groups/RecipeGroupsDialog';
import type { RecipeGroup, RecipeReaction } from '@/types/recipes';
import type { RecipeViewerRole } from './recipe-state';
import { RecipeDeleteDialog } from './RecipeDeleteDialog';
import type { RecipeDeleteTarget } from './RecipeDeleteDialog';
import { ReactionPicker } from './ReactionPicker';

/** What the menu needs of a recipe, on the card and the recipe page. */
export interface RecipeActionTarget extends RecipeDeleteTarget { is_published: boolean }

// recipe-action-menu UI-006: the hint under «Поделиться» on an unpublished recipe, by who would open the link.
const hiddenHint: Record<Exclude<RecipeViewerRole, 'viewer'>, string> = {
    creator: 'Рецепт скрыт — ссылка откроется только у вас',
    administrator: 'Рецепт скрыт — ссылка откроется только у автора и администраторов'
};

interface RecipeActionMenuProps {
    /** The trigger look: the card's ghost ⋯ or the recipe page's outline ⋯; the menu itself is the same. */
    variant: 'card' | 'page';
    label: string;
    recipe: RecipeActionTarget;
    /** Decides the items (UI-002..UI-004); presentation only (UI-024). */
    role: RecipeViewerRole;
    triggerRef: RefObject<HTMLButtonElement | null>;
    triggerId?: string;
    onOpenChange?: (open: boolean) => void;
    /** The viewer's reaction, checked in the picker, and their choice there (recipe-reactions UI-024, UI-029). */
    ownReaction: RecipeReaction | null;
    onReact: (reaction: RecipeReaction | null) => void;
    onEdit: () => void;
    /** «Опубликовать» or «Скрыть» was chosen; the place decides whether it asks first (UI-018). */
    onPublication: () => void;
    /** A publication request runs: its item stays visible but disabled (recipe-context-menu-v2 UI-023). */
    publishing?: boolean;
    onDeleted: () => void;
    /** The «Группы рецепта» dialog stored the recipe's groups (recipe-groups-dialog UI-034 … UI-036). */
    onGroupsSaved?: (groups: RecipeGroup[]) => void;
}

/**
 * The one recipe ⋯ menu of the card and the recipe page (docs/ui-specs/recipe-action-menu.md UI-001..UI-009, UI-014,
 * UI-019): its items depend only on the viewer's role and the publication state. The delete confirmation, the reaction
 * picker and the «Группы рецепта» dialog live outside the menu content, which unmounts when the menu closes.
 */
export function RecipeActionMenu({ variant, label, recipe, role, triggerRef, triggerId, onOpenChange, ownReaction, onReact, onEdit, onPublication,
    publishing = false, onDeleted, onGroupsSaved }: RecipeActionMenuProps) {
    const [deleting, setDeleting] = useState(false);
    const [picking, setPicking] = useState(false);
    const [grouping, setGrouping] = useState(false);
    // recipe-groups-dialog UI-001: the own recipe in any state and another user's published one; presentation only (UI-037).
    // TODO(#199): an administrator on another user's unpublished recipe stays disabled until issue #199.
    const groupsDisabled = role === 'administrator' && !recipe.is_published;
    const manager = role !== 'viewer';
    const hint = role !== 'viewer' && !recipe.is_published ? hiddenHint[role] : undefined;
    return <>
        <ActionMenu variant={variant} label={label} triggerRef={triggerRef} triggerId={triggerId} onOpenChange={onOpenChange}>
            <ActionMenuItem icon={SmilePlus} onSelect={() => setPicking(true)}>Поставить реакцию</ActionMenuItem>
            {/* UI-008: disabled for every role until issue #154; the behaviour is ready in recipe-share.ts. */}
            <ActionMenuItem icon={Link} disabled description={hint}>Поделиться</ActionMenuItem>
            {manager && <ActionMenuItem icon={Pencil} onSelect={onEdit}>Изменить</ActionMenuItem>}
            <ActionMenuItem icon={Folder} disabled={groupsDisabled} onSelect={() => setGrouping(true)}>Группы…</ActionMenuItem>
            {manager && <>
                {/* Publishing needs the edit right (ADR 0016 decision 3); the item names the opposite of the current status. */}
                <ActionMenuItem icon={recipe.is_published ? EyeOff : Eye} disabled={publishing} onSelect={onPublication}>
                    {recipe.is_published ? 'Скрыть' : 'Опубликовать'}
                </ActionMenuItem>
                <ActionMenuSeparator />
                <ActionMenuItem type="destructive" icon={Trash2} onSelect={() => setDeleting(true)}>Удалить</ActionMenuItem>
            </>}
        </ActionMenu>
        {manager && <RecipeDeleteDialog recipe={recipe} open={deleting} onOpenChange={setDeleting} onDeleted={onDeleted} returnFocus={triggerRef} />}
        <RecipeGroupsDialog recipe={recipe} open={grouping} onOpenChange={setGrouping} onSaved={groups => onGroupsSaved?.(groups)} returnFocus={triggerRef} />
        <ReactionPicker open={picking} onClose={() => setPicking(false)} anchor={triggerRef} title={recipe.title} own={ownReaction} onChoose={onReact} />
    </>;
}
