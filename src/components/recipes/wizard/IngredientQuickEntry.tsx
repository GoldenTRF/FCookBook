import { useRef, useState, type KeyboardEvent } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { parseIngredientLine, WIZARD_UNIT_TO_TASTE, type ParsedIngredient } from '@/lib/recipe-wizard-parse';
import type { WizardIngredientRow } from '@/types/recipe-wizard';
import { createWizardId } from '@/lib/recipe-wizard-validation';
import { cn } from '@/lib/utils';
import { wizardInputClass } from './wizard-field';

interface IngredientQuickEntryProps {
    /** The DOM id of the field (UI-055: the first Quick Entry is the focus target of «Добавьте хотя бы один ингредиент»). */
    id: string;
    /** The ids (space-separated) of the messages the field refers to while it has an error (UI-030, UI-055). */
    errorId?: string;
    /** A new row from the parsed line. */
    onAdd(row: WizardIngredientRow): void;
    /** UI-019: the text for the stage's polite live region. */
    announce(text: string): void;
}

/** UI-012, UI-019: a parsed line as a new row; quantity with a decimal comma, no recognised unit is «—». */
function rowFromParsed(parsed: ParsedIngredient): WizardIngredientRow {
    return {
        id: createWizardId(), name: parsed.name, quantity: parsed.quantity === null ? '' : String(parsed.quantity).replace('.', ','),
        unit: parsed.unit, isToTaste: parsed.is_to_taste, isOptional: false, note: null
    };
}

/** UI-019: «Добавлен ингредиент: Манка, 3 ст. л.»; the amount part is omitted when empty. */
function announcement({ name, quantity, unit, isToTaste }: WizardIngredientRow): string {
    const amount = [quantity, isToTaste ? WIZARD_UNIT_TO_TASTE : unit ?? ''].filter(part => part !== '').join(' ');
    return `Добавлен ингредиент: ${amount === '' ? name : `${name}, ${amount}`}`;
}

/**
 * Quick Entry (create-recipe-ingredients UI-018…UI-020): Enter or «+» parses the line into a new row; the field clears
 * and keeps focus (and the on-screen keyboard), and the row is announced through `announce`.
 */
export function IngredientQuickEntry({ id, errorId, onAdd, announce }: IngredientQuickEntryProps) {
    const [text, setText] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    function add() {
        inputRef.current?.focus();
        const parsed = parseIngredientLine(text);
        if (parsed === null) return;
        const row = rowFromParsed(parsed);
        onAdd(row);
        setText('');
        announce(announcement(row));
    }

    function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        // The wizard's «Enter moves to the next field» (spec 1 UI-026) does not apply: focus stays here.
        event.preventDefault();
        event.stopPropagation();
        add();
    }

    return <div className="flex min-w-0 items-center gap-2">
        <Input ref={inputRef} id={id} value={text} data-wizard-quick-entry="" aria-label="Быстрый ввод ингредиента" placeholder="Например, Мука 300 г"
            enterKeyHint="done" inputMode="text" aria-invalid={errorId ? true : undefined} aria-describedby={errorId}
            className={cn(wizardInputClass, 'min-w-0 flex-1')} onChange={event => setText(event.target.value)} onKeyDown={onKeyDown} />
        {/* UI-018: visible 36 with a 44 tap zone below lg; 40 on desktop. */}
        <Button type="button" size="icon" aria-label="Добавить ингредиент" onClick={add}
            className="relative size-9 shrink-0 bg-primary after:absolute after:-inset-1 after:content-[''] lg:size-10 lg:after:inset-0">
            <Plus aria-hidden="true" />
        </Button>
    </div>;
}
