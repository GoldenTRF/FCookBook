import { useId, useState } from 'react';
import { LogOut } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/button';
import { usernameInitial } from '@/components/common/account-identity';
import { isTheme, themeOptions } from '@/components/common/theme-options';
import { useSignOut } from '@/components/common/useSignOut';
import { version } from '../../../package.json';

// UI-010, UI-011: static identity; the role line is shown to every member.
function ProfileBlock() {
    const { profile, isAdmin } = useAuth();
    const username = profile?.username ?? '';
    return <div className="flex items-center gap-4 rounded-md bg-sidebar p-4">
        <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-sidebar-active-item text-lg font-semibold text-foreground">
            {usernameInitial(username)}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
            <span className="truncate text-base font-semibold text-foreground">{username}</span>
            <span className="truncate text-sm text-muted-foreground">{isAdmin ? 'Администратор' : 'Пользователь'}</span>
        </div>
    </div>;
}

// UI-012..UI-017: a Radix radio group (one Tab stop, wrapping arrows that select); the choice applies through useTheme.
function ThemeChoice() {
    const { theme, setTheme } = useTheme();
    const labelId = useId();
    return <div>
        <p id={labelId} className="text-sm font-medium text-muted-foreground">Тема</p>
        <RadioGroup.Root aria-labelledby={labelId} value={theme} onValueChange={value => { if (isTheme(value)) setTheme(value); }}
            className="mt-2 grid grid-cols-3 gap-2">
            {themeOptions.map(({ value, label, icon: Icon }) => <RadioGroup.Item key={value} value={value}
                className="group/theme flex h-[70px] flex-col items-center justify-center gap-1.5 rounded-(--radius-control) bg-sidebar px-1 py-3 text-sm whitespace-nowrap text-foreground outline-none transition-colors data-[state=unchecked]:hover:bg-sidebar-hover data-[state=unchecked]:active:bg-accent-pressed data-[state=checked]:bg-sidebar-active-item data-[state=checked]:font-semibold focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring">
                <Icon aria-hidden="true" className="size-5 text-icon group-data-[state=checked]/theme:text-primary" />{label}
            </RadioGroup.Item>)}
        </RadioGroup.Root>
    </div>;
}

// UI-018..UI-022: the existing sign-out flow; a failure shows the safe message 8px under the button until the next attempt.
function SignOutBlock() {
    const { pending, signOut } = useSignOut();
    const [error, setError] = useState<string | null>(null);
    async function run() {
        setError(null);
        setError(await signOut());
    }
    return <div>
        <Button variant="destructive-outline" disabled={pending} onClick={() => void run()} className="h-11 w-full gap-2 rounded-(--radius-control) px-4">
            <LogOut aria-hidden="true" className="size-4" />{pending ? 'Выходим…' : 'Выйти'}
        </Button>
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </div>;
}

/**
 * Account page below 1024 px (docs/ui-specs/account-page.md). The shell's `main` padding (16 / 24, app-shell-margins UI-001
 * in AppShell.tsx) already puts the column 16px from the edges on phones and 24px below the bar on tablets; on tablets the
 * column is min(720px, viewport − 64px) wide, centred, with 40px below it (24 + 16). Keep in sync with AppShell.tsx.
 */
export function AccountPage() {
    return <div className="flex flex-col gap-6 md:mx-auto md:mb-4 md:max-w-[min(720px,calc(100%-16px))]">
        <h1 tabIndex={-1} className="font-serif outline-none text-[30px]/[37.5px] font-semibold tracking-[-0.75px] text-foreground">Аккаунт</h1>
        <ProfileBlock />
        <ThemeChoice />
        <SignOutBlock />
        <p className="text-xs text-muted-foreground">Версия {version}</p>
    </div>;
}
