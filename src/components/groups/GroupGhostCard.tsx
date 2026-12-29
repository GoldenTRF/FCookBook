import { RecipeGhostCard } from '@/components/recipes/RecipeGhostCard';
import type { UnavailableRecipe } from '@/types/recipes';

interface GroupGhostCardProps {
    recipe: UnavailableRecipe;
    groupName: string;
    /** «Убрать» was confirmed; the group page removes the entry (UI-011). */
    onRemove: () => void;
}

/** A ghost on the group page (docs/ui-specs/group-ghost-card.md UI-006 … UI-010): no ♥, removal from the group only. */
export function GroupGhostCard({ recipe, groupName, onRemove }: GroupGhostCardProps) {
    const copy = {
        action: 'Убрать из группы',
        title: 'Убрать из группы?',
        description: `Карточку «${recipe.title}» можно убрать из группы «${groupName}» или оставить. Если автор снова опубликует рецепт, она снова откроется.`,
        confirm: 'Убрать'
    };
    return <RecipeGhostCard recipe={recipe} copy={copy} onRemove={onRemove} />;
}
