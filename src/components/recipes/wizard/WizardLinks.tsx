import { flushSync } from 'react-dom';
import { Link, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LINK_LABEL_MAX_LENGTH } from '@/lib/recipe-rules';
import { createWizardId } from '@/lib/recipe-wizard-validation';
import { cn } from '@/lib/utils';
import type { WizardFieldError, WizardLink } from '@/types/recipe-wizard';
import { WizardFieldMessage, wizardInputClass } from './wizard-field';
import { wizardFieldElementId } from './wizard-focus';

export interface WizardLinksProps {
    links: readonly WizardLink[];
    onChange(update: (links: WizardLink[]) => WizardLink[]): void;
    /** Link errors of the last full save (inherited create-dish-v2-v3 UI-046). */
    errors: readonly WizardFieldError[];
    desktop: boolean;
}

const blockClass = 'rounded-[calc(var(--radius)-2px)] bg-sidebar p-3';

/**
 * «Ссылки» (create-recipe-wizard UI-058, UI-059): collapsed to «Добавить ссылку»; each activation adds an empty Link Row
 * above the button and focuses its URL. Below lg every row is a block of its own; on desktop all rows share one block.
 */
export function WizardLinks({ links, onChange, errors, desktop }: WizardLinksProps) {
    function add() {
        const link: WizardLink = { id: createWizardId(), url: '', label: '' };
        flushSync(() => onChange(current => [...current, link]));
        document.getElementById(wizardFieldElementId(`link:${link.id}:url`))?.focus();
    }
    const update = (id: string, patch: Partial<WizardLink>) => onChange(current => current.map(link => link.id === id ? { ...link, ...patch } : link));
    const rows = links.map(link => <LinkRow key={link.id} link={link} errors={errors} desktop={desktop}
        onChange={patch => update(link.id, patch)} onRemove={() => onChange(current => current.filter(item => item.id !== link.id))} />);
    return <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-foreground">Ссылки</p>
        <p className="text-sm text-muted-foreground">Необязательно — например, видео или источник рецепта</p>
        {links.length > 0 && (desktop
            ? <div data-slot="link-block" className={cn(blockClass, 'flex flex-col gap-3')}>{rows}</div>
            : rows)}
        <Button type="button" variant="outline" className="h-11 w-full lg:h-10" onClick={add}><Plus aria-hidden="true" />Добавить ссылку</Button>
    </div>;
}

function LinkRow({ link, errors, desktop, onChange, onRemove }: {
    link: WizardLink; errors: readonly WizardFieldError[]; desktop: boolean; onChange(patch: Partial<WizardLink>): void; onRemove(): void;
}) {
    const urlId = wizardFieldElementId(`link:${link.id}:url`);
    const labelId = wizardFieldElementId(`link:${link.id}:label`);
    const urlError = errors.find(error => error.field === `link:${link.id}:url`)?.message;
    const labelError = errors.find(error => error.field === `link:${link.id}:label`)?.message;
    const name = link.label.trim() || link.url.trim();
    const url = <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="relative">
            <Link aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-icon" />
            <Input id={urlId} type="url" aria-label="Ссылка" placeholder="https://…" value={link.url}
                aria-invalid={urlError ? true : undefined} aria-describedby={urlError ? `${urlId}-error` : undefined}
                className={cn(wizardInputClass, 'pl-9')} onChange={event => onChange({ url: event.target.value })} />
        </div>
        {urlError && <WizardFieldMessage id={`${urlId}-error`}>{urlError}</WizardFieldMessage>}
    </div>;
    const label = <div className={cn('flex min-w-0 flex-col gap-1', desktop && 'w-60 shrink-0')}>
        <Input id={labelId} aria-label="Название ссылки" placeholder="Название" value={link.label} maxLength={LINK_LABEL_MAX_LENGTH}
            aria-invalid={labelError ? true : undefined} aria-describedby={labelError ? `${labelId}-error` : undefined}
            className={cn(wizardInputClass, desktop && 'w-60')} onChange={event => onChange({ label: event.target.value.slice(0, LINK_LABEL_MAX_LENGTH) })} />
        {labelError && <WizardFieldMessage id={`${labelId}-error`}>{labelError}</WizardFieldMessage>}
    </div>;
    const remove = <Button type="button" variant="ghost" size="icon" className="shrink-0" onClick={onRemove}
        aria-label={name ? `Удалить ссылку «${name}»` : 'Удалить ссылку'}><X aria-hidden="true" className="size-5" /></Button>;

    if (desktop) return <div data-slot="link-row" className="flex items-start gap-2">{url}{label}{remove}</div>;
    return <div data-slot="link-block" className={cn(blockClass, 'flex flex-col gap-2')}>
        <div className="flex items-start gap-1">{url}{remove}</div>
        {label}
    </div>;
}
