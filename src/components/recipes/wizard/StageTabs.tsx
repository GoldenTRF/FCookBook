import { Check, CircleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WIZARD_STAGES, type WizardStage } from '@/types/recipe-wizard';
import { wizardStages } from './wizard-stages';
import type { StageStatus } from './wizard-stage-status';

export type WizardLayout = 'mobile' | 'desktop';

export interface StageTabsProps {
    current: WizardStage;
    statuses: Partial<Record<WizardStage, StageStatus>>;
    layout: WizardLayout;
    onSelect(stage: WizardStage): void;
    /** While a save runs (UI-052). */
    disabled?: boolean;
}

// UI-012, UI-013: below lg the icon slot sits above the label; on desktop the icon is left of it.
const tabLayoutClass = { mobile: 'h-11 flex-col p-1', desktop: 'h-10 px-3' } as const;

function labelClass(status: StageStatus | undefined, current: boolean) {
    if (status === 'error') return 'font-medium text-destructive';
    if (current) return 'font-medium text-foreground';
    return status === 'done' ? 'text-secondary-foreground' : 'text-muted-foreground';
}

/** Stage Tabs (create-recipe-wizard UI-012…UI-014, UI-016): free switching, no validation. */
export function StageTabs({ current, statuses, layout, onSelect, disabled = false }: StageTabsProps) {
    return <ol className="flex border-b border-border">
        {WIZARD_STAGES.map(stage => {
            const status = statuses[stage];
            const isCurrent = stage === current;
            return <li key={stage} className="min-w-0 flex-1">
                <button type="button" aria-current={isCurrent ? 'step' : undefined} onClick={() => onSelect(stage)} disabled={disabled}
                    className={cn('relative flex w-full min-w-0 items-center justify-center gap-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:opacity-50',
                        tabLayoutClass[layout], labelClass(status, isCurrent))}>
                    {(status || layout === 'mobile') && <span data-slot="tab-status" className="flex size-3.5 shrink-0">
                        {status === 'done' && <Check aria-hidden="true" className="size-3.5 text-primary" />}
                        {status === 'error' && <CircleAlert aria-hidden="true" className="size-3.5 text-destructive" />}
                    </span>}
                    <span className="max-w-full min-w-0 truncate">{wizardStages[stage].tab}</span>
                    {isCurrent && <span data-slot="tab-indicator" aria-hidden="true"
                        className={cn('absolute inset-x-0 bottom-0 h-0.5', status === 'error' ? 'bg-destructive' : 'bg-foreground')} />}
                </button>
            </li>;
        })}
    </ol>;
}
