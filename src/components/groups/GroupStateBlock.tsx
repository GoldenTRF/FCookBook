import type { ReactNode } from 'react';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** The centred body block of the «Группы» pages' empty, not-found and error states (groups-page UI-036, UI-037, UI-054..UI-057). */
export function GroupStateBlock({ children, alert = false }: { children: ReactNode; alert?: boolean }) {
    return <div role={alert ? 'alert' : undefined} className="mx-auto flex max-w-sm flex-col items-center gap-2 pt-10 text-center">{children}</div>;
}

export const groupStateTitleClass = 'text-base font-semibold text-foreground';

/**
 * A read failure with «Повторить» (UI-037, UI-057). `heading` is the level of its title: h1 where the page has no other
 * title (the group page), h2 under the page h1 (the list).
 */
export function GroupLoadError({ title, heading: Heading = 'h2', onRetry }: { title: string; heading?: 'h1' | 'h2'; onRetry: () => void }) {
    return <GroupStateBlock alert>
        <CircleAlert aria-hidden="true" className="size-5 text-destructive" />
        <Heading className={groupStateTitleClass}>{title}</Heading>
        <p className="text-sm text-muted-foreground">Проверьте подключение к интернету и попробуйте ещё раз.</p>
        <Button variant="outline" onClick={onRetry} className="mt-2 h-11 md:h-10"><RefreshCw aria-hidden="true" className="size-4" />Повторить</Button>
    </GroupStateBlock>;
}
