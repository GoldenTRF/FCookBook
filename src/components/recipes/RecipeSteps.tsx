import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode, Ref } from 'react';
import { cn } from '@/lib/utils';
import type { RecipeStep } from '@/types/recipes';
import { EmptyNote, RoundCheck, SectionHeading } from './recipe-page-parts';
import { useStoredChecks } from './useStoredChecks';

interface RecipeStepsProps {
    recipeId: string;
    steps: RecipeStep[];
    headingRef?: Ref<HTMLHeadingElement>;
    /** Dish types and groups: part of the «Приготовление» block, after the steps (UI-043, UI-044). */
    children?: ReactNode;
    className?: string;
}

const stepName = (step: RecipeStep, position: number) => step.title ? `Шаг ${position}: ${step.title}` : `Шаг ${position}`;

/**
 * The «Приготовление» block (recipe-page-0-5-0 UI-033..UI-042, owner amendment 2026-12-24 to UI-038): each step is one
 * checkbox; the first not-done step is current; a done step collapses to one line and is unmarked by activating it again.
 * Done steps are kept per device (UI-042); the expanded state of a done step is not.
 */
export function RecipeSteps({ recipeId, steps, headingRef, children, className }: RecipeStepsProps) {
    const headingId = useId();
    const checks = useStoredChecks(`fcookbook:recipe-steps:${recipeId}`, steps.map(step => [step.title, step.body]));
    const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());
    const rows = useRef(new Map<number, HTMLDivElement>());
    const done = (index: number) => checks.checked.has(index);
    const current = steps.findIndex((_, index) => !done(index));
    const doneCount = steps.filter((_, index) => done(index)).length;
    function toggle(index: number) {
        const marking = !done(index);
        checks.toggle(index);
        // UI-035: after marking, focus goes to the first not-done step, or stays when none is left; UI-038: an unmarked step
        // keeps focus. Each step keeps one checkbox element in both states, so the target exists already.
        const next = marking ? steps.findIndex((_, position) => position !== index && !done(position)) : index;
        rows.current.get(next === -1 ? index : next)?.focus();
        if (!marking) setExpanded(previous => { const rest = new Set(previous); rest.delete(index); return rest; });
    }
    function switchText(index: number) {
        setExpanded(previous => {
            const next = new Set(previous);
            if (next.has(index)) next.delete(index); else next.add(index);
            return next;
        });
    }
    return <section id="cooking" aria-labelledby={headingId} className={cn('flex flex-col', className)}>
        <SectionHeading id={headingId} headingRef={headingRef} counter={steps.length > 0 ? doneCount === steps.length
            ? { text: 'Все шаги выполнены', done: true } : { text: `Выполнено ${doneCount} из ${steps.length}`, done: false } : undefined}>Приготовление</SectionHeading>
        <div className="mt-4">
            {steps.length === 0 ? <EmptyNote>Шаги не добавлены</EmptyNote>
                : <ol role="list" className="flex flex-col gap-1">
                    {steps.map((step, index) => <li key={index}>
                        <StepItem step={step} position={index + 1} status={done(index) ? 'done' : index === current ? 'current' : 'next'}
                            expanded={expanded.has(index)} onToggle={() => toggle(index)} onSwitchText={() => switchText(index)}
                            rowRef={element => { if (element) rows.current.set(index, element); else rows.current.delete(index); }} />
                    </li>)}
                </ol>}
        </div>
        {children}
    </section>;
}

interface StepItemProps {
    step: RecipeStep;
    position: number;
    status: 'current' | 'next' | 'done';
    expanded: boolean;
    onToggle: () => void;
    onSwitchText: () => void;
    rowRef: Ref<HTMLDivElement>;
}
const stepRowClass = 'cursor-pointer outline-none select-none hover:bg-sidebar-hover active:bg-accent-pressed '
    + 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
function StepItem({ step, position, status, expanded, onToggle, onSwitchText, rowRef }: StepItemProps) {
    const textId = useId();
    const bodyId = useId();
    function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        if (!event.repeat) onToggle();
    }
    const isDone = status === 'done';
    const current = status === 'current';
    const checkbox = <div ref={rowRef} role="checkbox" aria-checked={isDone} aria-label={stepName(step, position)} tabIndex={0}
        // Checkbox children are presentational: the body of a not-done step reaches assistive technology as the description.
        aria-describedby={isDone ? undefined : bodyId} onClick={onToggle} onKeyDown={onKeyDown}
        className={isDone
            // UI-036: one 44px line; UI-075: the collapse animates only without reduced motion.
            ? cn(stepRowClass, 'flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-[8px] pr-2',
                'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150')
            : cn(stepRowClass, 'flex min-w-0 flex-1 items-start gap-4 rounded-[12px] p-2 pr-3', current && 'bg-sidebar')}>
        {isDone ? <>
            <span className="grid size-11 shrink-0 place-items-center"><RoundCheck checked size="md" /></span>
            <span className="min-w-0 flex-1 truncate text-base text-muted-foreground line-through lg:text-sm">{step.title || firstLine(step.body)}</span>
        </> : <>
            <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold',
                current ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}>{position}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1 text-base text-foreground lg:text-sm">
                {step.title && <span className="font-semibold wrap-anywhere">{step.title}</span>}
                <span id={bodyId} className="whitespace-pre-line wrap-anywhere">{step.body}</span>
            </span>
            <span className="flex h-7 items-center"><RoundCheck checked={false} size="md" ring={current ? 'border-2 border-primary' : undefined} /></span>
        </>}
    </div>;
    // The checkbox stays the same element in every status, so focus survives marking and unmarking.
    return <>
        <div className="flex items-center gap-2">
            {checkbox}
            {isDone && <button type="button" aria-expanded={expanded} aria-controls={textId} onClick={onSwitchText}
                className="min-h-11 shrink-0 rounded-[8px] px-3 text-sm font-medium text-secondary-foreground hover:bg-sidebar-hover active:bg-accent-pressed">
                {expanded ? 'Скрыть' : 'Показать'}
            </button>}
        </div>
        {isDone && <div id={textId} hidden={!expanded} className="pb-2 pl-12 text-base whitespace-pre-line wrap-anywhere text-muted-foreground lg:text-sm">
            {expanded && step.body}
        </div>}
    </>;
}

function firstLine(text: string) {
    return text.split('\n').find(line => line.trim())?.trim() ?? '';
}
