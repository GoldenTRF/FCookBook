/** The filter count badge (recipe-filters-panel UI-005 look, UI-023): not rendered at 0. */
export function FilterCountBadge({ count }: { count: number }) {
    if (count === 0) return null;
    return <span data-slot="filter-count-badge"
        className="inline-flex h-5 min-w-5 items-center justify-center rounded-(--radius-control) bg-sidebar-active-item px-1 text-xs font-medium text-foreground">
        {count}
    </span>;
}
