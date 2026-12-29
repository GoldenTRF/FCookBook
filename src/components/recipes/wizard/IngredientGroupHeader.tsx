import type { MouseEvent } from 'react';
import { ArrowDown, ArrowUp, Trash2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { WizardFieldMessage, WizardLabel, wizardInputClass } from './wizard-field';
import { groupMoveButtonId, wizardFieldElementId, type StepMove } from './wizard-focus';

interface IngredientGroupHeaderProps {
    groupId: string;
    name: string;
    /** 1-based position: names an unnamed group «Группа N» (UI-032). */
    position: number;
    isLast: boolean;
    desktop: boolean;
    /** UI-029: the name error from the last check or blur. */
    error?: string;
    /** UI-003: group 1 just received the earlier ungrouped rows. */
    showHint: boolean;
    onNameChange(name: string): void;
    onNameBlur(): void;
    onMove(move: StepMove): void;
    /** The delete button was pressed (UI-033, UI-034). */
    onDelete(event: MouseEvent<HTMLButtonElement>): void;
}

/** The name an unnamed group goes by in labels (UI-032). */
const groupDisplayName = (name: string, position: number) => name.trim() || `Группа ${position}`;

/**
 * Ingredient Group header (create-recipe-ingredients UI-027…UI-029, UI-031, UI-032): the required name with Ghost Icon
 * ↑ ↓ delete, on the label's row below lg (44) and on the input's line on desktop (40), then «Ингредиенты группы».
 */
export function IngredientGroupHeader(props: IngredientGroupHeaderProps) {
    const { groupId, name, position, isLast, desktop, error, showHint, onNameChange, onNameBlur, onMove, onDelete } = props;
    const id = wizardFieldElementId(`group:${groupId}:name`);
    const errorId = `${id}-error`;
    const hintId = `${id}-hint`;
    const describedBy = [showHint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
    const title = groupDisplayName(name, position);
    const action = (Icon: LucideIcon, label: string, onClick: (event: MouseEvent<HTMLButtonElement>) => void, options: { id?: string; disabled?: boolean } = {}) =>
        <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick} {...options}
            className="size-11 shrink-0 rounded-[7px] text-foreground lg:size-10 lg:rounded-(--radius-control)">
            <Icon aria-hidden="true" className="size-5" />
        </Button>;
    const actions = <>
        {action(ArrowUp, `Переместить группу «${title}» выше`, () => onMove('up'), { id: groupMoveButtonId(groupId, 'up'), disabled: position === 1 })}
        {action(ArrowDown, `Переместить группу «${title}» ниже`, () => onMove('down'), { id: groupMoveButtonId(groupId, 'down'), disabled: isLast })}
        {action(Trash2, `Удалить группу «${title}»`, onDelete)}
    </>;
    const label = <WizardLabel htmlFor={id} required className="min-w-0 flex-1">Название группы</WizardLabel>;
    const input = <Input id={id} value={name} required aria-invalid={error ? true : undefined} aria-describedby={describedBy}
        className={cn(wizardInputClass, 'min-w-0 flex-1')} onChange={event => onNameChange(event.target.value)} onBlur={onNameBlur} />;
    return <div className="flex min-w-0 flex-col gap-2">
        {desktop
            ? <>{label}<div className="flex min-w-0 items-center gap-1">{input}{actions}</div></>
            : <><div className="flex min-w-0 items-center gap-1">{label}{actions}</div>{input}</>}
        {showHint && <p id={hintId} className="text-sm text-muted-foreground">Ингредиенты, добавленные раньше, теперь в этой группе. Назовите её.</p>}
        {error && <WizardFieldMessage id={errorId}>{error}</WizardFieldMessage>}
        <p className="text-sm text-muted-foreground">Ингредиенты группы</p>
    </div>;
}
