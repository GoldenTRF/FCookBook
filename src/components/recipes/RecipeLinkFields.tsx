import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LINK_LABEL_MAX_LENGTH } from '@/lib/recipe-rules';
import { describedBy, emptyLink, isEmptyLink, linkUrlError, nextKey } from './recipe-form-model';
import type { LinkError, LinkRowValue } from './recipe-form-model';
import { AddRowButton, CharacterCounter, FieldError, FieldLabel, textFieldClass } from './recipe-field';

/** Link pairs (UI-019, UI-020): at least one pair, two columns from `sm`, add and remove controls. */
export function RecipeLinkFields({ links, onLinksChange, onLinkError, errors }: {
    links: LinkRowValue[]; onLinksChange: (links: LinkRowValue[]) => void;
    onLinkError: (key: number, patch: LinkError) => void; errors: Record<number, LinkError>;
}) {
    const urlInputs = useRef(new Map<number, HTMLInputElement>());
    // The pair whose label counter is shown (create-dish-v2-v3 UI-040).
    const [focusedLabel, setFocusedLabel] = useState<number | null>(null);
    const focusUrl = (key: number) => urlInputs.current.get(key)?.focus();
    const several = links.length > 1;
    function replace(next: LinkRowValue) {
        onLinksChange(links.map(link => link.key === next.key ? next : link));
    }
    // A shown URL message is re-checked on every change and clears on the first valid value (UI-046).
    function changeUrl(link: LinkRowValue, url: string) {
        const next = { ...link, url };
        replace(next);
        if (errors[link.key]?.url) onLinkError(link.key, { url: linkUrlError(next) });
    }
    function checkUrl(link: LinkRowValue) {
        if (link.url.trim()) onLinkError(link.key, { url: linkUrlError(link) });
    }
    function changeLabel(link: LinkRowValue, label: string) {
        replace({ ...link, label });
        onLinkError(link.key, { label: undefined });
    }
    function add() {
        const last = links.at(-1);
        if (last && isEmptyLink(last)) { focusUrl(last.key); return; }
        const key = nextKey(links);
        flushSync(() => onLinksChange([...links, emptyLink(key)]));
        focusUrl(key);
    }
    function remove(key: number) {
        const index = links.findIndex(link => link.key === key);
        const remaining = links.filter(link => link.key !== key);
        flushSync(() => onLinksChange(remaining));
        const target = remaining[index] ?? remaining[index - 1];
        if (target) focusUrl(target.key);
    }
    // Issue #111: pairs stay 16px apart; the add button sits 8px below them, like «Добавить ингредиент».
    return <div className="flex flex-col gap-2">
        {links.length > 0 && <div className="flex flex-col gap-4">{links.map((link, index) => {
            const position = several ? ` ${index + 1}` : '';
            const error = errors[link.key];
            const labelId = `recipe-link-label-${link.key}`;
            const counterId = `${labelId}-counter`;
            const labelFocused = focusedLabel === link.key;
            return <div key={link.key} className="flex flex-col gap-2">
                <div data-slot="recipe-link-pair" className="grid gap-4 sm:grid-cols-2">
                    <LinkInput id={`recipe-link-url-${link.key}`} label="Ссылка на рецепт" position={position} placeholder="https://…" type="url"
                        value={link.url} error={error?.url} onChange={url => changeUrl(link, url)} onBlur={() => checkUrl(link)}
                        inputRef={element => { if (element) urlInputs.current.set(link.key, element); else urlInputs.current.delete(link.key); }} />
                    <LinkInput id={labelId} label="Название ссылки" position={position} placeholder="Например, видео рецепта"
                        value={link.label} error={error?.label} onChange={label => changeLabel(link, label)} maxLength={LINK_LABEL_MAX_LENGTH}
                        onFocus={() => setFocusedLabel(link.key)} onBlur={() => setFocusedLabel(null)}
                        counter={<CharacterCounter id={counterId} value={link.label} limit={LINK_LABEL_MAX_LENGTH} shown={labelFocused} />}
                        counterId={labelFocused ? counterId : undefined} />
                </div>
                {several && <Button type="button" variant="destructive-ghost" aria-label={`Удалить ссылку ${index + 1}`}
                    onClick={() => remove(link.key)}
                    className="self-start rounded-[5px] px-4 text-[13px]/[22px]">Удалить ссылку</Button>}
            </div>;
        })}</div>}
        <AddRowButton onClick={add}>Добавить ссылку</AddRowButton>
    </div>;
}
function LinkInput({ id, label, position, error, onChange, inputRef, counter, counterId, ...props }: {
    id: string; label: string; position: string; placeholder: string; type?: string; value: string; error?: string; maxLength?: number;
    onChange: (value: string) => void; onFocus?: () => void; onBlur: () => void; inputRef?: (element: HTMLInputElement | null) => void;
    counter?: ReactNode; counterId?: string;
}) {
    return <div className="flex min-w-0 flex-col gap-2">
        <FieldLabel htmlFor={id} aside={counter}>{label}{position && <span className="sr-only">{position}</span>}</FieldLabel>
        <Input id={id} ref={inputRef} {...props} onChange={event => onChange(event.target.value)} aria-invalid={Boolean(error)}
            aria-describedby={describedBy(error && `${id}-error`, counterId)} className={textFieldClass} />
        {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>;
}
