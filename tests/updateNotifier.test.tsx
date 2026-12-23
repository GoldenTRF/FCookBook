import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { getAcknowledgedVersion, acknowledgeVersion, fetchDeployedVersion } from '@/services/update-notifications';
import { version as bundleVersion } from '../package.json';
import { deferred, makeProfile, makeSession } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

vi.mock('../src/services/update-notifications', () => ({
    getAcknowledgedVersion: vi.fn(), acknowledgeVersion: vi.fn(), fetchDeployedVersion: vi.fn()
}));
vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/content/news', () => ({ newsReleases: [{ version: '7.2.0', groups: [{ title: 'Группа', items: ['Пункт'] }] }] }));
vi.mock('../src/services/recipes', async () => {
    const { makeRecipe, categories, MockRecipeSavedReadError } = await import('./recipeFixtures');
    return { RecipeSavedReadError: MockRecipeSavedReadError, recipeService: {
        listRecipes: vi.fn().mockResolvedValue([makeRecipe()]), listRecipesByCreator: vi.fn().mockResolvedValue([makeRecipe()]),
        getRecipe: vi.fn().mockResolvedValue(makeRecipe()), listCategories: vi.fn().mockResolvedValue(categories),
        createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
    } };
});

const readAcknowledged = vi.mocked(getAcknowledgedVersion);
const acknowledge = vi.mocked(acknowledgeVersion);
const fetchDeployed = vi.mocked(fetchDeployedVersion);
const olderVersion = '0.0.1';
const newerVersion = '999.0.0';
const tenMinutes = 10 * 60 * 1000;
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const desktopNav = () => within(screen.getByRole('navigation', { name: 'Основная навигация' }));
const location = () => screen.getByTestId('location').textContent;
const dotIn = (element: Element) => element.querySelector('[data-slot="news-indicator"]');

beforeEach(() => {
    localStorage.clear();
    readAcknowledged.mockReset().mockResolvedValue(bundleVersion);
    acknowledge.mockReset().mockImplementation(async value => value);
    fetchDeployed.mockReset().mockResolvedValue(null);
});

describe('News indicator', () => {
    // UN-01: an account that last acknowledged an older release sees the indicator on News and on the menu button.
    it('UN-01 UN-05 shows the indicator when the acknowledged version is older than the bundle', async () => {
        readAcknowledged.mockResolvedValue(olderVersion);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        const news = await desktopNav().findByRole('link', { name: 'Новости, есть новости' });
        expect(dotIn(news)).not.toBeNull();
        const menu = screen.getByRole('button', { name: 'Открыть меню, есть новости' });
        expect(dotIn(menu)).not.toBeNull();
        expect(acknowledge).not.toHaveBeenCalled();
    });
    // UN-01: no stored row means a new account: acknowledge the bundle at once and show nothing.
    it('UN-01 acknowledges the bundle version for a new account and shows no indicator', async () => {
        readAcknowledged.mockResolvedValue(null);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await waitFor(() => expect(acknowledge).toHaveBeenCalledWith(bundleVersion));
        expect(desktopNav().getByRole('link', { name: 'Новости' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Открыть меню' })).toBeTruthy();
        expect(document.querySelector('[data-slot="news-indicator"]')).toBeNull();
    });
    // UN-01: equal or newer acknowledgements, and read failures, show nothing and keep the app usable.
    it.each([
        ['equal', () => readAcknowledged.mockResolvedValue(bundleVersion)],
        ['newer', () => readAcknowledged.mockResolvedValue(newerVersion)],
        ['failed', () => readAcknowledged.mockRejectedValue(new Error('private-details'))]
    ])('UN-01 shows no indicator when the acknowledgement read is %s', async (_case, arrange) => {
        arrange();
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await waitFor(() => expect(readAcknowledged).toHaveBeenCalled());
        await act(async () => { await Promise.resolve(); });
        expect(await screen.findByText('Пирог')).toBeTruthy();
        expect(document.querySelector('[data-slot="news-indicator"]')).toBeNull();
        expect(screen.getByRole('button', { name: 'Открыть меню' })).toBeTruthy();
        expect(acknowledge).not.toHaveBeenCalled();
        expect(document.body.textContent).not.toContain('private-details');
    });
    // UN-03, UN-04: a decorative 10px destructive circle pushed to the item's right end, 16px from its right edge. The desktop
    // panel's 8px dot (sidebar-desktop UI-024) is covered below and in navigation.test.tsx.
    it.each([['mobile', 'Мобильная навигация']])('UN-03 UN-04 renders the %s sidebar dot at the item end', async (layout, name) => {
        const user = userEvent.setup();
        readAcknowledged.mockResolvedValue(olderVersion);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await desktopNav().findByRole('link', { name: 'Новости, есть новости' });
        if (layout === 'mobile') await user.click(screen.getByRole('button', { name: 'Открыть меню, есть новости' }));
        const news = within(screen.getByRole('navigation', { name })).getByRole('link', { name: 'Новости, есть новости' });
        expect(classes(news)).toContain('px-3');
        const dot = dotIn(news);
        expect(dot?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(dot)).toEqual(expect.arrayContaining(['size-2.5', 'shrink-0', 'rounded-full', 'bg-destructive', 'ml-auto', 'mr-1']));
    });
    // sidebar-desktop UI-024 (supersedes UN-04 on desktop): an 8px in-flow dot, the item's last element, 12px from its right edge.
    it('UI-024 renders the desktop sidebar dot at the item end', async () => {
        readAcknowledged.mockResolvedValue(olderVersion);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        const news = await desktopNav().findByRole('link', { name: 'Новости, есть новости' });
        expect(classes(news)).toContain('px-3');
        const dot = dotIn(news);
        expect(news.lastElementChild).toBe(dot);
        expect(dot?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(dot)).toEqual(expect.arrayContaining(['size-2', 'shrink-0', 'rounded-full', 'bg-destructive', 'ml-auto']));
        expect(classes(dot)).not.toContain('mr-1');
    });
    // UN-05: the menu button dot is centred on the button's top-right corner.
    it('UN-05 centres the menu button dot on its top-right corner', async () => {
        readAcknowledged.mockResolvedValue(olderVersion);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        const menu = await screen.findByRole('button', { name: 'Открыть меню, есть новости' });
        expect(classes(menu)).toContain('relative');
        const dot = dotIn(menu);
        expect(dot?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(dot)).toEqual(expect.arrayContaining(['absolute', '-top-[5px]', '-right-[5px]', 'size-2.5', 'rounded-full', 'bg-destructive']));
    });
    // UN-05: the admin shell has no News item, so its menu button never shows the dot.
    it('UN-05 shows no dot in the administration shell', async () => {
        readAcknowledged.mockResolvedValue(olderVersion);
        renderWithAuth(<AppRoutes />, memberAuth({ isAdmin: true, profile: makeProfile({ role: 'admin' }) }), '/admin');
        await waitFor(() => expect(readAcknowledged).toHaveBeenCalled());
        await act(async () => { await Promise.resolve(); });
        expect(screen.getByRole('button', { name: 'Открыть меню' })).toBeTruthy();
        expect(document.querySelector('[data-slot="news-indicator"]')).toBeNull();
    });
    // UN-02: opening News from the sidebar acknowledges the bundle and hides the indicator for the rest of the session.
    it('UN-02 hides the indicator after opening News from the sidebar', async () => {
        const user = userEvent.setup();
        readAcknowledged.mockResolvedValue(olderVersion);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await user.click(await desktopNav().findByRole('link', { name: 'Новости, есть новости' }));
        expect(location()).toBe('/news');
        expect(desktopNav().getByRole('link', { name: 'Новости' })).toBeTruthy();
        expect(document.querySelector('[data-slot="news-indicator"]')).toBeNull();
        await waitFor(() => expect(acknowledge).toHaveBeenCalledWith(bundleVersion));
        await user.click(desktopNav().getByRole('link', { name: 'Все рецепты' }));
        expect(location()).toBe('/recipes');
        expect(document.querySelector('[data-slot="news-indicator"]')).toBeNull();
        expect(screen.getByRole('button', { name: 'Открыть меню' })).toBeTruthy();
    });
    // UN-02: a failed write still hides the indicator locally for this session.
    it('UN-02 keeps the indicator hidden when the acknowledgement write fails', async () => {
        const user = userEvent.setup();
        readAcknowledged.mockResolvedValue(olderVersion);
        acknowledge.mockRejectedValue(new Error('private-details'));
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await user.click(await desktopNav().findByRole('link', { name: 'Новости, есть новости' }));
        await waitFor(() => expect(acknowledge).toHaveBeenCalledWith(bundleVersion));
        await user.click(desktopNav().getByRole('link', { name: 'Все рецепты' }));
        expect(document.querySelector('[data-slot="news-indicator"]')).toBeNull();
        expect(document.body.textContent).not.toContain('private-details');
    });
    // UN-02: a direct /news visit acknowledges too, even when the read returns after the visit.
    it('UN-02 acknowledges on a direct /news visit and ignores a late older read', async () => {
        const user = userEvent.setup();
        const read = deferred<string | null>();
        readAcknowledged.mockReturnValue(read.promise);
        renderWithAuth(<AppRoutes />, memberAuth(), '/news');
        await waitFor(() => expect(acknowledge).toHaveBeenCalledWith(bundleVersion));
        await act(async () => { read.resolve(olderVersion); await read.promise; });
        await user.click(desktopNav().getByRole('link', { name: 'Все рецепты' }));
        expect(location()).toBe('/recipes');
        expect(document.querySelector('[data-slot="news-indicator"]')).toBeNull();
    });
    // UN-01 race protection: the state is per account, so a late read for the previous account is ignored.
    it('UN-01 ignores a late acknowledgement read of the previous account after an account switch', async () => {
        const first = deferred<string | null>();
        readAcknowledged.mockReturnValueOnce(first.promise).mockResolvedValueOnce(bundleVersion);
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await waitFor(() => expect(readAcknowledged).toHaveBeenCalledTimes(1));
        rerenderAuth(memberAuth({ session: makeSession('member-2'), profile: makeProfile({ id: 'member-2', username: 'member_2' }) }));
        await waitFor(() => expect(readAcknowledged).toHaveBeenCalledTimes(2));
        await act(async () => { first.resolve(olderVersion); await first.promise; });
        expect(document.querySelector('[data-slot="news-indicator"]')).toBeNull();
        expect(screen.getByRole('button', { name: 'Открыть меню' })).toBeTruthy();
        expect(acknowledge).not.toHaveBeenCalled();
    });
});

describe('in-session update prompt', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    });
    const setVisibility = (state: DocumentVisibilityState) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
        document.dispatchEvent(new Event('visibilitychange'));
    };
    async function flush(ms = 0) { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); }

    // UN-06: every 10 minutes the deployed version is read; a newer one shows the prompt.
    it('UN-06 polls every 10 minutes and shows the prompt for a newer deployed version', async () => {
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await flush();
        expect(fetchDeployed).not.toHaveBeenCalled();
        await flush(tenMinutes);
        expect(fetchDeployed).toHaveBeenCalledTimes(1);
        expect(fetchDeployed.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        fetchDeployed.mockResolvedValue(newerVersion);
        await flush(tenMinutes);
        expect(fetchDeployed).toHaveBeenCalledTimes(2);
        expect(screen.getByRole('alertdialog', { name: 'Вышла новая версия, обновите сайт' })).toBeTruthy();
    });
    // UN-06: lower, equal and unavailable versions never show the prompt.
    it.each([['lower', '0.0.1'], ['equal', bundleVersion], ['unavailable', null]])('UN-06 ignores a %s deployed version', async (_case, deployed) => {
        fetchDeployed.mockResolvedValue(deployed);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await flush(tenMinutes);
        expect(fetchDeployed).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(screen.getByRole('navigation', { name: 'Основная навигация' })).toBeTruthy();
    });
    // UN-06: becoming visible triggers a check; becoming hidden does not.
    it('UN-06 checks when the tab becomes visible', async () => {
        fetchDeployed.mockResolvedValue(newerVersion);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await flush();
        act(() => setVisibility('hidden'));
        await flush();
        expect(fetchDeployed).not.toHaveBeenCalled();
        act(() => setVisibility('visible'));
        await flush();
        expect(fetchDeployed).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('alertdialog', { name: 'Вышла новая версия, обновите сайт' })).toBeTruthy();
    });
    // UN-06: an in-flight request is aborted on unmount.
    it('UN-06 aborts an in-flight check on unmount', async () => {
        const pending = deferred<string | null>();
        fetchDeployed.mockReturnValue(pending.promise);
        const { unmount } = renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await flush(tenMinutes);
        const signal = fetchDeployed.mock.calls[0][0];
        expect(signal?.aborted).toBe(false);
        unmount();
        expect(signal?.aborted).toBe(true);
    });
    // UN-06, UN-07: once shown the prompt stays: later checks, time, Escape and clicks on it do not dismiss it.
    it('UN-06 UN-07 keeps the prompt once it is shown', async () => {
        fetchDeployed.mockResolvedValue(newerVersion);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await flush(tenMinutes);
        const prompt = screen.getByRole('alertdialog', { name: 'Вышла новая версия, обновите сайт' });
        fetchDeployed.mockResolvedValue(null);
        await flush(tenMinutes * 3);
        act(() => setVisibility('visible'));
        await flush();
        expect(fetchDeployed).toHaveBeenCalledTimes(1);
        act(() => { prompt.querySelector('[data-slot="update-prompt"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
        act(() => { document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
        await flush(10_000);
        expect(screen.getByRole('alertdialog', { name: 'Вышла новая версия, обновите сайт' })).toBeTruthy();
    });
    // UN-07: toast surface with a warning icon, the message and a refresh icon button that reloads the page.
    it('UN-07 renders the warning prompt on the toast surface and reloads on «Обновить»', async () => {
        const reload = vi.fn();
        vi.stubGlobal('location', { ...window.location, reload });
        fetchDeployed.mockResolvedValue(newerVersion);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await flush(tenMinutes);
        const prompt = screen.getByRole('alertdialog', { name: 'Вышла новая версия, обновите сайт' });
        const card = prompt.querySelector('[data-slot="update-prompt"]');
        expect(classes(card)).toEqual(expect.arrayContaining(['rounded-3xl', 'border', 'bg-card', 'shadow-xl', 'animate-in']));
        expect(card?.textContent).toBe('Вышла новая версия, обновите сайт');
        const warning = card?.querySelector('svg.lucide-triangle-alert');
        expect(warning?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(warning)).toEqual(expect.arrayContaining(['size-5', 'text-warning']));
        const refresh = within(prompt).getByRole('button', { name: 'Обновить' });
        const refreshIcon = refresh.querySelector('svg.lucide-rotate-cw');
        expect(refreshIcon?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(refreshIcon)).toEqual(expect.arrayContaining(['size-5', 'text-primary']));
        act(() => refresh.click());
        expect(reload).toHaveBeenCalledTimes(1);
    });
    // UN-08: history navigation under the prompt would change the route behind it, so it reloads instead.
    it('UN-08 reloads on browser history navigation while the prompt is shown', async () => {
        const reload = vi.fn();
        vi.stubGlobal('location', { ...window.location, reload });
        fetchDeployed.mockResolvedValue(newerVersion);
        const { unmount } = renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
        expect(reload).not.toHaveBeenCalled();
        await flush(tenMinutes);
        act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
        expect(reload).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByRole('alertdialog', { name: 'Вышла новая версия, обновите сайт' })).toBeTruthy();
        unmount();
        window.dispatchEvent(new PopStateEvent('popstate'));
        expect(reload).toHaveBeenCalledTimes(1);
    });
    // UN-08: an overlay below the prompt, focus on «Обновить», and the rest of the app hidden and unreachable.
    // ADR 0017: the prompt opens without a user action, so its container takes focus and draws no ring.
    it('UN-08 ADR 0017 blocks the rest of the interface and focuses the prompt container without a ring', async () => {
        fetchDeployed.mockResolvedValue(newerVersion);
        renderWithAuth(<AppRoutes />, memberAuth(), '/recipes');
        await flush(tenMinutes);
        const prompt = screen.getByRole('alertdialog', { name: 'Вышла новая версия, обновите сайт' });
        const refresh = within(prompt).getByRole('button', { name: 'Обновить' });
        expect(document.activeElement).toBe(prompt);
        expect(classes(prompt)).toContain('outline-none');
        expect(classes(document.querySelector('[data-slot="update-prompt-overlay"]'))).toEqual(expect.arrayContaining(['fixed', 'inset-0', 'z-50', 'bg-foreground/25']));
        // The background is hidden from assistive technology (live regions stay exposed by design) and pointer input
        // outside the prompt is disabled.
        expect(screen.queryByRole('navigation')).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Все рецепты' })).toBeNull();
        expect(screen.queryByRole('link')).toBeNull();
        expect(screen.getAllByRole('button')).toEqual([refresh]);
        expect(document.body.style.pointerEvents).toBe('none');
        vi.useRealTimers();
        await userEvent.setup().tab();
        expect(document.activeElement).toBe(refresh);
    });
});
