import type { MouseEventHandler } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { NavItemSize } from './nav-items';

/**
 * «Добавить рецепт» at the top of the desktop panel (sidebar-desktop UI-009, UI-010; 36px) and of the tablet ☰ sheet
 * (mobile-top-bar-sheet UI-038, UI-039; 44px). Local size and an outer 2px ring (5 + 2 + 2 = 9 outer radius); the shared
 * Button keeps its sizes.
 */
export function AddRecipeButton({ size, onClick }: { size: NavItemSize; onClick: MouseEventHandler<HTMLButtonElement> }) {
    return <Button type="button" aria-haspopup="dialog" onClick={onClick}
        className={cn('w-full gap-2 rounded-(--radius-control) px-4 active:bg-primary-hover focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring',
            size === 'desktop' ? 'h-9' : 'h-11')}>
        <Plus aria-hidden="true" className="size-5" />Добавить рецепт
    </Button>;
}
