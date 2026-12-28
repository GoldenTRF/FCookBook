import { cn } from '@/lib/utils';

/** A still placeholder block in --muted for loading states (recipe-page-0-5-0 UI-068, groups-page UI-035). */
export function Skeleton({ className }: { className?: string }) {
    return <div data-slot="skeleton" className={cn('rounded-(--radius-control) bg-muted', className)} />;
}
