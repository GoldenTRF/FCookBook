// Shared look of the «Группы» dialogs (docs/ui-specs/groups-page.md UI-020, UI-023, UI-031): a centred --popover surface
// over --overlay, radius 14, padding 24, vertical gap 16, 348px from 768px and the viewport width minus margins below.
export const groupDialogOverlayClass = 'fixed inset-0 z-50 bg-overlay';
export const groupDialogContentClass = 'fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 '
    + 'flex-col gap-4 overflow-y-auto rounded-lg bg-popover p-6 text-popover-foreground shadow-(--shadow-menu) outline-none md:w-[348px]';
export const groupDialogTitleClass = 'font-serif text-xl leading-[26px] font-semibold wrap-anywhere text-popover-foreground';
// UI-023: «Отмена» first in the DOM and on the left from 768px; below 768px both full width with the action on top.
export const groupDialogFooterClass = 'flex flex-col-reverse gap-2 md:flex-row md:justify-end';
export const groupDialogButtonClass = 'h-10 w-full rounded-(--radius-control) px-4 text-sm font-medium md:w-auto';
export const groupDialogCancelClass = 'border-input bg-card text-foreground dark:border-input dark:bg-card';

/** `onCloseAutoFocus` handler: focus the caller's target when it gives one, else Radix returns focus as usual (UI-067). */
export const closeAutoFocus = (returnFocus?: () => HTMLElement | null) => (event: Event) => {
    const target = returnFocus?.();
    if (!target) return;
    event.preventDefault();
    target.focus();
};
