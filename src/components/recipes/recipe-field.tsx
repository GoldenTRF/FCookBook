import type { ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

// Create Dish V2 field look (UI-007): radius 5, card fill, 16px side padding, 16px text on mobile and 14px from `sm`.
// Field states (create-dish-v2-v2 UI-032, UI-033): token borders for rest, hover and focus; focus has no ring, halo or
// outline; the destructive border wins over hover and focus. `ring-0` replaces the Input halo classes through `cn`, and
// `[box-shadow:none]` makes the computed shadow `none` rather than a zero-width ring.
export const fieldClass = 'rounded-[5px] border-field-border bg-card px-4 py-2.5 outline-none sm:text-sm hover:border-field-border-hover focus:border-field-border-active focus-visible:border-field-border-active focus-visible:ring-0 focus-visible:[box-shadow:none] aria-invalid:border-destructive aria-invalid:ring-0 aria-invalid:[box-shadow:none] dark:bg-card dark:aria-invalid:border-destructive disabled:bg-card dark:disabled:bg-card';
// Single-line text fields (create-dish-v2-v3 UI-044): fixed height from Input, ellipsis while blurred, native scrolling while focused.
export const textFieldClass = `${fieldClass} truncate focus:text-clip`;
// Description frame (issue #55, M-09): one bordered field around the tabs, the toolbar and the textarea or preview. It
// takes over the UI-032 states of the former textarea; `data-invalid` comes after hover and `has-*` in the variant order,
// so the destructive border wins over hover and focus. It dims only while the form is saving, on either tab (M-13): when
// the textarea or the tabs are disabled. A generic `:disabled` would also match the preview's disabled task checkboxes.
export const markdownFieldClass = 'flex min-w-0 flex-col rounded-[5px] border border-field-border bg-card transition-colors hover:border-field-border-hover has-[textarea:focus]:border-field-border-active data-invalid:border-destructive has-[textarea:disabled]:opacity-50 has-[[role=tab]:disabled]:opacity-50';
// Description textarea inside that frame (UI-042): starts at and never shrinks below 118px, resizes vertically only.
export const textareaClass = 'block h-[118px] min-h-[118px] w-full min-w-0 resize-y rounded-b-[5px] bg-transparent px-4 py-2.5 text-base outline-none placeholder:text-muted-foreground sm:text-sm disabled:cursor-not-allowed';

/** Label row of a field: label on the left, an optional secondary slot (counter) on the right. */
export function FieldLabel({ htmlFor, required = false, children, aside }: { htmlFor: string; required?: boolean; children: ReactNode; aside?: ReactNode }) {
    return <div className="flex items-center justify-between gap-3">
        <label htmlFor={htmlFor} className={labelClass}><LabelText required={required}>{children}</LabelText></label>
        {aside}
    </div>;
}
/** Heading of a control group in the field-label style (recipe-groups UI-053, UI-054); the group refers to it by `id`. */
export function FieldHeading({ id, required = false, children }: { id: string; required?: boolean; children: ReactNode }) {
    return <p id={id} className={labelClass}><LabelText required={required}>{children}</LabelText></p>;
}
const labelClass = 'text-sm/5 font-medium';
// The required asterisk is visible only; assistive technology gets the required state from the control.
function LabelText({ required, children }: { required: boolean; children: ReactNode }) {
    return <><span>{children}</span>{required && <> <span aria-hidden="true">*</span></>}</>;
}
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
    return <p id={id} className="text-xs text-destructive">{children}</p>;
}
/**
 * "N / M символов" (UI-040): N is the JavaScript length of the value, destructive when over the limit (UI-039).
 * It stays mounted and is hidden while its field is not focused (issue #54): removing a node from the dialog while
 * focus is leaving a field makes Radix FocusScope move focus to the dialog and drop the focus of the clicked field.
 */
export function CharacterCounter({ id, value, limit, shown }: { id: string; value: string; limit: number; shown: boolean }) {
    return <span id={id} hidden={!shown} className={cn('text-xs', value.length > limit ? 'text-destructive' : 'text-muted-foreground')}>
        {`${value.length} / ${limit} символов`}
    </span>;
}

// Text button with a trailing plus that adds a row (create-dish-v2 UI-017; issue #111 gives «Добавить ссылку» the same look).
export function AddRowButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
    return <button type="button" onClick={onClick}
        className="inline-flex h-11 items-center gap-2 self-start px-4 text-sm/5 text-foreground transition-colors hover:text-primary disabled:opacity-50">
        {children}<Plus aria-hidden="true" className="size-5" />
    </button>;
}
