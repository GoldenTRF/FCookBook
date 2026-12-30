import type { ToastMessage } from '@/components/common/useToasts';
import { RecipeImageValidationError } from '@/lib/recipe-image-processing';
import { RecipeGroupFullError, RecipeGroupUnavailableError } from '@/services/recipes';
import type { RecipeWizardSaveFailure } from './wizard/RecipeWizard';

// Shared by the create (CreateRecipeProvider) and edit (RecipeEditHost) hosts of the wizard.
export const photoNotSavedNotice: ToastMessage = { message: 'Рецепт сохранён, но фото не загружено', tone: 'info' };

// create-recipe-wizard UI-055 and the owner decisions of 2026-12-29 (#195): why nothing was stored.
export function saveFailure(error: unknown): RecipeWizardSaveFailure {
    if (error instanceof RecipeImageValidationError) return { kind: 'photo-rejected' };
    if (error instanceof RecipeGroupUnavailableError) return { kind: 'notice', message: 'Одна из выбранных групп удалена. Выберите группы заново.', refreshGroups: true };
    if (error instanceof RecipeGroupFullError) return { kind: 'notice', message: 'Одна из выбранных групп уже заполнена. Выберите группы заново.', refreshGroups: true };
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23503') {
        return { kind: 'notice', message: 'Ингредиент больше недоступен. Удалите или замените его и сохраните рецепт снова.' };
    }
    return { kind: 'notice', message: 'Не удалось сохранить рецепт. Попробуйте ещё раз.' };
}
