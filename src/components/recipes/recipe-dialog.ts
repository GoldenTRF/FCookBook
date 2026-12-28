// Recipe editor dialog container (create-dish-v2 UI-001/UI-002): a full page below `sm`; from `sm` a centered dialog
// of at most 720px with 16px margins in the content area. The recipe detail is a page block (recipe-page UI-001).
export const recipeDialogOverlayClass = 'fixed inset-0 z-40 bg-foreground/40';
// The container takes focus on open without a ring (ADR 0017).
export const recipeDialogContentClass = 'fixed inset-0 z-40 flex outline-none flex-col overflow-hidden bg-card text-card-foreground sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[calc(100svh-2rem)] sm:w-[min(720px,calc(var(--recipe-content-width,100vw)-2rem))] sm:max-w-[720px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:border sm:shadow-xl lg:left-[calc(50%+8.5rem)]';
export const recipeDialogSidePadding = 'px-5 sm:px-6';
// Card surface of the desktop recipe dialog, reused by floating recipe UI such as the success toast (issue #53 T-03).
export const recipeSurfaceClass = 'rounded-3xl border bg-card text-card-foreground shadow-xl';
// Recipe confirmations (recipe-page-0-5-0 UI-056; favourites-ghost-card UI-011): 440px from 768px, the screen − 32px below,
// on the scrim; the buttons full width and stacked with the action on top below 768px, in a row at the right from 768px.
export const recipeConfirmOverlayClass = 'fixed inset-0 z-50 bg-overlay';
export const recipeConfirmContentClass = 'fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-popover p-6 text-popover-foreground shadow-(--shadow-menu) md:w-[440px]';
export const recipeConfirmButtonsClass = 'mt-6 flex flex-col-reverse gap-2 md:flex-row md:justify-end';
export const recipeConfirmDestructiveClass = 'w-full bg-destructive text-primary-foreground hover:bg-destructive-hover md:w-auto';
