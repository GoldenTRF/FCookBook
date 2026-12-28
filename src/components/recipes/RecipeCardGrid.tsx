import type { ReactNode } from 'react';
import { Skeleton } from '@/components/common/Skeleton';
import { cn } from '@/lib/utils';

/**
 * The recipe card grid of the lists (recipe-card-0-5-0 UI-001 with app-shell-margins-v2 UI-008, groups-page UI-052): one
 * column, two from 768px, three from 1280px, four from 1600px (viewport breakpoints).
 */
export function RecipeCardGrid({ children, className }: { children: ReactNode; className?: string }) {
    return <div className={cn('grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3 min-[100rem]:grid-cols-4', className)}>{children}</div>;
}

/** Three recipe card skeletons in the card grid, hidden from assistive technology (groups-page UI-053, favourites-page UI-034). */
export function RecipeCardGridSkeleton() {
    return <div aria-hidden="true">
        <RecipeCardGrid>
            {Array.from({ length: 3 }, (_, index) => <div key={index} className="overflow-hidden rounded-[8px]">
                <Skeleton className="aspect-[4/3] w-full rounded-none" />
                <div className="flex flex-col gap-2 px-4 pt-3 pb-4"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-1/2" /></div>
            </div>)}
        </RecipeCardGrid>
    </div>;
}
