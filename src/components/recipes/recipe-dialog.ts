// Recipe editor dialog container (create-dish-v2 UI-001/UI-002): a full page below `sm`; from `sm` a centered dialog
// of at most 720px with 16px margins in the content area. The recipe detail is a page block (recipe-page UI-001).
export const recipeDialogOverlayClass = 'fixed inset-0 z-40 bg-foreground/40';
// The container takes focus on open without a ring (ADR 0017).
export const recipeDialogContentClass = 'fixed inset-0 z-40 flex outline-none flex-col overflow-hidden bg-card text-card-foreground sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[calc(100svh-2rem)] sm:w-[min(720px,calc(var(--recipe-content-width,100vw)-2rem))] sm:max-w-[720px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:border sm:shadow-xl lg:left-[calc(50%+8.5rem)]';
export const recipeDialogSidePadding = 'px-5 sm:px-6';
// Card surface of the desktop recipe dialog, reused by floating recipe UI such as the success toast (issue #53 T-03).
export const recipeSurfaceClass = 'rounded-3xl border bg-card text-card-foreground shadow-xl';
