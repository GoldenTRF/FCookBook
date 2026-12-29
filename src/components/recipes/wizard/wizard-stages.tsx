import type { ComponentType } from 'react';
import { ChefHat, CircleCheck, FileText, ShoppingBasket, type LucideIcon } from 'lucide-react';
import type { WizardStage } from '@/types/recipe-wizard';
import { DoneStage } from './DoneStage';
import { IngredientsStage } from './IngredientsStage';
import { MainStage } from './MainStage';
import { StepsStage } from './StepsStage';
import type { WizardStageProps } from './wizard-stage-props';

/** One stage: tab label (UI-012), h2 heading and icon (UI-017), content component. */
export interface WizardStageEntry {
    tab: string;
    heading: string;
    icon: LucideIcon;
    Content: ComponentType<WizardStageProps>;
}

// One entry per line: issues #190, #193 and #194 each replace only their own entry. The Состав and Шаги icons are
// placeholders until their specs define them (UI-017).
export const wizardStages: Record<WizardStage, WizardStageEntry> = {
    main: { tab: 'Основное', heading: 'Основное', icon: FileText, Content: MainStage },
    ingredients: { tab: 'Состав', heading: 'Ингредиенты', icon: ShoppingBasket, Content: IngredientsStage },
    steps: { tab: 'Шаги', heading: 'Приготовление', icon: ChefHat, Content: StepsStage },
    done: { tab: 'Готово', heading: 'Готово', icon: CircleCheck, Content: DoneStage },
};
