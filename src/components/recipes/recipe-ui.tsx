import { ExternalLink, Link } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import type { RecipeLink } from '@/types/recipes';

export function ReadError({ retry }: { retry: () => void }) {
    return <div className="space-y-3"><p role="alert" className="text-destructive">Не удалось загрузить данные. Попробуйте ещё раз.</p><Button variant="outline" onClick={retry}>Повторить</Button></div>;
}

/**
 * The recipe page links (recipe-page-0-5-0 UI-045): each an external item with its title (label or URL) and host. Pass
 * only displayable links.
 */
export function RecipeLinks({ links }: { links: RecipeLink[] }) {
    return <ul role="list" className="flex flex-col gap-2">
        {links.map((link, index) => {
            const title = link.label || link.url;
            return <li key={index}>
                <a href={link.url} target="_blank" rel="noopener noreferrer" aria-label={`${title}, откроется в новой вкладке`}
                    className="group/link flex min-h-11 items-center gap-3 rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Link aria-hidden="true" className="size-4 shrink-0 text-icon" />
                    <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm text-foreground underline underline-offset-2 wrap-anywhere group-hover/link:text-primary-hover">{title}</span>
                        <span className="text-xs text-muted-foreground wrap-anywhere">{new URL(link.url).host}</span>
                    </span>
                    <ExternalLink aria-hidden="true" className="size-4 shrink-0 text-icon" />
                </a>
            </li>;
        })}
    </ul>;
}

/**
 * A labelled group of static chips after the steps: dish types or the creator's groups (recipe-page-0-5-0 UI-043, UI-044;
 * the card category chip look). The label names the list.
 */
export function TagGroup({ label, items, icon: Icon }: { label: string; items: { id: string; name: string }[]; icon?: LucideIcon }) {
    const labelId = useId();
    return <div className="flex flex-col gap-1">
        <p id={labelId} className="text-xs text-muted-foreground">{label}</p>
        <ul role="list" aria-labelledby={labelId} className="flex flex-wrap gap-1">
            {items.map(item => <li key={item.id}
                className="inline-flex max-w-full items-center gap-1 rounded-(--radius-control) bg-muted px-2 py-0.5 text-xs font-medium wrap-anywhere text-muted-foreground">
                {Icon && <Icon aria-hidden="true" className="size-3 shrink-0 text-icon" />}{item.name}
            </li>)}
        </ul>
    </div>;
}
