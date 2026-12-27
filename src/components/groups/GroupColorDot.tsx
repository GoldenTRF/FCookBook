import { cn } from '@/lib/utils';
import type { RecipeGroupColor } from '@/types/recipes';
import { groupColorBackgroundClass } from './group-colors';

/** A decorative round dot in a group colour (menu items, title dot). */
export function GroupColorDot({ color, className }: { color: RecipeGroupColor; className?: string }) {
    return <span aria-hidden="true" data-slot="group-color-dot" className={cn('inline-block size-3 shrink-0 rounded-full', groupColorBackgroundClass(color), className)} />;
}
