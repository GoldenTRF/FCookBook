import { Check } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { cn } from '@/lib/utils';

// Small shared pieces of the recipe page (docs/ui-specs/recipe-page-0-5-0.md).

/**
 * The round check of ingredient rows and steps (Round Check component): unchecked a `--card` circle with an `--input`
 * ring, checked a `--sidebar-active-item` circle with a `--primary` mark. `ring` overrides the unchecked ring (current step).
 */
export function RoundCheck({ checked, size, ring }: { checked: boolean; size: 'sm' | 'md'; ring?: string }) {
    return <span data-slot="round-check" aria-hidden="true" className={cn('grid shrink-0 place-items-center rounded-full',
        size === 'sm' ? 'size-5' : 'size-6',
        checked ? 'bg-sidebar-active-item text-primary' : cn('bg-card', ring ?? 'border-[1.5px] border-input'))}>
        {checked && <Check className={size === 'sm' ? 'size-3.5' : 'size-4'} strokeWidth={3} />}
    </span>;
}

interface SectionHeadingProps {
    id: string;
    headingRef?: Ref<HTMLHeadingElement>;
    children: string;
    /** The counter next to the heading (UI-021); absent for «Ссылки» and empty lists. */
    counter?: { text: string; done: boolean };
}
/**
 * A section heading «Ингредиенты», «Приготовление» or «Ссылки» (UI-020): an h2 focusable by script only, followed on the
 * same baseline by its counter, a polite live region outside the heading's name (UI-021).
 */
export function SectionHeading({ id, headingRef, children, counter }: SectionHeadingProps) {
    return <div className="flex flex-wrap items-baseline gap-x-2">
        <h2 id={id} ref={headingRef} tabIndex={-1} className="font-serif text-xl/[26px] font-semibold text-foreground outline-none lg:text-[22px]/7">{children}</h2>
        {counter && <p aria-live="polite" aria-atomic="true" className={cn('text-sm', counter.done ? 'text-primary' : 'text-muted-foreground')}>{counter.text}</p>}
    </div>;
}

/** A muted note under a section heading when its list is empty (UI-032, UI-041). */
export function EmptyNote({ children }: { children: ReactNode }) {
    return <p className="text-sm text-muted-foreground">{children}</p>;
}
