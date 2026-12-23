import { useRef, useState } from 'react';
import { Eye, EyeOff, Folder, Link, Pencil } from 'lucide-react';
import { ActionMenu, ActionMenuItem } from '@/components/common/ActionMenu';
import { RecipePublicationDialog } from './RecipePublicationDialog';

/** What the page does for the card's own-recipe actions. */
export interface RecipeCardActionHandlers {
    /** «Изменить»: open the edit form, returning to the list (UI-027). */
    onEdit: () => void;
    /** A publication change was stored; `published` is the stored status (UI-032). */
    onPublished: (published: boolean) => void;
}

interface RecipeCardActionsProps extends RecipeCardActionHandlers {
    recipeId: string;
    title: string;
    published: boolean;
    /** The trigger's id, so the page can return focus to it after the edit form (UI-027). */
    triggerId: string;
    onOpenChange: (open: boolean) => void;
}

/**
 * The card's ⋯ menu (docs/ui-specs/recipe-card-0-5-0.md UI-019, UI-022..UI-026). «Поделиться» and «Группы…» are shown
 * disabled. The confirmation lives outside the menu content, which unmounts when the menu closes.
 */
export function RecipeCardActions({ recipeId, title, published, triggerId, onOpenChange, onEdit, onPublished }: RecipeCardActionsProps) {
    const trigger = useRef<HTMLButtonElement>(null);
    const [confirming, setConfirming] = useState(false);
    return <>
        <ActionMenu variant="card" label={`Действия: ${title}`} triggerRef={trigger} triggerId={triggerId} onOpenChange={onOpenChange}>
            <ActionMenuItem icon={Link} disabled>Поделиться</ActionMenuItem>
            <ActionMenuItem icon={Pencil} onSelect={onEdit}>Изменить</ActionMenuItem>
            <ActionMenuItem icon={Folder} disabled>Группы…</ActionMenuItem>
            <ActionMenuItem icon={published ? EyeOff : Eye} onSelect={() => setConfirming(true)}>{published ? 'Скрыть' : 'Опубликовать'}</ActionMenuItem>
        </ActionMenu>
        <RecipePublicationDialog recipeId={recipeId} published={published} open={confirming} onOpenChange={setConfirming}
            returnFocus={trigger} onPublished={onPublished} />
    </>;
}
