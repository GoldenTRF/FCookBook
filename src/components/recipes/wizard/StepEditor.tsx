import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Trash2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RECIPE_STEP_BODY_MAX_LENGTH, RECIPE_STEP_TITLE_MAX_LENGTH } from '@/lib/recipe-rules';
import { splitStepText } from '@/lib/recipe-wizard-parse';
import { cn } from '@/lib/utils';
import type { WizardStep } from '@/types/recipe-wizard';
import { WizardFieldMessage, WizardLabel, wizardAreaClass, wizardInputClass } from './wizard-field';
import { StepSplitNotice } from './StepSplitNotice';
import { stepBodyId, stepMoveButtonId, wizardFieldElementId, type StepMove } from './wizard-focus';

// UI-013, UI-014, UI-017: at least 132 / 120 high and growing with the content, with the wizard text area looks.
const areaClass = cn(wizardAreaClass, 'min-h-33 field-sizing-content lg:min-h-30');

interface StepEditorProps {
    step: WizardStep;
    /** 1-based position in the list. */
    position: number;
    isLast: boolean;
    /** The description error (UI-017), shown live. */
    bodyError?: string;
    onChange(values: Partial<Pick<WizardStep, 'title' | 'body'>>): void;
    onMove(move: StepMove): void;
    onDelete(): void;
    /** «Разбить» (UI-025) with the paragraphs of the description, 2 or more. */
    onSplit(paragraphs: string[]): void;
}

/**
 * One step of «Шаги» (create-recipe-steps UI-005…UI-017, UI-023…UI-027): header with number and actions, title,
 * description and the paste-split notice.
 */
export function StepEditor({ step, position, isLast, bodyError, onChange, onMove, onDelete, onSplit }: StepEditorProps) {
    const bodyRef = useRef<HTMLTextAreaElement>(null);
    // UI-023, UI-027: set by a paste, read by the change it causes; the notice lives until the next input or a choice.
    // A key press clears it (a paste that changes nothing leaves it set; Ctrl/Cmd+V presses its key before the paste).
    const pasted = useRef(false);
    const [offerSplit, setOfferSplit] = useState(false);
    const paragraphs = offerSplit ? splitStepText(step.body) : [];
    const closeSplit = (split: boolean) => {
        if (split) onSplit(paragraphs);
        setOfferSplit(false);
        bodyRef.current?.focus();
    };
    const titleId = wizardFieldElementId(`step:${step.id}:title`);
    const bodyId = stepBodyId(step.id);
    const bodyLength = step.body.trim().length;
    const action = (Icon: LucideIcon, label: string, onClick: () => void, options: { id?: string; disabled?: boolean } = {}) =>
        <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick} {...options}
            className="size-11 rounded-[7px] text-foreground lg:size-10 lg:rounded-(--radius-control)">
            <Icon aria-hidden="true" className="size-5" />
        </Button>;
    return <li className="flex min-w-0 flex-col gap-3 rounded-[calc(var(--radius)-2px)] bg-sidebar p-3 lg:p-4">
        {/* UI-006…UI-010: the grip of the design is not rendered. */}
        <div className="flex h-11 items-center gap-1 lg:h-10">
            <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{position}</span>
            <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">Шаг {position}</span>
            <div className="flex shrink-0">
                {action(ArrowUp, `Переместить шаг ${position} выше`, () => onMove('up'), { id: stepMoveButtonId(step.id, 'up'), disabled: position === 1 })}
                {action(ArrowDown, `Переместить шаг ${position} ниже`, () => onMove('down'), { id: stepMoveButtonId(step.id, 'down'), disabled: isLast })}
                {action(Trash2, `Удалить шаг ${position}`, onDelete)}
            </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
            <WizardLabel htmlFor={titleId}>Название шага</WizardLabel>
            {/* UI-012: cut at 50 as typed or pasted; the counter sits inside the field. */}
            <div className="relative">
                <Input id={titleId} value={step.title} maxLength={RECIPE_STEP_TITLE_MAX_LENGTH} placeholder="Например, Тесто"
                    aria-describedby={`${titleId}-counter`} className={cn(wizardInputClass, 'pr-16')}
                    onChange={event => onChange({ title: event.target.value.slice(0, RECIPE_STEP_TITLE_MAX_LENGTH) })} />
                <span id={`${titleId}-counter`} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                    {step.title.length}/{RECIPE_STEP_TITLE_MAX_LENGTH}
                </span>
            </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
            {/* UI-013, UI-015: no visible label and no hard cap. */}
            <textarea id={bodyId} value={step.body} aria-label={`Описание шага ${position}`} placeholder="Опишите, что нужно сделать"
                aria-invalid={bodyError ? true : undefined} aria-describedby={[bodyError && `${bodyId}-error`, `${bodyId}-counter`].filter(Boolean).join(' ')}
                className={areaClass} ref={bodyRef} onPaste={() => { pasted.current = true; }} onKeyDown={() => { pasted.current = false; }}
                onChange={event => {
                    setOfferSplit(pasted.current && splitStepText(event.target.value).length > 1);
                    pasted.current = false;
                    onChange({ body: event.target.value });
                }} />
            {/* UI-016, UI-017: the footer row, the error at the left and the counter of the trimmed value at the right. */}
            <div className="flex h-11 items-center gap-3 lg:h-6">
                {bodyError && <WizardFieldMessage id={`${bodyId}-error`}>{bodyError}</WizardFieldMessage>}
                <span id={`${bodyId}-counter`} className={cn('ml-auto shrink-0 text-xs', bodyError ? 'text-destructive' : 'text-muted-foreground')}>
                    {bodyLength}/{RECIPE_STEP_BODY_MAX_LENGTH}
                </span>
            </div>
        </div>
        {paragraphs.length > 1 && <StepSplitNotice count={paragraphs.length} onSplit={() => closeSplit(true)} onKeep={() => closeSplit(false)} />}
    </li>;
}
