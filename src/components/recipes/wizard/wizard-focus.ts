import type { WizardFieldError, WizardFieldId } from '@/types/recipe-wizard';

/** The id of the error summary: the focus target after a failed full save (UI-031). */
export const ERROR_SUMMARY_ID = 'wizard-error-summary';

/** The DOM id of a field's focus target, `wizard-title` for `title` (UI-028, UI-033); stages without the field fall back to their h2. */
export const wizardFieldElementId = (field: WizardFieldId) => `wizard-${field}`;

/**
 * The element a focus target id points to. `wizard-ingredients` (UI-055) exists only in an ungrouped list; in a grouped
 * list it resolves to the first Quick Entry of the stage, the first group's.
 */
export function wizardFocusTarget(id: string): HTMLElement | null {
    const element = document.getElementById(id);
    if (element || id !== wizardFieldElementId('ingredients')) return element;
    return document.querySelector<HTMLElement>('[data-wizard-quick-entry]');
}

/** The message of a field's error, if the last check found one (UI-040). */
export const fieldErrorMessage = (errors: readonly WizardFieldError[], field: WizardFieldId) => errors.find(error => error.field === field)?.message;

export type StepMove = 'up' | 'down';

/** Focus targets of a step (create-recipe-steps UI-014, UI-020): its description (the summary target) and its arrows. */
export const stepBodyId = (stepId: string) => wizardFieldElementId(`step:${stepId}:body`);
export const stepMoveButtonId = (stepId: string, move: StepMove) => `wizard-step-${stepId}-${move}`;

/** Focus targets of an ingredient group's header buttons (create-recipe-ingredients UI-031, UI-034). */
export const groupMoveButtonId = (groupId: string, move: StepMove) => `wizard-group-${groupId}-${move}`;

/** The ⋯ button of an ingredient row, the focus target after deleting or moving a row (create-recipe-ingredients UI-026). */
export const ingredientActionsId = (rowId: string) => `wizard-ingredient-${rowId}-actions`;
