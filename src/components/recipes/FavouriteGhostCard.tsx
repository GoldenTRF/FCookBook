import type { UnavailableRecipe } from '@/types/recipes';
import { RecipeGhostCard } from './RecipeGhostCard';

// docs/ui-specs/favourites-ghost-card.md UI-007, UI-008, UI-011: the ghost of «Избранное» keeps its ♥ and removes after
// «Убрать из избранного?».
const favouritesCopy = {
    action: 'Убрать из избранного',
    title: 'Убрать из избранного?',
    description: 'Карточку можно убрать из избранного или оставить. Если автор снова опубликует рецепт, она снова откроется.',
    confirm: 'Удалить'
};

export function FavouriteGhostCard({ recipe, onRemove }: { recipe: UnavailableRecipe; onRemove: () => void }) {
    return <RecipeGhostCard recipe={recipe} copy={favouritesCopy} favourite onRemove={onRemove} />;
}
