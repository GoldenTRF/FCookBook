import type { WizardFieldError, WizardFieldId } from '@/types/recipe-wizard';

/** The id of the error summary: the focus target after a failed full save (UI-031). */
export const ERROR_SUMMARY_ID = 'wizard-error-summary';

/** The DOM id of a field's focus target, `wizard-title` for `title` (UI-028, UI-033); stages without the field fall back to their h2. */
export const wizardFieldElementId = (field: WizardFieldId) => `wizard-${field}`;

/** The message of a field's error, if the last check found one (UI-040). */
export const fieldErrorMessage = (errors: readonly WizardFieldError[], field: WizardFieldId) => errors.find(error => error.field === field)?.message;
