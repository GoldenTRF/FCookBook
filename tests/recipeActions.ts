import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

type User = ReturnType<typeof userEvent.setup>;

// docs/ui-specs/recipe-context-menu.md: edit and delete are reached through the "⋯" menu in the recipe page header.
export const recipeActionsLabel = 'Действия с рецептом';
export const recipeActionsTrigger = (page: HTMLElement) => within(page).getByRole('button', { name: recipeActionsLabel });

/** Opens the recipe page's action menu and picks one of its items (UI-011, UI-012). */
export async function chooseRecipeAction(user: User, page: HTMLElement, action: 'Изменить' | 'Удалить') {
    await user.click(recipeActionsTrigger(page));
    await user.click(await screen.findByRole('menuitem', { name: action }));
}
