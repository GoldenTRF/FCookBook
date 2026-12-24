import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/app-shell-margins.md UI-001..UI-003 and app-shell-margins-v2.md UI-007. jsdom has no layout,
// so the geometry is asserted as the class contract of the shell's `main`.
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroups: vi.fn(async () => []) } }));

function Shell({ admin }: { admin: boolean }) {
    return <Routes><Route element={admin ? <AdminLayout /> : <AppLayout />}>
        {['/recipes', '/news', '/random', '/recipes/:id', '/admin/users'].map(path => <Route key={path} path={path} element={<h1>Страница</h1>} />)}
    </Route></Routes>;
}

const mainClasses = () => screen.getByRole('main').getAttribute('class')?.split(/\s+/) ?? [];
const clearance = 'pb-[calc(82px+env(safe-area-inset-bottom))]';

function renderShell(path: string, width: number) {
    setViewport(width);
    const admin = path.startsWith('/admin');
    return renderWithAuth(<Shell admin={admin} />, memberAuth({ isAdmin: admin }), path);
}

beforeEach(() => localStorage.clear());

describe('app shell margins (app-shell-margins)', () => {
    it.each([['/recipes', 390], ['/random', 390], ['/news', 834], ['/admin/users', 1280]])(
        'UI-001 pads main 16 / 24 / 32 on all sides with no sm or xl step on %s at %s px', (path, width) => {
            renderShell(path, width);
            const list = mainClasses();
            expect(list).toEqual(expect.arrayContaining(['p-4', 'md:p-6', 'lg:p-8']));
            expect(list.some(name => /^(sm|xl|2xl):p[xytrbl]?-/.test(name))).toBe(false);
            expect(list.some(name => /^p[xytrbl]?-(5|8|10|12)$/.test(name))).toBe(false);
        });
    it('UI-007 limits main to 1552 px including padding and centres it', () => {
        renderShell('/recipes', 1440);
        const list = mainClasses();
        expect(list).toEqual(expect.arrayContaining(['mx-auto', 'w-full', 'max-w-[1552px]']));
        expect(list.filter(name => name.startsWith('max-w-'))).toEqual(['max-w-[1552px]']);
    });
    it.each(['/recipes', '/news'])('UI-003 reserves 66 + safe area + 16 at the bottom of %s on phones', path => {
        renderShell(path, 390);
        const list = mainClasses();
        expect(list).toContain(clearance);
        expect(list.some(name => name.includes('86px'))).toBe(false);
    });
    it.each([['/random', 390], ['/recipes/abc', 390], ['/recipes', 834]])('UI-003 keeps the plain bottom padding on %s at %s px',
        (path, width) => {
            renderShell(path, width);
            expect(mainClasses().some(name => name.includes('safe-area'))).toBe(false);
        });
});
