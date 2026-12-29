/** Id of a recipe card's ⋯ trigger, the focus target after the edit form opened from that card (recipe-card-0-5-0 UI-027). */
export const recipeCardActionsId = (recipeId: string) => `recipe-card-${recipeId}-actions`;
/** Id of a recipe card's ♥, the focus target after a card left «Избранное» (favourites-page UI-023). */
export const recipeCardFavouriteId = (recipeId: string) => `recipe-card-${recipeId}-favourite`;
/** Id of a recipe card's title, normal or ghost; the card is found by it when focus moves to a neighbouring card. */
export const recipeCardTitleId = (recipeId: string) => `recipe-card-${recipeId}-title`;
/** The first focusable element of a card in DOM order (the link of a normal card, the ♥ or button of a ghost), or null. */
export const recipeCardFirstControl = (recipeId: string) => document.getElementById(recipeCardTitleId(recipeId))
    ?.closest('[data-slot="recipe-card"]')?.querySelector<HTMLElement>('a[href], button:not(:disabled)') ?? null;
