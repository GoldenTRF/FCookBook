// Which recipe list the list, detail and editor routes belong to (issue #48): every return path stays in its scope.
export const recipeScopes = {
    all: { path: '/recipes', title: 'Все рецепты', empty: 'Пока нет рецептов' },
    mine: { path: '/my-recipes', title: 'Мои рецепты', empty: 'У вас пока нет рецептов' }
} as const;

export type RecipeScope = keyof typeof recipeScopes;

/**
 * The list a recipe page or edit form belongs to: cards link to `<path>/:id`, the back link shows `title` and returns to
 * `path`. One of the scopes above, or a group page (`/groups/:groupId`, owner decision 2026-12-27, issue #173).
 */
export interface RecipeListPlace { path: string; title: string }
