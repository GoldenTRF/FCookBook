import { checkWizard } from '@/lib/recipe-wizard-validation';
import type { WizardStage, WizardState } from '@/types/recipe-wizard';

/** The Done or Error look of a Stage Tab (create-recipe-wizard UI-014). */
export type StageStatus = 'done' | 'error';

/**
 * UI-015, UI-031: only stages whose check has run get a status, derived from the current values of the full check (it
 * alone holds the «Шаги» and «Готово» rules), so an Error turns into Done as soon as the stage's last error is fixed.
 */
export function stageStatuses(state: WizardState, checked: readonly WizardStage[]): Partial<Record<WizardStage, StageStatus>> {
    const { errors } = checkWizard(state);
    const statuses: Partial<Record<WizardStage, StageStatus>> = {};
    for (const stage of checked) statuses[stage] = errors.some(error => error.stage === stage) ? 'error' : 'done';
    return statuses;
}
