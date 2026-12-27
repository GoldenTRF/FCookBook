import type { ReactNode } from 'react';

/**
 * The recipe card grid of the lists (recipe-card-0-5-0 UI-001 with app-shell-margins-v2 UI-008, groups-page UI-052): one
 * column, two from 768px, three from 1280px, four from 1600px (viewport breakpoints).
 */
export function RecipeCardGrid({ children }: { children: ReactNode }) {
    return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3 min-[100rem]:grid-cols-4">{children}</div>;
}
