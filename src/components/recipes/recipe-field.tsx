import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Create Dish V2 field look (UI-007): radius 5, card fill, 16px side padding, 16px text on mobile and 14px from `sm`.
// Field states (create-dish-v2-v2 UI-032, UI-033): token borders for rest, hover and focus; focus has no ring, halo or
// outline; the destructive border wins over hover and focus. `ring-0` replaces the Input halo classes through `cn`, and
// `[box-shadow:none]` makes the computed shadow `none` rather than a zero-width ring.
export const fieldClass = 'rounded-[5px] border-field-border bg-card px-4 py-2.5 outline-none sm:text-sm hover:border-field-border-hover focus:border-field-border-active focus-visible:border-field-border-active focus-visible:ring-0 focus-visible:[box-shadow:none] aria-invalid:border-destructive aria-invalid:ring-0 aria-invalid:[box-shadow:none] dark:bg-card dark:aria-invalid:border-destructive disabled:bg-card dark:disabled:bg-card';
// Single-line text fields (create-dish-v2-v3 UI-044): fixed height from Input, ellipsis while blurred, native scrolling while focused.
export const textFieldClass = `${fieldClass} truncate focus:text-clip`;
// Description (UI-042): starts at and never shrinks below 118px, resizes vertically only.
export const textareaClass = `block h-[118px] min-h-[118px] w-full min-w-0 resize-y border text-base transition-colors placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 ${fieldClass}`;

/** Label row of a field: label on the left, an optional secondary slot (counter) on the right. */
export function FieldLabel({ htmlFor, required = false, children, aside }: { htmlFor: string; required?: boolean; children: ReactNode; aside?: ReactNode }) {
    return <div className="flex items-center justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm/5 font-medium">
            <span>{children}</span>{required && <> <span aria-hidden="true">*</span></>}
        </label>
        {aside}
    </div>;
}
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
    return <p id={id} className="text-xs text-destructive">{children}</p>;
}
/** "N / M символов" (UI-040): N is the JavaScript length of the value, destructive when over the limit (UI-039). */
export function CharacterCounter({ id, value, limit }: { id: string; value: string; limit: number }) {
    return <span id={id} className={cn('text-xs', value.length > limit ? 'text-destructive' : 'text-muted-foreground')}>
        {`${value.length} / ${limit} символов`}
    </span>;
}
