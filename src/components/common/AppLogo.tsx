import { CookingPot } from 'lucide-react';
import { Link } from 'react-router';

export function AppLogo({ onNavigate }: { onNavigate?: () => void }) {
    return <Link to="/" onClick={onNavigate} className="inline-flex min-w-0 items-center gap-3 rounded-lg">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <CookingPot aria-hidden="true" className="size-6" />
        </span>
        <span className="min-w-0"><span className="block text-lg font-semibold">FCookBook</span>
            {/* The link's accessible name is exactly «FCookBook» (sidebar-desktop UI-005). */}
            <span aria-hidden="true" className="block text-xs tracking-wide text-muted-foreground">Семейные рецепты</span>
        </span>
    </Link>;
}
