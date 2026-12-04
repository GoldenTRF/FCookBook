import type { PropsWithChildren } from 'react';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ThemeContext } from './ThemeContext';
import type { Theme } from './ThemeContext';

function storedTheme(): Theme {
    try {
        const value = localStorage.getItem('fcookbook-theme');
        if (value === 'light' || value === 'dark') return value;
    } catch { /* Storage can be disabled by the browser. */ }
    return 'system';
}

function systemIsDark() {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

export function ThemeProvider({ children }: PropsWithChildren) {
    const [theme, selectTheme] = useState<Theme>(storedTheme);
    const subscribe = useCallback((listener: () => void) => {
        if (theme !== 'system' || !window.matchMedia) return () => {};
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        media.addEventListener('change', listener);
        return () => media.removeEventListener('change', listener);
    }, [theme]);
    const dark = useSyncExternalStore(subscribe, systemIsDark);
    const resolvedTheme = theme === 'system' ? (dark ? 'dark' : 'light') : theme;
    const setTheme = useCallback((next: Theme) => {
        selectTheme(next);
        try { localStorage.setItem('fcookbook-theme', next); }
        catch { /* The in-memory choice still works in private browsing. */ }
    }, []);
    useEffect(() => {
        document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
        document.documentElement.style.colorScheme = resolvedTheme;
    }, [resolvedTheme]);

    const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
    return <ThemeContext.Provider value={value}>
        {children}
    </ThemeContext.Provider>;
}
