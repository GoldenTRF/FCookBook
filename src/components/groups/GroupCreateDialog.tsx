import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Dialog } from 'radix-ui';
import { Check, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DEFAULT_RECIPE_GROUP_COLOR, RECIPE_GROUP_LIMIT, RECIPE_GROUP_NAME_MAX, recipeGroupNameError } from '@/lib/recipe-group-rules';
import { cn } from '@/lib/utils';
import type { RecipeGroupColor } from '@/types/recipes';
import { groupColorBackgroundClass, groupColorOptions } from './group-colors';
import {
    closeAutoFocus, groupDialogButtonClass, groupDialogCancelClass, groupDialogContentClass, groupDialogFooterClass, groupDialogOverlayClass, groupDialogTitleClass
} from './group-dialog';

/** Result of one create request as the dialog needs it; `null` when the request was not sent. */
export type GroupCreateOutcome = 'created' | 'taken' | 'limit' | 'failed';

export interface GroupCreateDialogProps {
    open: boolean;
    /** The user's groups: the local duplicate check and the limit (UI-024, UI-029). */
    groups: readonly { id: string; name: string }[];
    /** A create request of the page is running (UI-025). */
    pending: boolean;
    /**
     * Sends the create request; the page owns it, applies its result and shows its toasts, also after the dialog has
     * closed (UI-070). The dialog shows only the field states of 'taken' and 'limit'.
     */
    onCreate: (name: string, color: RecipeGroupColor) => Promise<GroupCreateOutcome | null>;
    onClose: () => void;
    /** Focus target on close; without one, focus returns to the element that had it on open (UI-067). */
    returnFocus?: () => HTMLElement | null;
}

const helperText = 'От 1 до 30 символов, не повторяет другие группы';
const limitText = `Достигнут лимит: ${RECIPE_GROUP_LIMIT} групп`;
const nameMessages = { empty: 'Введите название', taken: 'Группа с таким названием уже есть' } as const;
type NameMessage = keyof typeof nameMessages;

/**
 * «Новая группа» (docs/ui-specs/groups-page.md UI-020..UI-029, groups-page-v2.md UI-069, UI-070). The form lives inside the
 * dialog content, so every opening starts fresh (UI-028). While a request runs only Esc and the overlay are blocked;
 * «Отмена» always closes.
 */
export function GroupCreateDialog({ open, groups, pending, onCreate, onClose, returnFocus }: GroupCreateDialogProps) {
    const blockWhilePending = (event: Event) => { if (pending) event.preventDefault(); };
    return <Dialog.Root open={open} onOpenChange={next => { if (!next) onClose(); }}>
        <Dialog.Portal>
            <Dialog.Overlay data-slot="group-dialog-overlay" className={groupDialogOverlayClass} />
            <Dialog.Content aria-describedby={undefined} className={groupDialogContentClass}
                onEscapeKeyDown={blockWhilePending} onInteractOutside={blockWhilePending}
                onCloseAutoFocus={closeAutoFocus(returnFocus)}>
                <Dialog.Title className={groupDialogTitleClass}>Новая группа</Dialog.Title>
                <CreateGroupForm groups={groups} pending={pending} onCreate={onCreate} />
            </Dialog.Content>
        </Dialog.Portal>
    </Dialog.Root>;
}

function CreateGroupForm({ groups, pending, onCreate }: Pick<GroupCreateDialogProps, 'groups' | 'pending' | 'onCreate'>) {
    const [name, setName] = useState('');
    const [color, setColor] = useState<RecipeGroupColor>(DEFAULT_RECIPE_GROUP_COLOR);
    const [error, setError] = useState<NameMessage | null>(null);
    const [serverLimit, setServerLimit] = useState(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    const baseId = useId();
    const ids = { message: `${baseId}-message`, colour: `${baseId}-colour` };
    const atLimit = serverLimit || groups.length >= RECIPE_GROUP_LIMIT;

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (pending || atLimit) return;
        const problem = recipeGroupNameError(name, groups);
        // The field caps the length, so only an empty or a taken name can remain (UI-021, UI-024).
        if (problem === 'empty' || problem === 'taken') { setError(problem); return; }
        setError(null);
        const outcome = await onCreate(name.trim(), color);
        if (!active.current) return;
        if (outcome === 'taken') setError('taken');
        if (outcome === 'limit') setServerLimit(true);
    }

    const message = error ? nameMessages[error] : atLimit ? limitText : helperText;
    return <form noValidate onSubmit={event => void submit(event)} className="flex flex-col gap-4">
        <div className={cn('flex flex-col gap-2', pending && 'opacity-50')}>
            <div className="relative">
                <Input variant="auth" aria-label="Название группы" placeholder="Например, Супы на неделю" autoComplete="off"
                    maxLength={RECIPE_GROUP_NAME_MAX} value={name} disabled={pending} aria-invalid={error ? true : undefined} aria-describedby={ids.message}
                    onChange={event => { setName(event.target.value); setError(null); }}
                    className="h-10 pr-14 text-sm text-foreground focus-visible:ring-0 aria-invalid:ring-0 sm:h-10" />
                <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                    {name.length}/{RECIPE_GROUP_NAME_MAX}
                </span>
            </div>
            <p id={ids.message} className={cn('text-xs', error ? 'text-destructive' : 'text-muted-foreground')}>{message}</p>
        </div>
        <div className={cn('flex flex-col gap-2', pending && 'opacity-50')}>
            <p id={ids.colour} className="text-sm font-medium text-foreground">Цвет</p>
            <ColourRadios labelledBy={ids.colour} name={`${baseId}-colours`} value={color} disabled={pending} onChange={setColor} />
        </div>
        <div className={groupDialogFooterClass}>
            <Dialog.Close asChild>
                <Button type="button" variant="outline" className={cn(groupDialogButtonClass, groupDialogCancelClass)}>Отмена</Button>
            </Dialog.Close>
            <Button type="submit" disabled={pending || atLimit} className={groupDialogButtonClass}>
                {pending && <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
                {pending ? 'Создание…' : 'Создать'}
            </Button>
        </div>
    </form>;
}

// UI-022: native radios keep Tab-to-checked and arrow selection. A 36px target with a 24px circle in one row from 768px;
// a 44px target with a 32px circle in two centred rows of four below. The checked swatch has a ring and a check mark.
function ColourRadios({ labelledBy, name, value, disabled, onChange }: {
    labelledBy: string; name: string; value: RecipeGroupColor; disabled: boolean; onChange: (color: RecipeGroupColor) => void;
}) {
    return <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-4 justify-items-center md:flex md:justify-between">
        {groupColorOptions.map(option => {
            const checked = option.color === value;
            return <label key={option.color} className="relative flex size-11 cursor-pointer items-center justify-center has-disabled:cursor-default md:size-9">
                <input type="radio" name={name} aria-label={option.name} checked={checked} disabled={disabled}
                    onChange={() => onChange(option.color)} className="peer sr-only" />
                <span aria-hidden="true" className={cn('flex size-8 items-center justify-center rounded-full md:size-6', groupColorBackgroundClass(option.color),
                    checked && 'ring-2 ring-foreground ring-offset-2 ring-offset-popover',
                    'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-solid peer-focus-visible:outline-ring')}>
                    {checked && <Check className="size-4 text-foreground md:size-3.5 dark:text-background" />}
                </span>
            </label>;
        })}
    </div>;
}
