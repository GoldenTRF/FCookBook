import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { scrollBehavior } from '@/components/common/page-scroll';
import { checkWizard, createWizardStep } from '@/lib/recipe-wizard-validation';
import type { WizardStep } from '@/types/recipe-wizard';
import { StepEditor } from './StepEditor';
import { stepBodyId, stepMoveButtonId, type StepMove } from './wizard-focus';
import type { WizardStageProps } from './wizard-stage-props';

const ADD_STEP_ID = 'wizard-add-step';

/**
 * Stage «Шаги» (docs/ui-specs/create-recipe-steps.md UI-001…UI-031): the ordered step list, «Добавить шаг», moving,
 * deleting and splitting steps with a polite announcement. Description errors show live while typing (UI-017).
 */
export function StepsStage({ state, onStateChange }: WizardStageProps) {
    const { steps } = state;
    // UI-031: one polite region; every message is a new node, so a repeated identical text is announced again.
    const [announcement, setAnnouncement] = useState({ text: '', key: 0 });
    const announce = (text: string) => setAnnouncement(current => ({ text, key: current.key + 1 }));
    // The element to focus after the next render (UI-004, UI-020, UI-022), and whether to scroll it into view.
    const pendingFocus = useRef<{ id: string; scroll: boolean } | null>(null);

    useEffect(() => {
        const pending = pendingFocus.current;
        if (!pending) return;
        pendingFocus.current = null;
        const target = document.getElementById(pending.id);
        if (pending.scroll) target?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
        target?.focus();
    });

    const errors = checkWizard(state).errors;
    const bodyError = (stepId: string) => errors.find(error => error.field === `step:${stepId}:body`)?.message;
    const setSteps = (next: WizardStep[]) => onStateChange(current => ({ ...current, steps: next }));

    function add() {
        const step = createWizardStep();
        setSteps([...steps, step]);
        pendingFocus.current = { id: stepBodyId(step.id), scroll: true };
    }

    // UI-020, UI-021: focus stays on the pressed arrow, or moves to the other one when the step reaches an edge.
    function move(index: number, direction: StepMove) {
        const target = direction === 'up' ? index - 1 : index + 1;
        const next = [...steps];
        [next[index], next[target]] = [next[target], next[index]];
        setSteps(next);
        const atEdge = direction === 'up' ? target === 0 : target === next.length - 1;
        const focusMove: StepMove = atEdge ? (direction === 'up' ? 'down' : 'up') : direction;
        pendingFocus.current = { id: stepMoveButtonId(steps[index].id, focusMove), scroll: false };
        announce(`Шаг перемещён на позицию ${target + 1}`);
    }

    // UI-022: no confirmation; focus to the description now at that position, the new last one, or «Добавить шаг».
    function remove(index: number) {
        const next = steps.filter((_, position) => position !== index);
        setSteps(next);
        const focusStep = next.at(Math.min(index, next.length - 1));
        pendingFocus.current = { id: focusStep ? stepBodyId(focusStep.id) : ADD_STEP_ID, scroll: false };
        announce(`Шаг ${index + 1} удалён`);
    }

    // UI-025: paragraph 1 stays in this step, the rest become new steps right after it; the editor keeps the focus.
    function split(index: number, paragraphs: string[]) {
        const [first, ...rest] = paragraphs;
        const next = [...steps];
        next.splice(index, 1, { ...steps[index], body: first }, ...rest.map(body => createWizardStep(body)));
        setSteps(next);
        announce(`Создано шагов: ${rest.length}`);
    }

    return <div className="flex min-w-0 flex-col gap-4">
        <ol className="flex min-w-0 flex-col gap-3">
            {steps.map((step, index) => <StepEditor key={step.id} step={step} position={index + 1} isLast={index === steps.length - 1}
                bodyError={bodyError(step.id)} onMove={direction => move(index, direction)} onDelete={() => remove(index)} onSplit={paragraphs => split(index, paragraphs)}
                onChange={values => onStateChange(current => ({
                    ...current, steps: current.steps.map(item => item.id === step.id ? { ...item, ...values } : item)
                }))} />)}
        </ol>
        {/* UI-004: Outline with --card fill and --input border; full width 44 below lg, hug 40 on desktop. */}
        <Button id={ADD_STEP_ID} type="button" variant="outline" onClick={add}
            className="h-11 w-full gap-2 rounded-(--radius-control) border-input bg-card px-4 text-foreground lg:h-10 lg:w-fit">
            <Plus aria-hidden="true" className="size-4" />Добавить шаг
        </Button>
        <p role="status" className="sr-only">{announcement.text && <span key={announcement.key}>{announcement.text}</span>}</p>
    </div>;
}
