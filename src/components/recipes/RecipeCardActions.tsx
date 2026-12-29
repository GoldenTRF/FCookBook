import { useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import type { RecipeGroup, RecipeReaction } from '@/types/recipes';
import { recipeViewerRole } from './recipe-state';
import { RecipeActionMenu } from './RecipeActionMenu';
import type { RecipeActionTarget } from './RecipeActionMenu';
import { RecipePublicationDialog } from './RecipePublicationDialog';

/** What the page does for the card's actions. */
export interface RecipeCardActionHandlers {
    /** «Изменить»: open the edit form, returning to the list (recipe-card-0-5-0 UI-027). */
    onEdit: () => void;
    /** A publication change was stored; `published` is the stored status (UI-032). */
    onPublished: (published: boolean) => void;
    /** A choice in the reaction picker: the viewer's new reaction, null to remove it (recipe-reactions UI-029). */
    onReact: (reaction: RecipeReaction | null) => void;
    /** The recipe was deleted from the card (recipe-action-menu UI-020). */
    onDeleted: () => void;
    /** The «Группы рецепта» dialog stored the recipe's groups (recipe-groups-dialog UI-034, UI-036). */
    onGroupsSaved?: (groups: RecipeGroup[]) => void;
}

interface RecipeCardActionsProps extends RecipeCardActionHandlers {
    recipe: RecipeActionTarget & { created_by: string | null };
    /** The viewer's reaction as the card shows it, checked in the picker (recipe-reactions UI-024). */
    ownReaction: RecipeReaction | null;
    /** The trigger's id, so the page can return focus to it after the edit form and a delete (UI-027, recipe-action-menu UI-020). */
    triggerId: string;
    onOpenChange: (open: boolean) => void;
}

/**
 * The card's ⋯ (recipe-card-0-5-0 UI-019) with the one recipe menu (docs/ui-specs/recipe-action-menu.md); publication asks
 * first on the card (recipe-card-0-5-0 UI-028..UI-033, recipe-action-menu UI-018, v2 UI-026).
 */
export function RecipeCardActions({ recipe, ownReaction, triggerId, onOpenChange, onEdit, onPublished, onReact, onDeleted, onGroupsSaved }: RecipeCardActionsProps) {
    const { profile } = useAuth();
    const role = recipeViewerRole(profile, recipe.created_by);
    const trigger = useRef<HTMLButtonElement>(null);
    const [confirming, setConfirming] = useState(false);
    return <>
        <RecipeActionMenu variant="card" label={`Действия: ${recipe.title}`} recipe={recipe} role={role} triggerRef={trigger} triggerId={triggerId}
            onOpenChange={onOpenChange} ownReaction={ownReaction} onReact={onReact} onEdit={onEdit} onPublication={() => setConfirming(true)}
            onDeleted={onDeleted} onGroupsSaved={onGroupsSaved} />
        <RecipePublicationDialog recipeId={recipe.id} published={recipe.is_published} byCreator={role === 'creator'} open={confirming}
            onOpenChange={setConfirming} returnFocus={trigger} onPublished={onPublished} />
    </>;
}
