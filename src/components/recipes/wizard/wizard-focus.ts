import type { WizardFieldId } from '@/types/recipe-wizard';

/** The id of the error summary: the focus target after a failed full save (UI-031). */
export const ERROR_SUMMARY_ID = 'wizard-error-summary';

/** The DOM id of a field's focus target, `wizard-title` for `title` (UI-028, UI-033); stages without the field fall back to their h2. */
export const wizardFieldElementId = (field: WizardFieldId) => `wizard-${field}`;

export type StepMove = 'up' | 'down';

/** Focus targets of a step (create-recipe-steps UI-014, UI-020): its description (the summary target) and its arrows. */
export const stepBodyId = (stepId: string) => wizardFieldElementId(`step:${stepId}:body`);
export const stepMoveButtonId = (stepId: string, move: StepMove) => `wizard-step-${stepId}-${move}`;
