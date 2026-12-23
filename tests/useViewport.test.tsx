import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useViewport } from '@/hooks/useViewport';
import { resizeViewport, setViewport } from './viewport';

// docs/ui-specs/mobile-top-bar-sheet.md UI-001, UI-050 and account-page.md UI-002, UI-007: the JS viewport class must use
// the same rem breakpoints as Tailwind's `md` (48rem) and `lg` (64rem), so that both agree at any browser font size.
describe('useViewport', () => {
    it('UI-001 UI-050 queries the Tailwind md and lg breakpoints in rem', () => {
        setViewport(1280);
        const matchMedia = vi.spyOn(window, 'matchMedia');
        renderHook(() => useViewport());
        const queries = new Set(matchMedia.mock.calls.map(([query]) => query));
        expect([...queries].sort()).toEqual(['(min-width: 48rem)', '(min-width: 64rem)']);
    });
    it('UI-001 UI-050 switches phone, tablet and desktop at 48rem and 64rem', () => {
        setViewport(767);
        const { result } = renderHook(() => useViewport());
        expect(result.current).toBe('phone');
        resizeViewport(768);
        expect(result.current).toBe('tablet');
        resizeViewport(1023);
        expect(result.current).toBe('tablet');
        resizeViewport(1024);
        expect(result.current).toBe('desktop');
    });
});
