import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { makeAuth, memberAuth, renderWithAuth } from './renderWithAuth';
import { makeProfile, makeSession } from './authFixtures';
import { recipeId } from './recipeFixtures';
import { setViewport } from './viewport';

vi.mock('../src/services/auth', () => ({ authService: { getUsers: vi.fn().mockResolvedValue([]) } }));
vi.mock('../src/services/admin-users', () => ({ adminUsersService: { deleteUser: vi.fn() } }));
vi.mock('../src/content/news', () => ({ newsReleases: [
    { version: '7.2.0', groups: [{ title: 'Тестовая группа', items: ['Тестовый пункт'] }] },
    { version: '7.1.0', groups: [{ title: 'Другая группа', items: ['Другой пункт'] }] }
] }));
vi.mock('../src/lib/supabase', () => ({ supabase: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock('../src/services/recipes', async () => {
    const { availableGroupEntries, makeRecipe, categories, MockRecipeSavedReadError } = await import('./recipeFixtures');
    return { RecipeSavedReadError: MockRecipeSavedReadError, recipeService: {
        listRecipes: vi.fn().mockResolvedValue([makeRecipe()]), listRecipesByCreator: vi.fn().mockResolvedValue([makeRecipe()]), getRecipe: vi.fn().mockResolvedValue(makeRecipe()),
        listCategories: vi.fn().mockResolvedValue(categories),
        listGroupSummaries: vi.fn().mockResolvedValue([{ id: 'group-1', name: 'Дачное', recipe_count: 2, color: 7 }]),
        getGroup: vi.fn().mockResolvedValue({ id: 'group-1', name: 'Дачное', recipe_count: 1, color: 7 }),
        listGroupEntries: vi.fn().mockResolvedValue(availableGroupEntries([makeRecipe()])),
        createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn()
    } };
});

describe('complete application route structure', () => {
    it('loads the route graph without Supabase environment configuration', async () => {
        vi.stubEnv('VITE_SUPABASE_URL', '');
        vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
        vi.resetModules();
        try {
            const routes = await import('@/app/router');
            expect(routes.AppRoutes).toBeTypeOf('function');
        } finally {
            vi.unstubAllEnvs();
        }
    });

    // UI-001 (news-v2), UN-09: News lives at /news and renders the bundled changelog, not the placeholder.
    it('UN-09 UI-001 renders the News page at /news', () => {
        renderWithAuth(<AppRoutes />, memberAuth(), '/news');
        const main = within(screen.getByRole('main'));
        expect(main.getByRole('heading', { level: 1, name: 'Новости' })).toBeTruthy();
        expect(main.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['7.2.0 latest', '7.1.0']);
        expect(screen.queryByText('Этот раздел пока в разработке.')).toBeNull();
        expect(main.queryByText('FCookBook')).toBeNull();
        expect(screen.getByTestId('location').textContent).toBe('/news');
    });
    it('renders the static guide at /guide inside the member shell', () => {
        renderWithAuth(<AppRoutes />, memberAuth(), '/guide');
        expect(within(screen.getByRole('main')).getByRole('heading', { level: 1, name: 'Инструкция' })).toBeTruthy();
        expect(screen.getByRole('navigation', { name: 'Основная навигация' })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe('/guide');
    });
    // groups-page UI-001: the list and the group page live inside the member shell.
    it.each([[1280, 'navigation', 'Основная навигация'], [390, 'button', 'Открыть меню']] as const)('groups-page UI-001 renders /groups in the shell at %s px', async (width, role, name) => {
        setViewport(width);
        renderWithAuth(<AppRoutes />, memberAuth(), '/groups');
        const main = within(screen.getByRole('main'));
        expect(main.getByRole('heading', { level: 1, name: 'Группы' })).toBeTruthy();
        expect(await main.findByRole('link', { name: /^Дачное/ })).toBeTruthy();
        expect(screen.getByRole(role, { name })).toBeTruthy();
    });
    it('groups-page UI-001 resolves the tile link /groups/:groupId inside the shell', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), '/groups');
        await user.click(await screen.findByRole('link', { name: /^Дачное/ }));
        expect(screen.getByTestId('location').textContent).toBe('/groups/group-1');
        expect(await within(screen.getByRole('main')).findByRole('heading', { level: 1, name: 'Дачное' })).toBeTruthy();
        expect(screen.getByRole('complementary')).toBeTruthy();
        expect(screen.queryByText('Страница не найдена')).toBeNull();
    });
    // Owner decision 2026-12-27 (issue #173): a group's recipe and its edit form open inside the group.
    // create-recipe-wizard-edit UI-001: the edit address shows the edit wizard (its «Название» field) instead of a dialog.
    it.each([[`/groups/group-1/${recipeId}`, 'article', 'Пирог'], [`/groups/group-1/${recipeId}/edit`, 'textbox', 'Название']] as const)(
        'resolves %s inside the shell', async (path, role, name) => {
            renderWithAuth(<AppRoutes />, memberAuth(), path);
            expect(await screen.findByRole(role, { name })).toBeTruthy();
            expect(screen.queryByText('Страница не найдена')).toBeNull();
        });
    // UN-09 (owner revision): the approved root redirects to the single canonical All recipes URL.
    it('UN-09 redirects the approved member root to All recipes', async () => {
        renderWithAuth(<AppRoutes />, memberAuth(), '/');
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(await screen.findByText('Пирог')).toBeTruthy();
        expect(screen.getByText('Все рецепты', { selector: 'h1' })).toBeTruthy();
        expect(screen.queryByRole('heading', { level: 1, name: 'Новости' })).toBeNull();
    });
    // UN-09: a recipe opened after landing on the root closes back to /recipes.
    it('UN-09 closes a recipe opened after landing on the root back to All recipes', async () => {
        const user = userEvent.setup();
        renderWithAuth(<AppRoutes />, memberAuth(), '/');
        await user.click(await screen.findByRole('link', { name: /Пирог/ }));
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`);
        await user.click(within(dialog).getByRole('link', { name: /^(Все рецепты|Мои рецепты)$/ }));
        await waitFor(() => expect(screen.queryByRole('article')).toBeNull());
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(screen.getByText('Все рецепты', { selector: 'h1' })).toBeTruthy();
    });
    it.each([
        ['/random', 'Случайный рецепт', 'lucide-book-open']
    ])('renders the approved member placeholder %s', (path, title, iconClass) => {
        renderWithAuth(<AppRoutes />, memberAuth(), path);
        expect(screen.getByRole('main').querySelector(`svg.${iconClass}[aria-hidden="true"]`)).toBeTruthy();
        expect(screen.getByRole('heading', { name: title })).toBeTruthy();
        expect(screen.getByText('Этот раздел пока в разработке.')).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(path);
    });
    // recipe-page UI-001, UI-004, UI-009: the recipe is a page that replaces the list. On the edit address the edit
    // wizard replaces the page and the shell, which stay mounted and hidden (create-recipe-wizard-edit UI-001). The
    // create dialog has no route of its own (owner decisions 2026-12-10), see below.
    it.each([
        ['/recipes', 'heading', 'Все рецепты', 'list'],
        ['/recipes/pie', 'article', 'Пирог', 'page'], ['/recipes/pie/edit', 'heading', 'Редактирование рецепта', 'wizard']
    ])('renders the approved recipe route %s', async (path, role, name, behind) => {
        renderWithAuth(<AppRoutes />, memberAuth(), path);
        expect(await screen.findByRole(role, { name })).toBeTruthy();
        expect(screen.queryByText('Этот раздел пока в разработке.')).toBeNull();
        // One visible main navigation: the shell's, or on the edit address the wizard's desktop sidebar (wizard UI-008)
        // while the shell stays hidden.
        expect(screen.getAllByRole('navigation', { name: 'Основная навигация', hidden: true }).filter(nav => !nav.closest('[hidden]'))).toHaveLength(1);
        expect(screen.queryAllByRole('navigation').map(nav => nav.getAttribute('aria-label')).sort())
            .toEqual(behind === 'wizard' ? ['Основная навигация', 'Этапы'] : ['Основная навигация']);
        if (behind === 'list') {
            expect(screen.getByText('Все рецепты', { selector: 'h1' })).toBeTruthy();
        } else {
            const title = await screen.findByText('Пирог', { selector: 'article h1' });
            expect(title.closest('[hidden]') !== null).toBe(behind === 'wizard');
            expect(screen.queryByText('Все рецепты', { selector: 'h1' })).toBeNull();
        }
        expect(screen.getByTestId('location').textContent).toBe(path);
    });
    // Issue #48 AC-3: My Recipes has its own routes in the approved application shell.
    // recipe-page UI-001, UI-004, UI-009: the recipe replaces the My Recipes list; its edit address shows the edit wizard
    // over the hidden recipe page (create-recipe-wizard-edit UI-001).
    it.each([
        ['/my-recipes', 'heading', 'Мои рецепты', 'list'],
        ['/my-recipes/pie', 'article', 'Пирог', 'page'], ['/my-recipes/pie/edit', 'heading', 'Редактирование рецепта', 'wizard']
    ])('renders the approved My Recipes route %s in the My Recipes scope', async (path, role, name, behind) => {
        renderWithAuth(<AppRoutes />, memberAuth(), path);
        expect(await screen.findByRole(role, { name, level: role === 'heading' ? 1 : undefined })).toBeTruthy();
        if (behind === 'list') {
            expect(screen.getByText('Мои рецепты', { selector: 'h1' })).toBeTruthy();
        } else {
            expect(await screen.findByText('Пирог', { selector: 'article h1' })).toBeTruthy();
            expect(screen.queryByText('Мои рецепты', { selector: 'h1' })).toBeNull();
        }
        expect(screen.queryByText('Все рецепты', { selector: 'h1' })).toBeNull();
        expect(screen.queryByText('Страница не найдена')).toBeNull();
        expect(screen.getAllByRole('navigation', { name: 'Основная навигация', hidden: true }).filter(nav => !nav.closest('[hidden]'))).toHaveLength(1);
        expect(screen.getByTestId('location').textContent).toBe(path);
    });
    // Owner decisions 2026-12-10 AC-4: the old create URLs open the create dialog over My Recipes at /my-recipes.
    it.each(['/recipes/new', '/my-recipes/new'])('redirects the old create URL %s to the create wizard over My Recipes', async path => {
        renderWithAuth(<AppRoutes />, memberAuth(), path);
        // #195: the create view is the wizard (create-recipe-wizard UI-001).
        expect(await screen.findByRole('heading', { level: 1, name: 'Новый рецепт' })).toBeTruthy();
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/my-recipes'));
        expect(screen.getByText('Мои рецепты', { selector: 'h1' })).toBeTruthy();
        expect(screen.queryByText('Все рецепты', { selector: 'h1' })).toBeNull();
    });
    it.each([['/admin', 'Администрирование'], ['/admin/users', 'Пользователи']])('renders admin page %s in one shell', async (path, title) => {
        renderWithAuth(<AppRoutes />, memberAuth({ isAdmin: true, profile: makeProfile({ role: 'admin' }) }), path);
        expect(screen.getByRole('heading', { name: title })).toBeTruthy();
        expect(screen.getAllByRole('navigation')).toHaveLength(1);
        if (path === '/admin/users') {
            expect(await screen.findByRole('table', { name: 'Пользователи' })).toBeTruthy();
            expect(screen.queryByText('Этот раздел пока в разработке.')).toBeNull();
        }
    });
    // top-bar-title-scroll UI-009: the top bar title moves focus to the first h1 in #main-content, so every in-shell
    // page h1 is programmatically focusable, outside the Tab order and without a visible outline.
    it.each([
        ['/recipes', false], ['/my-recipes', false], ['/recipes/pie', false], ['/news', false], ['/account', false],
        ['/random', false], ['/admin', true], ['/admin/users', true], ['/groups', false], ['/groups/abc', false]
    ])('top-bar-title-scroll UI-009 makes the first h1 in the content of %s focusable by script only', async (path, admin) => {
        setViewport(390); // the account page exists below 1024 px only (account-page UI-001)
        renderWithAuth(<AppRoutes />, admin ? memberAuth({ isAdmin: true, profile: makeProfile({ role: 'admin' }) }) : memberAuth(), path);
        await screen.findAllByRole('heading', { level: 1 });
        await waitFor(() => expect(document.querySelector('#main-content h1')?.getAttribute('tabindex')).toBe('-1'));
        expect(document.querySelector('#main-content h1')?.getAttribute('class')?.split(/\s+/)).toContain('outline-none');
    });
    it.each([['/login', 'Вход'], ['/register', 'Создание аккаунта']])('provides the public page %s', (path, title) => {
        renderWithAuth(<AppRoutes />, makeAuth(), path);
        expect(screen.getByRole('heading', { name: title })).toBeTruthy();
        expect(screen.queryByRole('navigation')).toBeNull();
    });
    it('restores the requested nested route after authentication finishes', async () => {
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, makeAuth(), '/recipes/pie/edit?source=saved#ingredients');
        expect(screen.getByTestId('location').textContent).toBe('/login');
        rerenderAuth(memberAuth());
        expect(screen.getByTestId('location').textContent).toBe('/recipes/pie/edit?source=saved#ingredients');
        expect(await screen.findByRole('textbox', { name: 'Название' })).toBeTruthy();
    });
    it('keeps pending users on status until they are approved without a redirect loop', () => {
        const pending = makeAuth({ session: makeSession(), profile: makeProfile({ status: 'pending' }), isAuthenticated: true });
        const { rerenderAuth } = renderWithAuth(<AppRoutes />, pending, '/recipes/pie');
        expect(screen.getByTestId('location').textContent).toBe('/account/status');
        expect(screen.getByRole('heading', { name: 'Заявка на рассмотрении' })).toBeTruthy();
        rerenderAuth(memberAuth());
        expect(screen.getByTestId('location').textContent).toBe('/recipes/pie');
    });
    it('does not follow an external post-login URL', () => {
        renderWithAuth(<AppRoutes />, memberAuth(), { pathname: '/login', state: { from: '//evil.example' } });
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
    });
    it('shows recovery when the authenticated profile cannot be verified', () => {
        renderWithAuth(<AppRoutes />, makeAuth({ session: makeSession(), isAuthenticated: true, error: 'private-details' }), '/admin/users');
        expect(screen.getByRole('heading', { name: 'Не удалось загрузить профиль' })).toBeTruthy();
        expect(screen.queryByRole('navigation')).toBeNull();
        expect(document.body.textContent).not.toContain('private-details');
    });
    it.each([
        [makeAuth(), '/login', 'Перейти ко входу'],
        [memberAuth(), '/', 'На главную'],
        [makeAuth({ session: makeSession(), isAuthenticated: true, profile: makeProfile({ status: 'pending' }) }), '/account/status', 'Проверить статус']
    ])('provides a not-found action appropriate to the current account', (auth, destination, name) => {
        renderWithAuth(<AppRoutes />, auth, '/not-a-real-page');
        expect(screen.getByRole('heading', { name: 'Страница не найдена' })).toBeTruthy();
        expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(destination);
    });
});
