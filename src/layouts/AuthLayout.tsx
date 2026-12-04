import type { PropsWithChildren } from 'react';
import { Outlet } from 'react-router';
import { AppLogo } from '@/components/common/AppLogo';
import { ThemeSwitcher } from '@/components/common/ThemeSwitcher';

export function AuthLayout({ children }: PropsWithChildren) {
    return <div className="flex min-h-svh flex-col">
        <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8 sm:py-7"><AppLogo /><ThemeSwitcher /></header>
        <main className="flex flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-10"><div className="w-full max-w-md">{children ?? <Outlet />}</div></main>
        <footer className="px-5 py-6 text-center text-sm text-muted-foreground">Любимые рецепты. Близкие люди.</footer>
    </div>;
}
