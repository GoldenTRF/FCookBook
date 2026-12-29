import { ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { WIZARD_STAGES, type WizardStage } from '@/types/recipe-wizard';
import type { WizardLayout } from './StageTabs';

export interface WizardBottomBarProps {
    stage: WizardStage;
    layout: WizardLayout;
    /** A save is running (UI-052): «Сохранение…» busy and disabled, «Назад» inactive. */
    saving?: boolean;
    onBack(): void;
    /** «Далее» on stages 1–3 (UI-027). */
    onNext(): void;
    /** «Сохранить рецепт» on stage 4 (UI-030). */
    onSave(): void;
    /** The stage-4 label; edit mode «Сохранить изменения» (edit UI-017). */
    saveLabel?: string;
}

/** Wizard Bottom Bar (create-recipe-wizard UI-021…UI-024): step label, «Назад» from stage 2 and the primary action. */
export function WizardBottomBar({ stage, layout, saving = false, onBack, onNext, onSave, saveLabel = 'Сохранить рецепт' }: WizardBottomBarProps) {
    const index = WIZARD_STAGES.indexOf(stage);
    const last = index === WIZARD_STAGES.length - 1;
    const height = layout === 'desktop' ? 'h-10' : 'h-11';
    const label = <p className="text-center text-sm text-muted-foreground">{`Этап ${index + 1} из ${WIZARD_STAGES.length}`}</p>;
    // UI-023: never the close dialog, only the previous stage.
    const back = index > 0 && <Button type="button" variant="outline" className={height} onClick={onBack} disabled={saving}>Назад</Button>;
    const primary = <Button type="button" className={cn(height, layout === 'mobile' && 'flex-1')} onClick={last ? onSave : onNext}
        disabled={saving} aria-busy={saving || undefined}>
        {saving ? <><Loader2 aria-hidden="true" className="size-4 animate-spin" />Сохранение…</>
            : last ? saveLabel : <>Далее<ArrowRight aria-hidden="true" className="size-4" /></>}
    </Button>;

    if (layout === 'desktop') return <div data-slot="wizard-bottom-bar" className="sticky bottom-0 z-10 -mx-8 bg-background px-8 py-3 shadow-(--shadow-bar-up)">
        <div className="mx-auto grid w-full max-w-200 grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="flex">{back}</div>
            {label}
            <div className="flex justify-end">{primary}</div>
        </div>
    </div>;

    return <div data-slot="wizard-bottom-bar" className="sticky bottom-0 z-10 flex flex-col gap-2 bg-background px-4 pt-2 pb-3 shadow-(--shadow-bar-up)">
        {label}
        <div className="mx-auto flex w-full gap-2 md:max-w-160">{back}{primary}</div>
    </div>;
}
