import { useState } from 'react';
import { WIZARD_UNIT_NONE, WIZARD_UNIT_TO_TASTE, type WizardUnit } from '@/lib/recipe-wizard-parse';

/**
 * create-recipe-ingredients UI-037: the two units set most recently on any row in this session («по вкусу» and «—»
 * excluded), newest first. The wizard holds it, so it lasts for one opening, not one stage mount.
 */
export function useRecentUnits() {
    const [recentUnits, setRecentUnits] = useState<readonly WizardUnit[]>([]);
    function rememberUnit(unit: WizardUnit) {
        if (unit === WIZARD_UNIT_TO_TASTE || unit === WIZARD_UNIT_NONE) return;
        setRecentUnits(current => [unit, ...current.filter(item => item !== unit)].slice(0, 2));
    }
    return { recentUnits, rememberUnit };
}
