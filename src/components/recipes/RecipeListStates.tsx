import { SearchX } from 'lucide-react';
import { GroupStateBlock, groupStateTitleClass } from '@/components/groups/GroupStateBlock';
import { Button } from '@/components/ui/button';

/** The state block button (favourites-page UI-033): 44px below 768px and 40px from 768px, padded 16px. */
export const recipeStateButtonClass = 'mt-2 h-11 gap-2 rounded-(--radius-control) px-4 md:h-10';

/**
 * No results on every recipe list (recipe-list-states UI-002, UI-003): the page has recipes, but none matches its filters.
 * `onReset` empties the page's filter selections and nothing else (UI-004).
 */
export function RecipeListNoResults({ onReset }: { onReset: () => void }) {
    return <GroupStateBlock>
        <SearchX aria-hidden="true" className="size-6 text-icon" />
        <h2 className={groupStateTitleClass}>Ничего не найдено</h2>
        <p className="text-sm text-muted-foreground">Нет рецептов по выбранным фильтрам.</p>
        <Button variant="outline" onClick={onReset} className={recipeStateButtonClass}>Сбросить фильтры</Button>
    </GroupStateBlock>;
}
