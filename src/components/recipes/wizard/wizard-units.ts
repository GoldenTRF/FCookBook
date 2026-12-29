import { WIZARD_UNITS, type WizardUnit } from '@/lib/recipe-wizard-parse';

const units: readonly string[] = WIZARD_UNITS;

export const isWizardUnit = (unit: string): unit is WizardUnit => units.includes(unit);

/** A row's stored unit outside the unit list, e.g. «стакан» (create-recipe-wizard-edit UI-011), or null. */
export const unitOutsideList = (unit: string): string | null => isWizardUnit(unit) ? null : unit;
