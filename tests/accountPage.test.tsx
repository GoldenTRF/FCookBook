import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import type { AuthContextValue } from '@/contexts/AuthContext';
import { deferred, makeProfile, makeSession } from './authFixtures';
import { makeAuth, memberAuth, renderWithAuth } from './renderWithAuth';
import { resizeViewport, setViewport } from './viewport';

// docs/ui-specs/account-page.md UI-001..UI-026. jsdom has no layout, so geometry and colours are asserted as class contracts.
vi.mock('../package.json', () => ({ version: '7.8.9' }));
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/services/update-notifications', () => ({
    getAcknowledgedVersion: vi.fn().mockResolvedValue('7.8.9'), acknowledgeVersion: vi.fn(), fetchDeployedVersion: vi.fn().mockResolvedValue(null)
}));
vi.mock('../src/content/news', () => ({ newsReleases: [] }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroups: vi.fn(async () => []) } }));

const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const main = () => within(screen.getByRole('main'));
const heading = () => main().getByRole('heading', { level: 1, name: 'Аккаунт' });
const column = () => heading().parentElement as HTMLElement;
const profileBlock = () => column().children[1] as HTMLElement;
const signOutButton = () => main().getByRole('button', { name: /^(Выйти|Выходим…)$/ });

function openAccount(width = 390, overrides: Partial<AuthContextValue> = {}) {
    setViewport(width);
    const auth = memberAuth({ profile: makeProfile({ username: 'marina' }), ...overrides });
    return { auth, ...renderWithAuth(<AppRoutes />, auth, '/account') };
}

beforeEach(() => localStorage.clear());

describe('account page route (account-page)', () => {
    it.each([390, 834])('UI-001 shows the account page inside the shell for an approved member at %s px', width => {
        openAccount(width);
        expect(heading()).toBeTruthy();
        expect(screen.getByRole('banner')).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe('/account');
    });
    it('UI-001 redirects a signed-out visitor to login as for /recipes', () => {
        setViewport(390);
        renderWithAuth(<AppRoutes />, makeAuth(), '/account');
        expect(screen.getByTestId('location').textContent).toBe('/login');
    });
    it('UI-001 keeps a pending account on its status page and leaves /account/status unchanged', () => {
        setViewport(390);
        renderWithAuth(<AppRoutes />, makeAuth({ session: makeSession(), profile: makeProfile({ status: 'pending' }), isAuthenticated: true }), '/account');
        expect(screen.getByTestId('location').textContent).toBe('/account/status');
        expect(screen.getByRole('heading', { name: 'Заявка на рассмотрении' })).toBeTruthy();
    });
    it.each([1024, 1280])('UI-002 shows the full-screen 404 without the shell at %s px', width => {
        openAccount(width);
        expect(screen.getByRole('heading', { name: 'Страница не найдена' })).toBeTruthy();
        expect(screen.queryByRole('navigation', { name: 'Основная навигация' })).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Аккаунт' })).toBeNull();
        expect(screen.getByRole('link', { name: 'На главную' }).getAttribute('href')).toBe('/');
    });
    it('UI-002 switches to the 404 when widened to 1024 px and back to the page when narrowed', () => {
        openAccount(834);
        expect(heading()).toBeTruthy();
        resizeViewport(1024);
        expect(screen.getByRole('heading', { name: 'Страница не найдена' })).toBeTruthy();
        expect(screen.queryByRole('banner', { name: undefined })?.querySelector('[aria-label^="Открыть меню"]') ?? null).toBeNull();
        resizeViewport(834);
        expect(heading()).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Страница не найдена' })).toBeNull();
    });
});

describe('account page frame and layout (account-page)', () => {
    it('UI-003 shows the phone bottom bar with no active tab and the title in the scrolled top bar', () => {
        openAccount(390);
        const bottom = within(screen.getByRole('navigation', { name: 'Нижняя навигация' }));
        expect(bottom.queryAllByRole('link', { current: 'page' })).toEqual([]);
        vi.spyOn(heading(), 'getBoundingClientRect').mockReturnValue({ bottom: 30, top: -10, height: 40 } as DOMRect);
        Object.defineProperty(window, 'scrollY', { value: 200, configurable: true });
        try {
            act(() => { fireEvent.scroll(window); });
            expect(within(screen.getByRole('banner')).getByText('Аккаунт')).toBeTruthy();
        } finally {
            Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
        }
    });
    it('UI-004 shows the tablet top bar with «+» and no bottom bar', () => {
        openAccount(834);
        expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Добавить рецепт' })).toBeTruthy();
        expect(screen.queryByRole('navigation', { name: 'Нижняя навигация' })).toBeNull();
    });
    it('UI-005 UI-006 UI-007 UI-008 lays out one column on the page background, 24px apart', () => {
        openAccount(390);
        expect(classes(column()).some(name => /(^|:)bg-/.test(name))).toBe(false);
        // app-shell-margins UI-004: main pads 16 / 24, so only the tablet column width and its 40px bottom need classes.
        expect(classes(column())).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-6', 'md:mx-auto', 'md:mb-4',
            'md:max-w-[min(720px,calc(100%-16px))]']));
        expect(classes(column()).some(name => /^(sm:|md:)?-m[xytb]?-/.test(name))).toBe(false);
        const [title, profile, theme, signOut, version] = [...column().children];
        expect(title).toBe(heading());
        expect(within(profile as HTMLElement).getByText('marina')).toBeTruthy();
        expect(within(theme as HTMLElement).getByRole('radiogroup', { name: 'Тема' })).toBeTruthy();
        expect((signOut as HTMLElement).contains(signOutButton())).toBe(true);
        expect(version.textContent).toBe('Версия 7.8.9');
        expect(column().children).toHaveLength(5);
    });
    it('UI-009 has a single serif 30/37.5 «Аккаунт» heading', () => {
        openAccount(390);
        expect(main().getAllByRole('heading', { level: 1 })).toEqual([heading()]);
        expect(classes(heading())).toEqual(expect.arrayContaining(['font-serif', 'text-[30px]/[37.5px]', 'font-semibold', 'tracking-[-0.75px]', 'text-foreground']));
    });
    it.each([[false, 'Пользователь'], [true, 'Администратор']])('UI-010 UI-011 shows a static profile block (admin: %s)', (isAdmin, role) => {
        openAccount(390, { isAdmin });
        const block = profileBlock();
        expect(classes(block)).toEqual(expect.arrayContaining(['flex', 'items-center', 'gap-4', 'rounded-md', 'bg-sidebar', 'p-4']));
        expect(classes(block).some(name => /^border/.test(name))).toBe(false);
        const avatar = within(block).getByText('M');
        expect(avatar.getAttribute('aria-hidden')).toBe('true');
        expect(classes(avatar)).toEqual(expect.arrayContaining(['size-14', 'shrink-0', 'rounded-full', 'bg-sidebar-active-item', 'text-lg', 'font-semibold', 'text-foreground']));
        expect(classes(avatar.nextElementSibling)).toEqual(expect.arrayContaining(['flex', 'min-w-0', 'flex-col', 'gap-1']));
        expect(classes(within(block).getByText('marina'))).toEqual(expect.arrayContaining(['truncate', 'text-base', 'font-semibold', 'text-foreground']));
        expect(classes(within(block).getByText(role))).toEqual(expect.arrayContaining(['truncate', 'text-sm', 'text-muted-foreground']));
        expect(block.querySelector('a, button, input, [tabindex]')).toBeNull();
    });
});

describe('account page theme choice (account-page)', () => {
    it('UI-012 UI-013 UI-015 UI-025 shows «Тема» and three equal radio tiles reflecting the current theme', () => {
        openAccount(320);
        const group = main().getByRole('radiogroup', { name: 'Тема' });
        const label = group.previousElementSibling;
        expect(label?.textContent).toBe('Тема');
        expect(classes(label)).toEqual(expect.arrayContaining(['text-sm', 'font-medium', 'text-muted-foreground']));
        expect(classes(group)).toEqual(expect.arrayContaining(['mt-2', 'grid', 'grid-cols-3', 'gap-2']));
        const radios = within(group).getAllByRole('radio');
        expect(radios.map(radio => radio.textContent)).toEqual(['Светлая', 'Тёмная', 'Системная']);
        expect(radios.map(radio => radio.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true']);
        for (const [radio, icon] of radios.map((radio, index) => [radio, ['sun', 'moon', 'monitor'][index]] as const)) {
            expect(classes(radio)).toEqual(expect.arrayContaining(['flex', 'h-[70px]', 'flex-col', 'items-center', 'justify-center', 'gap-1.5',
                'rounded-(--radius-control)', 'px-1', 'py-3', 'text-sm', 'whitespace-nowrap']));
            expect(classes(radio).some(name => /(^|:)(truncate|text-ellipsis)$/.test(name))).toBe(false);
            const svg = radio.querySelector(`svg.lucide-${icon}`);
            expect(svg?.getAttribute('aria-hidden')).toBe('true');
            expect(classes(svg)).toContain('size-5');
        }
    });
    it('UI-014 styles the tile states with tokens and an outer focus ring', () => {
        openAccount(390);
        const tile = main().getByRole('radio', { name: 'Тёмная' });
        expect(classes(tile)).toEqual(expect.arrayContaining(['bg-sidebar', 'text-foreground', 'data-[state=unchecked]:hover:bg-sidebar-hover',
            'data-[state=unchecked]:active:bg-accent-pressed', 'data-[state=checked]:bg-sidebar-active-item', 'data-[state=checked]:font-semibold',
            'outline-none', 'focus-visible:outline-2', 'focus-visible:outline-solid', 'focus-visible:outline-offset-2', 'focus-visible:outline-ring']));
        expect(classes(tile.querySelector('svg'))).toEqual(expect.arrayContaining(['text-icon', 'group-data-[state=checked]/theme:text-primary']));
    });
    it('UI-016 applies and stores a clicked theme', async () => {
        const user = userEvent.setup();
        openAccount(390);
        await user.click(main().getByRole('radio', { name: 'Тёмная' }));
        expect(main().getByRole('radio', { name: 'Тёмная' }).getAttribute('aria-checked')).toBe('true');
        expect(localStorage.getItem('fcookbook-theme')).toBe('dark');
        expect(document.documentElement.classList.contains('dark')).toBe(true);
    });
    it('UI-017 UI-026 enters on the checked tile, moves with wrapping arrows and then tabs to «Выйти»', async () => {
        const user = userEvent.setup();
        localStorage.setItem('fcookbook-theme', 'light');
        openAccount(390);
        const radio = (name: string) => main().getByRole('radio', { name });
        const topBarLast = within(screen.getByRole('banner')).getByRole('button', { name: /^Открыть меню/ });
        topBarLast.focus();
        await user.tab();
        expect(document.activeElement).toBe(radio('Светлая'));
        // Radix moves focus after the key-down handler and selects only while the arrow is held, as in a browser.
        const press = async (key: string) => { await user.keyboard(`{${key}>}`); await user.keyboard(`{/${key}}`); };
        await press('ArrowRight');
        expect(document.activeElement).toBe(radio('Тёмная'));
        expect(radio('Тёмная').getAttribute('aria-checked')).toBe('true');
        await press('ArrowLeft');
        await press('ArrowLeft');
        expect(document.activeElement).toBe(radio('Системная'));
        expect(radio('Системная').getAttribute('aria-checked')).toBe('true');
        expect(localStorage.getItem('fcookbook-theme')).toBe('system');
        await user.tab();
        expect(document.activeElement).toBe(signOutButton());
        await user.tab();
        expect(screen.getByRole('main').contains(document.activeElement)).toBe(false);
    });
});

describe('account page sign-out (account-page)', () => {
    it('UI-018 UI-019 UI-025 shows a full-width 44px destructive outline «Выйти» with a 16px icon', () => {
        openAccount(390);
        const button = signOutButton();
        expect(button.tagName).toBe('BUTTON');
        expect(button.getAttribute('data-variant')).toBe('destructive-outline');
        expect(classes(button)).toEqual(expect.arrayContaining(['h-11', 'w-full', 'gap-2', 'rounded-(--radius-control)', 'px-4', 'border-destructive']));
        const icon = button.querySelector('svg.lucide-log-out');
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(icon)).toContain('size-4');
    });
    it('UI-020 signs out without confirmation and ends on the login page', async () => {
        const user = userEvent.setup();
        const { auth, rerenderAuth } = openAccount(390);
        await user.click(signOutButton());
        expect(auth.signOut).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('dialog')).toBeNull();
        rerenderAuth(makeAuth());
        expect(screen.getByTestId('location').textContent).toBe('/login');
    });
    it('UI-021 UI-022 disables the pending button and shows the safe error between the button and the version', async () => {
        const user = userEvent.setup();
        const request = deferred<void>();
        const second = deferred<void>();
        const signOut = vi.fn().mockReturnValueOnce(request.promise).mockReturnValueOnce(second.promise);
        openAccount(390, { signOut });
        await user.click(signOutButton());
        const pending = main().getByRole<HTMLButtonElement>('button', { name: 'Выходим…' });
        expect(pending.disabled).toBe(true);
        expect(pending.querySelector('svg.lucide-log-out')).not.toBeNull();
        await act(async () => { request.reject(new Error('raw-secret-detail')); await request.promise.catch(() => {}); });
        const alert = await main().findByRole('alert');
        expect(alert.textContent).toBe('Не удалось выполнить действие. Попробуйте позже.');
        expect(classes(alert)).toEqual(expect.arrayContaining(['mt-2', 'text-sm', 'text-destructive']));
        expect(signOutButton().textContent).toBe('Выйти');
        expect((signOutButton() as HTMLButtonElement).disabled).toBe(false);
        expect(alert.previousElementSibling).toBe(signOutButton());
        expect(alert.parentElement?.nextElementSibling?.textContent).toBe('Версия 7.8.9');
        expect(document.body.textContent).not.toContain('raw-secret-detail');
        await user.click(signOutButton());
        expect(signOut).toHaveBeenCalledTimes(2);
        expect(main().queryByRole('alert')).toBeNull();
        await waitFor(() => expect(main().getByRole('button', { name: 'Выходим…' })).toBeTruthy());
    });
    it('UI-023 ends with the plain, unfocusable version line', () => {
        openAccount(390);
        const version = column().lastElementChild as HTMLElement;
        expect(version.textContent).toBe('Версия 7.8.9');
        expect(version.tagName).toBe('P');
        expect(classes(version)).toEqual(expect.arrayContaining(['text-xs', 'text-muted-foreground']));
        expect(version.querySelector('a, button, [tabindex]')).toBeNull();
    });
    it('UI-024 uses no raw colour literals', () => {
        openAccount(390, { isAdmin: true });
        expect(column().outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
    });
});
