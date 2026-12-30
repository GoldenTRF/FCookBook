// Card surface of floating recipe UI such as the success toast (issue #53 T-03).
export const recipeSurfaceClass = 'rounded-3xl border bg-card text-card-foreground shadow-xl';
// Recipe confirmations (recipe-page-0-5-0 UI-056; favourites-ghost-card UI-011): 440px from 768px, the screen − 32px below,
// on the scrim; the buttons full width and stacked with the action on top below 768px, in a row at the right from 768px.
export const recipeConfirmOverlayClass = 'fixed inset-0 z-50 bg-overlay';
export const recipeConfirmContentClass = 'fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-popover p-6 text-popover-foreground shadow-(--shadow-menu) md:w-[440px]';
export const recipeConfirmButtonsClass = 'mt-6 flex flex-col-reverse gap-2 md:flex-row md:justify-end';
export const recipeConfirmDestructiveClass = 'w-full bg-destructive text-primary-foreground hover:bg-destructive-hover md:w-auto';
