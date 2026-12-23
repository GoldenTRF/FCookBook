import type { ComponentProps } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const faceVariants = {
    ghost: 'text-sidebar-foreground group-hover/bar-button:bg-sidebar-hover group-active/bar-button:bg-accent-pressed',
    primary: 'bg-primary text-primary-foreground group-hover/bar-button:bg-primary-hover group-active/bar-button:bg-primary-hover'
} as const;

type BarIconButtonProps = ComponentProps<'button'> & { icon: LucideIcon; variant?: keyof typeof faceVariants };

/**
 * Icon button of the phone and tablet bar and sheet (mobile-top-bar-sheet UI-013..UI-015, UI-024): a 44px hit area with a
 * 36px visible face inset 4px; the keyboard ring runs along the hit area's edge (radius 7), 2px clear of the face.
 * `children` are extra layers inside the face, such as the unread dot.
 */
export function BarIconButton({ icon: Icon, variant = 'ghost', className, children, ...props }: BarIconButtonProps) {
    return <button type="button" className={cn('group/bar-button flex size-11 shrink-0 items-center justify-center rounded-[7px] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', className)} {...props}>
        <span data-slot="bar-button-face" className={cn('relative flex size-9 items-center justify-center rounded-(--radius-control) transition-colors', faceVariants[variant])}>
            <Icon aria-hidden="true" className="size-5" />
            {children}
        </span>
    </button>;
}
