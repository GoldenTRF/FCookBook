// docs/ui-specs/recipe-reactions.md: the class strings shared by the page chips (UI-008, UI-009) and the picker options
// (UI-023, UI-027).

/** UI-008: the own reaction's fill; other chips sit on --muted. */
export const reactionFillClass = { own: 'bg-sidebar-active-item', other: 'bg-muted' };
/**
 * UI-009: hover and pressed fills (hover devices only, Tailwind's `hover:`); the own ones are the 8 % / 16 % --primary
 * overlays on the own fill (no new token).
 */
export const reactionStateClass = {
    own: 'hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--sidebar-active-item))] active:bg-[color-mix(in_srgb,var(--primary)_16%,var(--sidebar-active-item))]',
    other: 'hover:bg-secondary active:bg-accent-pressed'
};
/** The keyboard-only ring 2px outside (radius 5 + 2 + 2 = 9); `outline-solid` overrides `outline-none`. */
export const reactionFocusClass = 'outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring';
