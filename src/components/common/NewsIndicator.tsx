import { cn } from '@/lib/utils';

// Decorative dot for unread News (issue #19); the state reaches assistive technology through its owner's name.
export function NewsIndicator({ className }: { className?: string }) {
    return <span data-slot="news-indicator" aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full bg-destructive', className)} />;
}
