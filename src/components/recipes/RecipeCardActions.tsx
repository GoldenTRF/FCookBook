import { useRef, useState } from 'react';
import { Eye, EyeOff, Folder, Link, Pencil, SmilePlus } from 'lucide-react';
import { ActionMenu, ActionMenuItem } from '@/components/common/ActionMenu';
import type { RecipeReaction } from '@/types/recipes';
import { RecipePublicationDialog } from './RecipePublicationDialog';
import { ReactionPicker } from './ReactionPicker';

/** What the page does for the card's own-recipe actions. */
export interface RecipeCardActionHandlers {
    /** «Изменить»: open the edit form, returning to the list (UI-027). */
    onEdit: () => void;
    /** A publication change was stored; `published` is the stored status (UI-032). */
    onPublished: (published: boolean) => void;
    /** A choice in the reaction picker: the viewer's new reaction, null to remove it (recipe-reactions UI-029). */
    onReact: (reaction: RecipeReaction | null) => void;
}

interface RecipeCardActionsProps extends RecipeCardActionHandlers {
    recipeId: string;
    title: string;
    published: boolean;
    /** The viewer's reaction as the card shows it, checked in the picker (recipe-reactions UI-024). */
    ownReaction: RecipeReaction | null;
    /** The trigger's id, so the page can return focus to it after the edit form (UI-027). */
    triggerId: string;
    onOpenChange: (open: boolean) => void;
}

/**
 * The card's ⋯ menu (docs/ui-specs/recipe-card-0-5-0.md UI-019, UI-022..UI-026; the item order of recipe-reactions UI-018).
 * «Поделиться» and «Группы…» are shown disabled. The confirmation and the reaction picker live outside the menu content,
 * which unmounts when the menu closes.
 */
export function RecipeCardActions({ recipeId, title, published, ownReaction, triggerId, onOpenChange, onEdit, onPublished, onReact }: RecipeCardActionsProps) {
    const trigger = useRef<HTMLButtonElement>(null);
    const [confirming, setConfirming] = useState(false);
    const [picking, setPicking] = useState(false);
    return <>
        <ActionMenu variant="card" label={`Действия: ${title}`} triggerRef={trigger} triggerId={triggerId} onOpenChange={onOpenChange}>
            <ActionMenuItem icon={SmilePlus} onSelect={() => setPicking(true)}>Поставить реакцию</ActionMenuItem>
            <ActionMenuItem icon={Link} disabled>Поделиться</ActionMenuItem>
            <ActionMenuItem icon={Pencil} onSelect={onEdit}>Изменить</ActionMenuItem>
            <ActionMenuItem icon={Folder} disabled>Группы…</ActionMenuItem>
            <ActionMenuItem icon={published ? EyeOff : Eye} onSelect={() => setConfirming(true)}>{published ? 'Скрыть' : 'Опубликовать'}</ActionMenuItem>
        </ActionMenu>
        <RecipePublicationDialog recipeId={recipeId} published={published} open={confirming} onOpenChange={setConfirming}
            returnFocus={trigger} onPublished={onPublished} />
        <ReactionPicker open={picking} onClose={() => setPicking(false)} anchor={trigger} title={title} own={ownReaction} onChoose={onReact} />
    </>;
}
