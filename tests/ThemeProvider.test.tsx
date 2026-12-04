import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { ThemeProvider } from '@/contexts/ThemeProvider';
import { useTheme } from '@/hooks/useTheme';

let dark = true;
const listeners = new Set<() => void>();

beforeEach(() => {
    dark = true;
    listeners.clear();
    localStorage.clear();
    document.documentElement.className = '';
    vi.stubGlobal('matchMedia', vi.fn(() => ({
        matches: dark,
        addEventListener: (_event: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_event: string, listener: () => void) => listeners.delete(listener)
    })));
});

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('theme management', () => {
    it('applies the saved theme before React initializes', () => {
        localStorage.setItem('fcookbook-theme', 'dark');
        expect(existsSync('public/theme-init.js')).toBe(true);
        new Function(readFileSync('public/theme-init.js', 'utf8'))();
        expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
    it.each(['light', 'dark'] as const)('restores an explicit %s preference', theme => {
        localStorage.setItem('fcookbook-theme', theme);
        const { result } = renderHook(useTheme, { wrapper: ThemeProvider });
        expect(result.current.theme).toBe(theme);
        expect(result.current.resolvedTheme).toBe(theme);
        expect(document.documentElement.style.colorScheme).toBe(theme);
    });

    it('persists selection and follows system changes only in system mode', () => {
        const { result, unmount } = renderHook(useTheme, { wrapper: ThemeProvider });
        expect(listeners.size).toBe(1);
        act(() => { dark = false; listeners.forEach(listener => listener()); });
        expect(result.current.resolvedTheme).toBe('light');
        act(() => result.current.setTheme('dark'));
        expect(result.current.resolvedTheme).toBe('dark');
        expect(localStorage.getItem('fcookbook-theme')).toBe('dark');
        expect(listeners.size).toBe(0);
        act(() => result.current.setTheme('system'));
        expect(result.current.resolvedTheme).toBe('light');
        expect(localStorage.getItem('fcookbook-theme')).toBe('system');
        expect(listeners.size).toBe(1);
        unmount();
        expect(listeners.size).toBe(0);
    });

    it('ignores an invalid persisted preference', () => {
        localStorage.setItem('fcookbook-theme', 'untrusted');
        const { result } = renderHook(useTheme, { wrapper: ThemeProvider });
        expect(result.current.theme).toBe('system');
    });

    it('keeps working when browser storage is unavailable', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
        const { result } = renderHook(useTheme, { wrapper: ThemeProvider });
        act(() => result.current.setTheme('light'));
        expect(result.current.resolvedTheme).toBe('light');
    });

    it('explains use outside the provider', () => {
        expect(() => renderHook(useTheme)).toThrow('useTheme must be used within a ThemeProvider');
    });

    it('uses the system preference by default and applies the dark theme', () => {
        const { result } = renderHook(useTheme, { wrapper: ThemeProvider });
        expect(result.current.theme).toBe('system');
        expect(result.current.resolvedTheme).toBe('dark');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(localStorage.getItem('fcookbook-theme')).toBeNull();
    });
});
