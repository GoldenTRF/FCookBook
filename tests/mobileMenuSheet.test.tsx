import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppLayout } from '@/layouts/AppLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { NewsIndicatorContext } from '@/contexts/NewsIndicatorContext';
import { makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { resizeViewport, setViewport } from './viewport';

// docs/ui-specs/mobile-top-bar-sheet.md UI-021..UI-047 (☰ sheet). jsdom has no layout, so geometry and colours are
// asserted as class contracts.
vi.mock('../package.json', () => ({ version: '7.8.9' }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroups: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));

function Shell({ admin = false }: { admin?: boolean }) {
    return <Routes><Route element={admin ? <AdminLayout /> : <AppLayout />}>
        <Route path="/" element={<h1>Главная</h1>} />
        <Route path="/recipes" element={<h1>Каталог</h1>} />
        <Route path="/recipes/:id" element={<h1>Рецепт</h1>} />
        <Route path="/my-recipes" element={<h1>Мои рецепты</h1>} />
        <Route path="/news" element={<h1>Новости</h1>} />
        <Route path="/account" element={<h1>Аккаунт</h1>} />
        <Route path="/random" element={<h1>Случайный</h1>} />
        <Route path="/groups" element={<h1>Группы</h1>} />
        <Route path="/groups/:groupId" element={<h1>Группа</h1>} />
        <Route path="/favourites" element={<h1>Избранное</h1>} />
        <Route path="/favourites/:id" element={<h1>Рецепт из избранного</h1>} />
        <Route path="/favourites/:id/edit" element={<h1>Редактирование рецепта из избранного</h1>} />
        <Route path="/admin" element={<h1>Обзор администрации</h1>} />
        <Route path="/admin/users" element={<h1>Управление пользователями</h1>} />
    </Route></Routes>;
}

const phone = 390;
const tablet = 834;
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const precedes = (first: Node, second: Node) => (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const sheet = () => screen.getByRole('dialog', { name: 'Навигация' });
const inSheet = () => within(sheet());
const menuButton = () => within(screen.getByRole('banner')).getByRole('button', { name: /^Открыть меню/ });
const itemNames = (scope: HTMLElement) => [...scope.querySelectorAll('a, button, [role="link"], p')]
    .map(element => element.getAttribute('aria-label') ?? element.textContent);

async function openSheet(path: string, { width, admin = false, isAdmin = false, unread = false }: {
    width: number; admin?: boolean; isAdmin?: boolean; unread?: boolean;
}) {
    const user = userEvent.setup();
    setViewport(width);
    renderWithAuth(<NewsIndicatorContext.Provider value={unread}><Shell admin={admin} /></NewsIndicatorContext.Provider>,
        memberAuth({ isAdmin, profile: makeProfile({ username: 'marina' }) }), path);
    await user.click(menuButton());
    return user;
}

beforeEach(() => localStorage.clear());

describe('☰ sheet surface and closing (mobile-top-bar-sheet)', () => {
    it.each([[phone, 'right'], [tablet, 'left']] as const)('UI-021 UI-022 opens a borderless %s px sheet from the %s on --sidebar', async (width, side) => {
        await openSheet('/recipes', { width });
        const content = sheet();
        expect(content.getAttribute('data-side')).toBe(side);
        expect(classes(content)).toEqual(expect.arrayContaining([`data-[side=${side}]:w-[min(320px,calc(100vw-16px))]`, 'bg-sidebar',
            'text-sidebar-foreground', 'shadow-(--shadow-menu)', 'p-0', 'gap-0']));
        expect(classes(content).some(name => /(^|:)border-[lrtb]$/.test(name))).toBe(false);
        expect(classes(content)).not.toContain('shadow-lg');
        const overlay = document.querySelector('[data-slot="sheet-overlay"]');
        expect(classes(overlay)).toContain('bg-overlay');
        expect(classes(overlay)).not.toContain('bg-foreground/25');
    });
    it.each([phone, tablet])('UI-023 UI-024 starts with a 56px header row: compact logo and a single «Закрыть меню» (%s px)', async width => {
        await openSheet('/recipes', { width });
        const logo = inSheet().getByRole('link', { name: 'FCookBook' });
        const close = inSheet().getByRole('button', { name: 'Закрыть меню' });
        const header = logo.closest('[data-slot="sheet-brand"]');
        expect(header?.contains(close)).toBe(true);
        expect(classes(header)).toEqual(expect.arrayContaining(['flex', 'h-14', 'shrink-0', 'items-center', 'justify-between', 'py-1.5', 'pr-2', 'pl-4']));
        expect(within(logo).queryByText('Семейные рецепты')).toBeNull();
        expect(classes(close)).toEqual(expect.arrayContaining(['size-11', 'rounded-[7px]']));
        expect(close.querySelector('svg.lucide-x')).not.toBeNull();
        expect(inSheet().getAllByRole('button', { name: /^Закрыть/ })).toEqual([close]);
    });
    it('UI-025 is a modal dialog with a hidden description and the «Мобильная навигация» nav', async () => {
        await openSheet('/recipes', { width: phone });
        expect(sheet().getAttribute('aria-describedby')).toBeTruthy();
        expect(document.getElementById(sheet().getAttribute('aria-describedby') ?? '')?.textContent).toBe('Разделы семейной книги рецептов');
        expect(inSheet().getByRole('navigation', { name: 'Мобильная навигация' })).toBeTruthy();
    });
    it.each(['close', 'escape', 'overlay'])('UI-026 closes by %s and returns focus to ☰', async way => {
        const user = await openSheet('/recipes', { width: phone });
        if (way === 'close') await user.click(inSheet().getByRole('button', { name: 'Закрыть меню' }));
        else if (way === 'escape') await user.keyboard('{Escape}');
        else fireEvent.pointerDown(document.querySelector('[data-slot="sheet-overlay"]')!);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(menuButton());
    });
    it.each([['Новости', '/news'], ['FCookBook', '/'], ['Аккаунт, marina', '/account']])('UI-026 closes after following «%s»', async (name, path) => {
        const user = await openSheet('/recipes', { width: phone });
        await user.click(inSheet().getByRole('link', { name }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByTestId('location').textContent).toBe(path);
    });
    it('UI-027 closes the phone sheet on a mainly horizontal swipe to the right and returns focus to ☰', async () => {
        await openSheet('/recipes', { width: phone });
        const content = sheet();
        fireEvent.touchStart(content, { touches: [{ clientX: 100, clientY: 300 }], changedTouches: [{ clientX: 100, clientY: 300 }] });
        fireEvent.touchEnd(content, { changedTouches: [{ clientX: 220, clientY: 310 }] });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(document.activeElement).toBe(menuButton());
    });
    it.each([[phone, 110, 420], [phone, -120, 310], [tablet, 220, 310]])('UI-027 keeps the sheet open at %s px for a swipe to (%s, %s)', async (width, x, y) => {
        await openSheet('/recipes', { width });
        const content = sheet();
        fireEvent.touchStart(content, { touches: [{ clientX: 100, clientY: 300 }], changedTouches: [{ clientX: 100, clientY: 300 }] });
        fireEvent.touchEnd(content, { changedTouches: [{ clientX: x, clientY: y }] });
        expect(screen.getByRole('dialog', { name: 'Навигация' })).toBeTruthy();
    });
    it.each([[phone, tablet], [tablet, 1024], [tablet, phone]])('UI-028 closes the sheet when the viewport changes from %s to %s px', async (from, to) => {
        await openSheet('/recipes', { width: from });
        resizeViewport(to);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        if (to < 1024) {
            resizeViewport(from);
            expect(screen.queryByRole('dialog')).toBeNull();
        }
    });
    it('UI-029 UI-030 scrolls only the navigation region and pads the account block for the safe area', async () => {
        await openSheet('/recipes', { width: tablet });
        const nav = inSheet().getByRole('navigation', { name: 'Мобильная навигация' });
        expect(classes(nav)).toEqual(expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-y-auto']));
        const account = inSheet().getByRole('link', { name: 'Аккаунт, marina' });
        expect(nav.contains(account)).toBe(false);
        expect(classes(account.parentElement)).toEqual(expect.arrayContaining(['shrink-0', 'px-3', 'pt-2', 'pb-[calc(12px+env(safe-area-inset-bottom))]']));
    });
});

describe('☰ sheet navigation (mobile-top-bar-sheet)', () => {
    it.each([phone, tablet])('UI-031 uses 44px nav items with desktop colours and a 16px icon (%s px)', async width => {
        await openSheet('/recipes', { width });
        const news = inSheet().getByRole('link', { name: 'Новости' });
        expect(classes(news)).toEqual(expect.arrayContaining(['h-11', 'w-full', 'rounded-(--radius-control)', 'px-3', 'gap-2.5', 'text-sm',
            'text-sidebar-foreground', 'hover:bg-sidebar-hover', 'active:bg-accent-pressed', 'focus-visible:ring-2', 'focus-visible:ring-inset']));
        expect(classes(news.querySelector('svg.lucide-newspaper'))).toEqual(expect.arrayContaining(['size-4', 'text-icon']));
        expect(classes(within(news).getByText('Новости'))).toContain('truncate');
    });
    it.each([phone, tablet])('UI-032 shows the 8px unread dot on «Новости» and renames it (%s px)', async width => {
        await openSheet('/recipes', { width, unread: true });
        const news = inSheet().getByRole('link', { name: 'Новости, есть новости' });
        const dot = news.querySelector('[data-slot="news-indicator"]');
        expect(news.lastElementChild).toBe(dot);
        expect(dot?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(dot)).toEqual(expect.arrayContaining(['size-2', 'ml-auto', 'bg-destructive']));
    });
    it.each([
        ['/news', phone, false, 'Новости'], ['/admin', phone, false, 'Администрирование'], ['/admin', phone, true, 'Обзор'],
        ['/admin/users', tablet, true, 'Пользователи'], ['/account', phone, false, 'Аккаунт, marina'], ['/account', tablet, false, 'Аккаунт, marina'],
        ['/recipes/abc', tablet, false, 'Все рецепты'], ['/random', tablet, false, null],
        // groups-page UI-003: «Группы» is current on /groups and /groups/… in the tablet sheet; #237 moved it off the phone sheet.
        ['/groups', phone, false, null], ['/groups/abc', phone, false, null], ['/groups', tablet, false, 'Группы'],
        ['/groups/abc', tablet, false, 'Группы'], ['/my-recipes', tablet, false, 'Мои рецепты'],
        // favourites-page UI-003: «Избранное» is current on /favourites and /favourites/… in the tablet sheet; #237: not on phones.
        ['/favourites', phone, false, null], ['/favourites/abc', phone, false, null], ['/favourites/abc/edit', phone, false, null],
        ['/favourites', tablet, false, 'Избранное'], ['/favourites/abc', tablet, false, 'Избранное'], ['/favourites/abc/edit', tablet, false, 'Избранное']
    ] as const)('UI-033 UI-045 #237 marks the current item on %s at %s px (admin area: %s)', async (path, width, admin, expected) => {
        await openSheet(path, { width, admin, isAdmin: true });
        const current = inSheet().queryAllByRole('link', { current: 'page' }).map(link => link.getAttribute('aria-label') ?? link.textContent);
        expect(current).toEqual(expected ? [expected] : []);
    });
    // groups-page UI-004, UI-005: «Группы» → /groups as a 44px item with the Lucide folder icon in the tablet sheet (#237: not on phones).
    it.each([tablet])('groups-page UI-004 UI-005 links «Группы» to /groups with a 44px item and a folder icon (%s px)', async width => {
        await openSheet('/recipes', { width });
        const groups = inSheet().getByRole('link', { name: 'Группы' });
        expect(groups.getAttribute('href')).toBe('/groups');
        expect(classes(groups)).toContain('h-11');
        expect(groups.querySelector('svg.lucide-folder')?.getAttribute('aria-hidden')).toBe('true');
    });
    // favourites-page UI-004, UI-005: «Избранное» → /favourites as a 44px item with the Lucide heart icon in the tablet sheet (#237: not on phones).
    it.each([tablet])('favourites-page UI-004 UI-005 links «Избранное» to /favourites with a 44px item and a heart icon (%s px)', async width => {
        await openSheet('/recipes', { width });
        const favourites = inSheet().getByRole('link', { name: 'Избранное' });
        expect(favourites.getAttribute('href')).toBe('/favourites');
        expect(classes(favourites)).toContain('h-11');
        expect(favourites.querySelector('svg.lucide-heart')?.getAttribute('aria-hidden')).toBe('true');
    });
    it('UI-045 gives the current account button the active look', async () => {
        await openSheet('/account', { width: phone, isAdmin: true });
        const account = inSheet().getByRole('link', { name: 'Аккаунт, marina' });
        expect(classes(account)).toContain('bg-sidebar-active-item');
        expect(classes(within(account).getByText('M'))).toContain('bg-card');
        expect(classes(within(account).getByText('Администратор'))).toContain('text-foreground');
        expect(classes(account.querySelector('svg.lucide-chevron-right'))).toContain('text-primary');
    });
    // #237 supersedes groups-page UI-005 and favourites-page UI-004 for the phone sheet: both items moved to the bottom bar.
    it('UI-034 UI-035 UI-037 #237 shows only «Новости», «Инструкция» and the account button to a phone member', async () => {
        await openSheet('/recipes', { width: phone });
        const nav = inSheet().getByRole('navigation', { name: 'Мобильная навигация' });
        expect(classes(nav)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-1', 'px-3', 'py-2']));
        expect(itemNames(nav)).toEqual(['Новости', 'Инструкция']);
        for (const name of ['Избранное', 'Группы', 'Все рецепты', 'Мои рецепты', 'Добавить рецепт', 'Случайный рецепт', 'Рецепты', 'Выбрать тему', 'Выйти', 'Версия 7.8.9', 'v7.8.9']) {
            expect(inSheet().queryByText(name), name).toBeNull();
        }
        expect(inSheet().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
    });
    it('UI-035 #237 adds «Администрирование» for a phone administrator', async () => {
        await openSheet('/recipes', { width: phone, isAdmin: true });
        expect(itemNames(inSheet().getByRole('navigation', { name: 'Мобильная навигация' }))).toEqual(['Новости', 'Инструкция', 'Администрирование']);
        expect(inSheet().getByRole('link', { name: 'Администрирование' }).getAttribute('href')).toBe('/admin');
    });
    it.each([phone, tablet])('UI-036 UI-042 shows the admin area at %s px with the label and a pinned return link', async width => {
        await openSheet('/admin', { width, admin: true, isAdmin: true, unread: true });
        const nav = inSheet().getByRole('navigation', { name: 'Мобильная навигация' });
        expect(itemNames(nav)).toEqual(['Администрирование', 'Обзор', 'Пользователи', 'Вернуться к рецептам']);
        expect(classes(nav)).toEqual(expect.arrayContaining(['px-3', 'py-2']));
        expect(classes(within(nav).getByText('Администрирование'))).toEqual(expect.arrayContaining(['px-3', 'pt-3', 'pb-1', 'text-xs', 'text-muted-foreground']));
        const back = within(nav).getByRole('link', { name: 'Вернуться к рецептам' });
        expect(back.getAttribute('href')).toBe('/recipes');
        expect(classes(back.parentElement)).toContain('mt-auto');
        expect(inSheet().queryByRole('button', { name: 'Добавить рецепт' })).toBeNull();
        expect(inSheet().queryByRole('link', { name: /Новости/ })).toBeNull();
        expect(sheet().querySelector('[data-slot="news-indicator"]')).toBeNull();
    });
    it('UI-038 UI-039 UI-041 UI-043 favourites-page UI-005 shows the tablet action block, the recipe group and the pinned links', async () => {
        await openSheet('/recipes', { width: tablet, isAdmin: true });
        const add = inSheet().getByRole('button', { name: 'Добавить рецепт' });
        expect(classes(add.parentElement)).toEqual(expect.arrayContaining(['px-3', 'py-2']));
        expect(classes(add)).toEqual(expect.arrayContaining(['h-11', 'w-full', 'gap-2', 'rounded-(--radius-control)', 'px-4', 'bg-primary',
            'text-primary-foreground', 'hover:bg-primary-hover', 'active:bg-primary-hover', 'focus-visible:outline-2', 'focus-visible:outline-solid',
            'focus-visible:outline-offset-2', 'focus-visible:outline-ring']));
        expect(classes(add.querySelector('svg.lucide-plus'))).toContain('size-5');
        const nav = inSheet().getByRole('navigation', { name: 'Мобильная навигация' });
        expect(nav.contains(add)).toBe(false);
        expect(classes(nav)).toEqual(expect.arrayContaining(['px-3', 'pt-0', 'pb-2']));
        expect(itemNames(nav)).toEqual(['Рецепты', 'Избранное', 'Мои рецепты', 'Группы', 'Все рецепты', 'Случайный рецепт, скоро', 'Новости', 'Инструкция', 'Администрирование']);
        expect(classes(within(nav).getByRole('link', { name: 'Новости' }).parentElement)).toContain('mt-auto');
        const random = within(nav).getByRole('link', { name: 'Случайный рецепт, скоро' });
        expect(random.getAttribute('aria-disabled')).toBe('true');
        expect(classes(random)).toContain('h-11');
        for (const name of ['Выбрать тему', 'Выйти', 'Версия 7.8.9', 'v7.8.9']) expect(inSheet().queryByText(name), name).toBeNull();
        expect(inSheet().queryByRole('button', { name: 'Выбрать тему' })).toBeNull();
    });
    // #195: the sheet action opens the create-recipe wizard (create-recipe-wizard UI-001); × replaces Escape (UI-064).
    it('UI-040 closes the tablet sheet into the create wizard and returns focus to ☰ on ×', async () => {
        const user = await openSheet('/news', { width: tablet });
        const add = inSheet().getByRole('button', { name: 'Добавить рецепт' });
        expect(add.hasAttribute('aria-haspopup')).toBe(false);
        await user.click(add);
        await screen.findByRole('heading', { level: 1, name: 'Новый рецепт' });
        await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Навигация' })).toBeNull());
        await user.click(screen.getByRole('button', { name: 'Закрыть создание рецепта' }));
        await waitFor(() => expect(screen.queryByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(menuButton()));
    });
});

describe('☰ sheet account button and keyboard (mobile-top-bar-sheet)', () => {
    it.each([false, true])('UI-044 UI-046 links to /account with the identity and a chevron (admin: %s)', async isAdmin => {
        await openSheet('/recipes', { width: phone, isAdmin });
        const account = inSheet().getByRole('link', { name: 'Аккаунт, marina' });
        expect(account.getAttribute('href')).toBe('/account');
        expect(account.hasAttribute('aria-haspopup')).toBe(false);
        expect(classes(account)).toEqual(expect.arrayContaining(['h-13', 'w-full', 'p-2', 'gap-2.5', 'rounded-(--radius-control)',
            'hover:bg-sidebar-hover', 'active:bg-sidebar-hover', 'focus-visible:ring-2', 'focus-visible:ring-inset', 'focus-visible:ring-ring']));
        expect(account.hasAttribute('aria-current')).toBe(false);
        const avatar = within(account).getByText('M');
        expect(avatar.getAttribute('aria-hidden')).toBe('true');
        expect(classes(avatar)).toEqual(expect.arrayContaining(['size-8', 'rounded-full', 'bg-sidebar-active-item']));
        expect(within(account).queryByText('Администратор') !== null).toBe(isAdmin);
        expect(classes(account.querySelector('svg.lucide-chevron-right'))).toEqual(expect.arrayContaining(['size-5', 'text-icon']));
    });
    it.each([
        // #237: «Избранное» and «Группы» left the phone sheet for the bottom bar.
        [phone, false, ['FCookBook', 'Закрыть меню', 'Новости', 'Инструкция', 'Аккаунт, marina']],
        [tablet, false, ['FCookBook', 'Закрыть меню', 'Добавить рецепт', 'Избранное', 'Мои рецепты', 'Группы', 'Все рецепты', 'Новости', 'Инструкция', 'Аккаунт, marina']],
        [tablet, true, ['FCookBook', 'Закрыть меню', 'Обзор', 'Пользователи', 'Вернуться к рецептам', 'Аккаунт, marina']]
    ] as const)('UI-047 tabs through the %s px sheet in visual order (admin area: %s)', async (width, admin, expected) => {
        const user = await openSheet(admin ? '/admin' : '/recipes', { width, admin, isAdmin: admin });
        const logo = inSheet().getByRole('link', { name: 'FCookBook' });
        logo.focus();
        const visited = [logo.getAttribute('aria-label') ?? logo.textContent];
        for (let step = 1; step < expected.length; step += 1) {
            await user.tab();
            const active = document.activeElement as HTMLElement;
            visited.push(active.getAttribute('aria-label') ?? active.textContent);
        }
        expect(visited).toEqual(expected);
        expect(precedes(inSheet().getByRole('navigation', { name: 'Мобильная навигация' }), inSheet().getByRole('link', { name: 'Аккаунт, marina' }))).toBe(true);
    });
    it('UI-048 uses no raw colour literals in the sheet', async () => {
        await openSheet('/recipes', { width: tablet, isAdmin: true, unread: true });
        expect(sheet().outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
    });
});
