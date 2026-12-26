import { useId } from 'react';
import type { PropsWithChildren, ReactNode } from 'react';
import { Link } from 'react-router';

/**
 * The tonal block of the auth shell (login-register UI-005, UI-006): the heading group, the page content and an optional
 * `footer` section (the switch row), stacked 24 px apart. An optional `tile` section sits above the heading group
 * (account-status UI-002).
 */
export function AuthCard({ title, description, tile, footer, children }: PropsWithChildren<{ title: string; description: string; tile?: ReactNode; footer?: ReactNode }>) {
    const headingId = useId();
    return <section aria-labelledby={headingId} className="flex flex-col gap-6 rounded-md bg-sidebar px-6 py-8 sm:px-8">
        {tile}
        <div className="flex flex-col gap-3">
            <h1 id={headingId} className="font-serif text-[30px]/[37.5px] font-semibold tracking-[-0.025em] wrap-anywhere text-foreground">{title}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
        <div className="min-w-0">{children}</div>
        {footer}
    </section>;
}

/** The centred «lead-in + link» row under an auth form (login-register UI-017). Passes the current location state on. */
export function AuthSwitchRow({ lead, linkLabel, to, state }: { lead: string; linkLabel: string; to: string; state: unknown }) {
    return <p className="text-center text-sm text-muted-foreground">{lead}{' '}
        <Link to={to} state={state} className="rounded-sm font-medium text-primary-hover underline-offset-4 hover:underline">{linkLabel}</Link>
    </p>;
}
