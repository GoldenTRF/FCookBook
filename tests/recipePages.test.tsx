import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { BoundFunctions, queries } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeCard } from '../src/components/recipes/RecipeCard';
import { RecipesPage } from '../src/pages/recipes/RecipesPage';
import { CreateRecipeProvider } from '../src/components/recipes/CreateRecipeProvider';
import { recipeService } from '../src/services/recipes';
import { getThumbUrl } from '../src/services/recipe-images';
import { categories, makeRecipe, recipeId } from './recipeFixtures';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { chooseRecipeAction, recipeActionsLabel, recipeActionsTrigger } from './recipeActions';

vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    createFullRecipe: vi.fn(), updateFullRecipe: vi.fn(), deleteRecipe: vi.fn(), listGroupSummaries: vi.fn()
} }));
const service = vi.mocked(recipeService);
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn() }));
const thumbService = vi.mocked(getThumbUrl);
function NavigationProbe({ onReady }: { onReady: (navigate: ReturnType<typeof useNavigate>) => void }) {
    const navigate = useNavigate();
    useEffect(() => { onReady(navigate); }, [navigate, onReady]);
    return null;
}
// recipe-page-0-5-0 UI-008, UI-009, UI-045: the back link «← Все рецепты» replaces «Назад»; each recipe link is named by its
// title and «, откроется в новой вкладке».
const backLink = (page: HTMLElement) => within(page).getByRole('link', { name: 'Все рецепты' });
const newTab = (title: string) => `${title}, откроется в новой вкладке`;
// The «О рецепте» part holds the description (recipe-page-0-5-0 UI-019, UI-071); it has no «Описание» heading any more.
function aboutPart(page: HTMLElement) {
    const about = page.querySelector<HTMLElement>('#about');
    if (!about) throw new Error('The «О рецепте» part is not rendered');
    return about;
}
function open(path = '/recipes', auth = memberAuth()) {
    let navigate: ReturnType<typeof useNavigate> | undefined;
    // The recipe pages live in the app shell, which provides the shared create dialog.
    const rendered = renderWithAuth(<><CreateRecipeProvider><Routes>
        <Route path="/recipes" element={<RecipesPage />} />
        <Route path="/recipes/:id" element={<RecipesPage />} />
        <Route path="/recipes/:id/edit" element={<RecipesPage editor />} />
    </Routes></CreateRecipeProvider><NavigationProbe onReady={value => { navigate = value; }} /></>, auth, path);
    return { ...rendered, navigate: (destination: string) => {
        if (!navigate) throw new Error('Router navigation is not ready');
        return navigate(destination);
    } };
}
beforeEach(() => {
    vi.resetAllMocks();
    // The recipe page signs its full photo (owner, 2026-12-10); the service never throws and resolves null when unsigned.
    thumbService.mockResolvedValue(null);
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listCategories.mockResolvedValue(categories);
    service.deleteRecipe.mockResolvedValue(undefined);
});

describe('recipe list and detail', () => {
    it('shows the photo placeholder, categories and title and opens detail by keyboard', async () => {
        service.listRecipes.mockResolvedValue([makeRecipe({ categories: [categories[2], categories[5]] })]);
        open(); const user = userEvent.setup();
        expect(await screen.findByRole('heading', { name: 'Все рецепты' })).toBeTruthy();
        const card = await screen.findByRole('link', { name: /Пирог/ });
        const content = within(card);
        // recipe-card-0-5-0 UI-005 replaces the «Placeholder» overlay with a muted area and an icon.
        expect(card.querySelector('[data-slot="recipe-card-placeholder"]')).toBeTruthy();
        expect(content.getByRole('heading', { name: 'Пирог', level: 2 })).toBeTruthy();
        expect(content.getByText('Салат')).toBeTruthy();
        expect(content.getByText('Десерт')).toBeTruthy();
        expect(content.queryByText('Семейный рецепт')).toBeNull();
        expect(content.queryByText('Мука')).toBeNull();
        expect(screen.getByRole('link', { name: 'Пирог' })).toBe(card);
        card.focus(); await user.keyboard('{Enter}');
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`);
    });
    // recipe-page UI-001 supersedes the modal of dish-detail-v2 UI-017: a direct URL opens the recipe page.
    it('loads a direct detail URL as the recipe page and still loads the list for the return', async () => {
        open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(within(dialog).getByText('Семейный рецепт')).toBeTruthy();
        expect(within(dialog).getByText('Десерт')).toBeTruthy();
        expect(within(dialog).getByText('Мука')).toBeTruthy();
        expect(within(dialog).getByRole('link', { name: newTab('Рецепт бабушки') }).getAttribute('href')).toBe('https://example.test/pie');
        expect(service.listRecipes).toHaveBeenCalled();
    });
    it('still renders recipe detail when the last ingredient has been removed', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ ingredients: [] }));
        open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        expect(within(dialog).getByText('Семейный рецепт')).toBeTruthy();
        expect(within(dialog).queryByText('Мука')).toBeNull();
        expect(within(dialog).getByRole('link', { name: newTab('Рецепт бабушки') })).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it('uses a URL fallback and treats hostile labels as plain text with safe opener behavior', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ links: [
            { url: 'https://example.test/1', label: '<img src=x onerror=alert(1)>' },
            { url: 'http://example.test/2', label: '' }
        ] })); open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        expect(within(dialog).getByRole('link', { name: newTab('<img src=x onerror=alert(1)>') })).toBeTruthy();
        expect(within(dialog).getByRole('link', { name: newTab('http://example.test/2') })).toBeTruthy();
        expect(dialog.querySelector('img')).toBeNull();
        for (const link of within(dialog).getAllByRole('link')) {
            if (link.getAttribute('target') === '_blank') expect(link.getAttribute('rel')).toMatch(/noopener|noreferrer/);
        }
    });
    it('never exposes script or data protocol links from stale backend data', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ links: [{ url: 'javascript:alert(1)', label: 'Bad' }, { url: 'data:text/html,hi', label: 'Data' }] }));
        open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        expect(within(dialog).queryByRole('link', { name: newTab('Bad') })).toBeNull();
        expect(within(dialog).queryByRole('link', { name: newTab('Data') })).toBeNull();
    });
    // recipe-page UI-006 and UI-012: Escape no longer closes (no dialog); focus return is covered in recipePage.test.tsx.
    it('returns from the recipe page via the back link to the list', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        await user.click(backLink(dialog));
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/recipes'));
        expect(screen.queryByRole('article')).toBeNull();
        expect(screen.getByRole('heading', { level: 1, name: 'Все рецепты' })).toBeTruthy();
    });
    it.each([
        ['creator', 'member-1', 'member', 'approved', 'member-1', true],
        ['other member', 'other', 'member', 'approved', 'member-1', false],
        ['approved admin', 'other', 'admin', 'approved', 'member-1', true],
        ['orphan member', 'member-1', 'member', 'approved', null, false],
        ['orphan admin', 'other', 'admin', 'approved', null, true],
        ['blocked admin', 'other', 'admin', 'blocked', 'member-1', false]
    ] as const)('shows mutation controls only for an authorized %s', async (_label, id, role, status, creator, allowed) => {
        service.getRecipe.mockResolvedValue(makeRecipe({ created_by: creator }));
        open(`/recipes/${recipeId}`, memberAuth({ profile: makeProfile({ id, role, status }), isAdmin: role === 'admin', isApproved: status === 'approved' }));
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        // recipe-action-menu UI-003, UI-004: everyone gets ⋯ with «Поставить реакцию», «Поделиться», «Группы…»; the edit right
        // adds Изменить, the publication item (published fixture: «Скрыть») and Удалить.
        expect(within(dialog).queryByRole('button', { name: /^(Удалить|Редактировать|Изменить)$/ })).toBeNull();
        await userEvent.setup().click(recipeActionsTrigger(dialog));
        expect((await screen.findAllByRole('menuitem')).map(item => item.textContent))
            .toEqual(allowed ? ['Поставить реакцию', 'Поделиться', 'Изменить', 'Группы…', 'Скрыть', 'Удалить'] : ['Поставить реакцию', 'Поделиться', 'Группы…']);
    });
    it('rechecks visible controls when profile approval is revoked', async () => {
        const user = userEvent.setup();
        const { rerenderAuth } = open(`/recipes/${recipeId}`);
        await user.click(await screen.findByRole('button', { name: recipeActionsLabel }));
        expect((await screen.findAllByRole('menuitem')).map(item => item.textContent)).toContain('Изменить');
        await user.keyboard('{Escape}');
        rerenderAuth(memberAuth({ profile: makeProfile({ status: 'blocked' }), isApproved: false }));
        await user.click(await screen.findByRole('button', { name: recipeActionsLabel }));
        await waitFor(async () => expect((await screen.findAllByRole('menuitem')).map(item => item.textContent)).toEqual(['Поставить реакцию', 'Поделиться', 'Группы…']));
    });
    // Issue #197: the detail action opens the edit wizard prefilled (create-recipe-wizard-edit UI-001, UI-005).
    it('opens the prefilled edit wizard from the detail action', async () => {
        service.listGroupSummaries.mockResolvedValue([]); // The wizard's groups field reads them.
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        await chooseRecipeAction(user, dialog, 'Изменить');
        expect((await screen.findByRole<HTMLInputElement>('textbox', { name: 'Название' })).value).toBe('Пирог');
        expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}/edit`);
    });
    it('names deletion confirmation and cancelling preserves the dish', async () => {
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const detail = await screen.findByRole('article', { name: 'Пирог' });
        await chooseRecipeAction(user, detail, 'Удалить');
        const confirmation = await screen.findByRole('alertdialog');
        expect(confirmation.textContent).toContain('Пирог');
        await user.click(within(confirmation).getByRole('button', { name: 'Отмена' }));
        expect(detail.isConnected).toBe(true);
        expect(service.deleteRecipe).not.toHaveBeenCalled();
    });
    it('waits for confirmed deletion, blocks duplicates and refreshes the list', async () => {
        const pending = deferred<void>(); service.deleteRecipe.mockReturnValue(pending.promise);
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const detail = await screen.findByRole('article', { name: 'Пирог' });
        await chooseRecipeAction(user, detail, 'Удалить');
        const confirmation = await screen.findByRole('alertdialog');
        await user.dblClick(within(confirmation).getByRole('button', { name: /Удалить/ }));
        expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, expect.objectContaining({ id: recipeId }));
        expect(detail.isConnected).toBe(true);
        service.listRecipes.mockResolvedValue([]);
        await act(async () => pending.resolve());
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/recipes'));
        expect(screen.queryByRole('link', { name: /Пирог/ })).toBeNull();
    });
    it('keeps the dish and allows retry after backend deletion denial', async () => {
        service.deleteRecipe.mockRejectedValueOnce(new Error('private database denial'));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        const detail = await screen.findByRole('article', { name: 'Пирог' });
        await chooseRecipeAction(user, detail, 'Удалить');
        const confirmation = await screen.findByRole('alertdialog');
        await user.click(within(confirmation).getByRole('button', { name: /Удалить/ }));
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(detail.isConnected).toBe(true);
        expect(document.body.textContent).not.toContain('private database denial');
        expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`);
    });
    it('shows loading while list data is pending and a real empty state afterwards', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>[]>(); service.listRecipes.mockReturnValue(pending.promise);
        // The page also keeps an empty success-toast status region (issue #53), so select the loading status by its text.
        open(); expect(await screen.findByText('Загрузка рецептов…', { selector: '[role="status"]' })).toBeTruthy();
        await act(async () => pending.resolve([]));
        expect(await screen.findByText(/Пока нет рецептов|Рецептов пока нет/)).toBeTruthy();
    });
    it('shows safe list error and retries the failed request', async () => {
        service.listRecipes.mockRejectedValueOnce(new Error('private backend'));
        open(); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(document.body.textContent).not.toContain('private backend');
        await user.click(screen.getByRole('button', { name: /Повторить/ }));
        expect(await screen.findByRole('link', { name: /Пирог/ })).toBeTruthy();
    });
    it('shows missing detail and allows returning to the list', async () => {
        service.getRecipe.mockResolvedValue(null); open(`/recipes/${recipeId}`);
        expect(await screen.findByText(/Рецепт не найден/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: recipeActionsLabel })).toBeNull();
    });
    it('shows safe detail failure and retries without claiming the dish is missing', async () => {
        service.getRecipe.mockRejectedValueOnce(new Error('private SQL'));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(document.body.textContent).not.toContain('private SQL');
        await user.click(screen.getByRole('button', { name: /Повторить/ }));
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
    });
    it('ignores an obsolete detail response after navigation to another recipe', async () => {
        const old = deferred<ReturnType<typeof makeRecipe> | null>();
        service.getRecipe.mockImplementation(id => id === recipeId ? old.promise : Promise.resolve(makeRecipe({ id: 'other', title: 'Суп' })));
        const { navigate } = open(`/recipes/${recipeId}`);
        await waitFor(() => expect(service.getRecipe).toHaveBeenCalledWith(recipeId));
        await act(async () => { await navigate('/recipes/other'); });
        expect(await screen.findByRole('article', { name: 'Суп' })).toBeTruthy();
        await act(async () => old.resolve(makeRecipe()));
        expect(screen.queryByRole('article', { name: 'Пирог' })).toBeNull();
    });
    it('ignores an obsolete list response after account changes', async () => {
        const old = deferred<ReturnType<typeof makeRecipe>[]>();
        service.listRecipes.mockReturnValueOnce(old.promise).mockResolvedValue([]);
        const { rerenderAuth } = open();
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(1));
        rerenderAuth(memberAuth({ profile: makeProfile({ id: 'other' }) }));
        expect(await screen.findByText(/Пока нет рецептов|Рецептов пока нет/)).toBeTruthy();
        await act(async () => old.resolve([makeRecipe()]));
        expect(screen.queryByRole('link', { name: /Пирог/ })).toBeNull();
    });
});

// docs/ui-specs/dish-detail-v2.md and dish-detail-v3-ingredient-columns.md no longer apply to the recipe page:
// recipe-page-0-5-0 supersedes them (its "Supersedes" section). Their content now lives in tests/recipePageRedesign.test.tsx
// (description UI-019, heading levels UI-071, dish types UI-043, links UI-045/UI-046, back link UI-008, states UI-068..UI-070,
// confirmation UI-056), tests/recipeIngredients.test.tsx (rows UI-028..UI-032) and tests/recipePage.test.tsx (states).

// Spec: docs/ui-specs/create-dish-v2-v3.md (frozen), UI-037 and UI-047..UI-049. jsdom has no layout, so spacing,
// line wrapping and horizontal overflow are asserted as class contracts and need a browser check.
describe('recipe detail Markdown description', () => {
    async function openDescription(description: string) {
        service.getRecipe.mockResolvedValue(makeRecipe({ description }));
        open(`/recipes/${recipeId}`);
        return aboutPart(await screen.findByRole('article', { name: 'Пирог' }));
    }
    const body = (section: HTMLElement) => section.querySelector<HTMLElement>('[data-slot="recipe-markdown"]');
    const requiredBody = (section: HTMLElement) => {
        const element = body(section);
        if (!element) throw new Error('Markdown description body is not rendered');
        return element;
    };
    const classList = (element: Element | null) => element?.className.split(/\s+/) ?? [];

    it('UI-037 shows a Markdown and HTML-looking title literally in the detail and the list card', async () => {
        const title = '**Паста** <b>x</b>';
        service.listRecipes.mockResolvedValue([makeRecipe({ title })]);
        service.getRecipe.mockResolvedValue(makeRecipe({ title }));
        open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('article', { name: title });
        expect(within(dialog).getByRole('heading', { name: title, level: 1 }).textContent).toBe(title);
        expect(dialog.querySelector('h1 strong, h1 b')).toBeNull();
        // recipe-page UI-004: the list is not rendered on the recipe page, so check the card after returning.
        await userEvent.setup().click(backLink(dialog));
        const card = await screen.findByText(title, { selector: 'a h2' });
        expect(card.querySelector('strong, b')).toBeNull();
    });
    it('UI-047 renders bold, italic and a bullet list from the description', async () => {
        const section = await openDescription('**Жирный** и *курсив*\n\n- один\n- два');
        expect(within(section).getByText('Жирный').tagName).toBe('STRONG');
        expect(within(section).getByText('курсив').tagName).toBe('EM');
        const list = within(section).getByRole('list');
        expect(list.tagName).toBe('UL');
        expect(within(list).getAllByRole('listitem').map(item => item.textContent)).toEqual(['один', 'два']);
        expect(within(section).queryByText(/\*\*/)).toBeNull();
    });
    it('UI-047 renders the remaining GFM elements of the approved set', async () => {
        const section = await openDescription([
            '~~старое~~ и `код`', '', '1. первый', '2. второй', '', '> цитата', '', '```', 'блок кода', '```', '', '---', '',
            '| A | B |', '| --- | --- |', '| 1 | 2 |', '', '- [x] готово', '- [ ] не готово'
        ].join('\n'));
        expect(within(section).getByText('старое').tagName).toBe('DEL');
        expect(within(section).getByText('код').tagName).toBe('CODE');
        expect(section.querySelector('ol')?.textContent).toContain('первый');
        expect(within(section).getByText('цитата').closest('blockquote')).not.toBeNull();
        expect(within(section).getByText('блок кода').closest('pre')).not.toBeNull();
        expect(section.querySelector('hr')).not.toBeNull();
        expect(within(section).getByRole('table')).toBeTruthy();
        expect(within(section).getByRole('columnheader', { name: 'A' })).toBeTruthy();
        expect(within(section).getByRole('cell', { name: '2' })).toBeTruthy();
        expect(within(section).getByText('готово').closest('li')).not.toBeNull();
        // M-15 supersedes UI-047's disabled checkboxes in the recipe card: they can be ticked, starting from the text.
        expect(within(section).getByRole<HTMLInputElement>('checkbox', { name: 'готово' }).checked).toBe(true);
        expect(within(section).getByRole<HTMLInputElement>('checkbox', { name: 'не готово' }).checked).toBe(false);
        for (const checkbox of section.querySelectorAll('input')) expect(checkbox.disabled).toBe(false);
    });
    it('UI-047 renders headings as bold paragraphs without heading elements in the section', async () => {
        const section = await openDescription('# Шаг\n\n###### Мелкий');
        for (const text of ['Шаг', 'Мелкий']) {
            const element = within(section).getByText(text);
            expect(element.tagName).toBe('P');
            expect(element.className).toContain('font-bold');
        }
        expect(within(requiredBody(section)).queryAllByRole('heading')).toHaveLength(0);
    });
    it('UI-047 labels footnotes in Russian for screen readers only, without a heading element', async () => {
        const section = await openDescription('Текст[^1]\n\n[^1]: Примечание');
        expect(within(section).queryByText('Footnotes')).toBeNull();
        const label = within(section).getByText('Сноски');
        expect(classList(label)).toContain('sr-only');
        expect(label.tagName).toBe('P');
        expect(within(requiredBody(section)).queryAllByRole('heading')).toHaveLength(0);
    });
    it('UI-047 keeps a single newline as a visible line break', async () => {
        const section = await openDescription('строка 1\nстрока 2');
        const paragraph = within(section).getByText(/строка 1/);
        expect(paragraph.tagName).toBe('P');
        expect(paragraph.textContent).toBe('строка 1\nстрока 2');
        expect(requiredBody(section).className).toContain('[&_p]:whitespace-pre-line');
    });
    // recipe-page-0-5-0 UI-019 supersedes the «Описание не добавлено» placeholder: an empty description shows nothing.
    it.each(['', '   \n  '])('UI-047 recipe-page-0-5-0 UI-019 shows no description for %j', async description => {
        const section = await openDescription(description);
        expect(within(section).queryByText('Описание не добавлено')).toBeNull();
        expect(body(section)).toBeNull();
    });
    it('UI-048 creates no raw HTML elements and no images', async () => {
        const section = await openDescription('<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n<iframe src="https://x"></iframe> <b>жир</b>\n\n![фото](https://x/y.png)');
        for (const tag of ['img', 'script', 'iframe', 'b']) expect(section.querySelector(tag)).toBeNull();
        expect(section.textContent).not.toContain('фото');
    });
    it('UI-048 opens http links in a new tab and gives unsafe schemes no navigable href', async () => {
        const section = await openDescription('[сайт](https://example.com) [почта](mailto:a@example.com) [x](javascript:alert(1)) [y](/admin) [z](data:text/html,hi)');
        const site = within(section).getByRole('link', { name: 'сайт' });
        expect(site.getAttribute('href')).toBe('https://example.com');
        expect(site.getAttribute('target')).toBe('_blank');
        expect(site.getAttribute('rel')).toBe('noopener noreferrer');
        expect(classList(site)).toEqual(expect.arrayContaining(['text-primary', 'underline', 'underline-offset-2']));
        expect(within(section).getByRole('link', { name: 'почта' }).getAttribute('href')).toBe('mailto:a@example.com');
        for (const name of ['x', 'y', 'z']) {
            expect(within(section).queryByRole('link', { name })).toBeNull();
            expect(within(section).getByText(name)).toBeTruthy();
        }
        for (const link of requiredBody(section).querySelectorAll('a')) expect(link.getAttribute('href')).toMatch(/^(https?:|mailto:)/);
    });
    it('UI-049 styles Markdown blocks with tokens, 8px gaps and inner horizontal scrolling (class contract)', async () => {
        const section = await openDescription('абзац\n\n`код`\n\n```\nблок\n```\n\n| A | B |\n| --- | --- |\n| 1 | 2 |');
        const markdown = requiredBody(section);
        // recipe-page-0-5-0 UI-019: 16/26 on mobile, 14/22.75 from 1024px on the recipe page.
        expect(classList(markdown)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-2', 'text-base/[26px]', 'lg:text-sm/[22.75px]', 'text-foreground',
            'break-words', 'min-w-0', '[&_ul]:list-disc', '[&_ol]:list-decimal', '[&_ul]:pl-5', '[&_ol]:pl-5',
            '[&_blockquote]:border-l-2', '[&_blockquote]:border-border', '[&_blockquote]:pl-3', '[&_blockquote]:text-muted-foreground',
            '[&_code]:bg-muted', '[&_code]:rounded-[5px]', '[&_code]:px-1', '[&_pre]:overflow-x-auto', '[&_pre]:px-3', '[&_pre]:py-2',
            '[&_hr]:border-border', '[&_th]:border-border', '[&_td]:border-border', '[&_th]:px-2', '[&_td]:py-1', '[&_th]:font-medium']));
        expect(within(section).getByRole('table').parentElement?.className).toContain('overflow-x-auto');
        expect(markdown.outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:bg|text|border)-(?:red|blue|green|gray|slate|zinc|neutral|stone|amber|orange|yellow)-\d/i);
    });
});

// M-15: task-list checkboxes in the recipe card can be ticked by anyone who opens it. Ticks stay on this device in
// localStorage per recipe, never reach the recipe service and reset when the description text changes.
describe('recipe detail M-15 checkable task list', () => {
    const storageKey = `fcookbook:recipe-tasks:${recipeId}`;
    const tasks = '- [ ] мука\n- [x] соль';
    beforeEach(() => localStorage.clear());
    afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });
    async function openTasks(description: string) {
        service.getRecipe.mockResolvedValue(makeRecipe({ description }));
        const rendered = open(`/recipes/${recipeId}`);
        const dialog = await screen.findByRole('article', { name: 'Пирог' });
        return { ...rendered, section: within(aboutPart(dialog)) };
    }
    const box = (section: BoundFunctions<typeof queries>, name: string) => section.getByRole<HTMLInputElement>('checkbox', { name });
    const states = (section: BoundFunctions<typeof queries>, names: string[]) => names.map(name => box(section, name).checked);
    function expectNoRecipeWrites() {
        expect(service.updateFullRecipe).not.toHaveBeenCalled();
        expect(service.createFullRecipe).not.toHaveBeenCalled();
        expect(service.deleteRecipe).not.toHaveBeenCalled();
    }

    it('M-15 ticks items by pointer and keyboard and keeps the ticks after reopening the recipe', async () => {
        const user = userEvent.setup();
        const first = await openTasks(tasks);
        expect(states(first.section, ['мука', 'соль'])).toEqual([false, true]);
        await user.click(box(first.section, 'мука'));
        expect(box(first.section, 'мука').checked).toBe(true);
        box(first.section, 'соль').focus();
        await user.keyboard(' ');
        expect(box(first.section, 'соль').checked).toBe(false);
        expect(document.activeElement).toBe(box(first.section, 'соль'));
        expect(localStorage.getItem(storageKey)).not.toBeNull();
        expectNoRecipeWrites();
        first.unmount();
        const second = await openTasks(tasks);
        expect(states(second.section, ['мука', 'соль'])).toEqual([true, false]);
    });
    it('M-15 resets the saved ticks when the description text has changed', async () => {
        const user = userEvent.setup();
        const first = await openTasks(tasks);
        await user.click(box(first.section, 'мука'));
        await user.click(box(first.section, 'соль'));
        first.unmount();
        const second = await openTasks(`${tasks}\n- [ ] яйца`);
        expect(states(second.section, ['мука', 'соль', 'яйца'])).toEqual([false, true, false]);
    });
    it('M-15 names nested items by their own text and keeps their ticks in document order', async () => {
        const user = userEvent.setup();
        const nested = '- [ ] тесто\n  - [ ] мука\n  - [x] соль\n- [ ] крем';
        const first = await openTasks(nested);
        expect(first.section.getAllByRole('checkbox').map(checkbox => checkbox.getAttribute('aria-label'))).toEqual(['тесто', 'мука', 'соль', 'крем']);
        await user.click(box(first.section, 'мука'));
        first.unmount();
        const second = await openTasks(nested);
        expect(states(second.section, ['тесто', 'мука', 'соль', 'крем'])).toEqual([false, true, true, false]);
    });
    it('M-15 stores no description text on the device', async () => {
        const user = userEvent.setup();
        const { section } = await openTasks('- [ ] секретная мука\n- [x] соль');
        await user.click(box(section, 'секретная мука'));
        const stored = localStorage.getItem(storageKey) ?? '';
        expect(stored).not.toBe('');
        for (const text of ['секретная', 'мука', 'соль', '- [']) expect(stored).not.toContain(text);
    });
    it('M-15 ignores a legacy entry that stored the description itself', async () => {
        localStorage.setItem(storageKey, JSON.stringify({ description: tasks, ticks: { 0: true, 1: false } }));
        const { section } = await openTasks(tasks);
        expect(states(section, ['мука', 'соль'])).toEqual([false, true]);
    });
    it.each([
        ['a loose task list', '- [ ] мука\n\n- [x] соль'],
        ['asterisk task markers', '* [ ] мука\n* [x] соль']
    ])('M-15 names and restores the ticks of %s', async (_name, description) => {
        const user = userEvent.setup();
        const first = await openTasks(description);
        expect(first.section.getAllByRole('checkbox').map(checkbox => checkbox.getAttribute('aria-label'))).toEqual(['мука', 'соль']);
        expect(states(first.section, ['мука', 'соль'])).toEqual([false, true]);
        await user.click(box(first.section, 'мука'));
        await user.click(box(first.section, 'соль'));
        first.unmount();
        const second = await openTasks(description);
        expect(states(second.section, ['мука', 'соль'])).toEqual([true, false]);
    });
    it('M-15 ticks in memory when the storage throws', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
        const user = userEvent.setup();
        const { section } = await openTasks(tasks);
        await user.click(box(section, 'мука'));
        expect(states(section, ['мука', 'соль'])).toEqual([true, true]);
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it.each([['invalid JSON', '{'], ['an unexpected shape', '{"description":"- [ ] мука\\n- [x] соль","ticks":"x"}'], ['null', 'null']])(
        'M-15 ignores saved ticks with %s and still ticks', async (_name, stored) => {
            localStorage.setItem(storageKey, stored);
            const user = userEvent.setup();
            const { section } = await openTasks(tasks);
            expect(states(section, ['мука', 'соль'])).toEqual([false, true]);
            await user.click(box(section, 'мука'));
            expect(box(section, 'мука').checked).toBe(true);
        });
});

// ADR 0015 owner decisions 3 and 6: a card shows the signed thumbnail, or the placeholder when there is no photo or the
// image fails to load (its look per recipe-card-0-5-0 UI-005: a muted area with an icon, no image).
describe('recipe photos on cards', () => {
    const thumbUrl = 'https://storage.test/signed/thumb.webp?token=1';
    const cardImage = (card: HTMLElement) => within(card).getByAltText('');
    const placeholder = (card: HTMLElement) => card.querySelector('[data-slot="recipe-card-placeholder"]');
    const findPlaceholder = (card: () => HTMLElement) => waitFor(() => expect(placeholder(card())).toBeTruthy());
    const expectPlaceholder = (card: HTMLElement) => {
        expect(placeholder(card)).toBeTruthy();
        expect(within(card).queryByAltText('')).toBeNull();
    };
    it('shows the thumbnail without the placeholder overlay when the recipe has a photo', async () => {
        service.listRecipes.mockResolvedValue([makeRecipe({ thumb_url: thumbUrl, image_thumb_path: 'a/b/thumb.webp', image_full_path: 'a/b/full.webp' })]);
        open();
        const card = await screen.findByRole('link', { name: 'Пирог' });
        expect(cardImage(card).getAttribute('src')).toBe(thumbUrl);
        expect(cardImage(card).className).toContain('object-cover');
        expect(placeholder(card)).toBeNull();
    });
    it('shows the placeholder when the recipe has no photo', async () => {
        open();
        expectPlaceholder(await screen.findByRole('link', { name: 'Пирог' }));
    });
    const thumbPath = 'a/b/thumb.webp';
    const photoRecipe = makeRecipe({ thumb_url: thumbUrl, image_thumb_path: thumbPath, image_full_path: 'a/b/full.webp' });
    const freshUrl = 'https://storage.test/signed/thumb.webp?token=fresh';
    const card = (recipe: typeof photoRecipe) => <MemoryRouter><RecipeCard recipe={recipe} onClick={() => undefined} favourite={{ on: false, toggle: vi.fn() }} /></MemoryRouter>;
    const shownCard = () => screen.getByRole('link', { name: 'Пирог' });
    it('falls back to the placeholder when the thumbnail fails to load and retries a new URL', async () => {
        thumbService.mockResolvedValue(null);
        const view = render(card(photoRecipe));
        fireEvent.error(cardImage(shownCard()));
        await findPlaceholder(shownCard);
        expectPlaceholder(shownCard());
        const next = 'https://storage.test/signed/thumb.webp?token=2';
        view.rerender(card({ ...photoRecipe, thumb_url: next }));
        expect(cardImage(shownCard()).getAttribute('src')).toBe(next);
        expect(placeholder(shownCard())).toBeNull();
    });
    it('signs the thumbnail again after a load error and shows the fresh URL', async () => {
        thumbService.mockResolvedValue(freshUrl);
        render(card(photoRecipe));
        fireEvent.error(cardImage(shownCard()));
        await waitFor(() => expect(cardImage(shownCard()).getAttribute('src')).toBe(freshUrl));
        expect(thumbService).toHaveBeenCalledExactlyOnceWith(thumbPath, { refresh: true });
        expect(placeholder(shownCard())).toBeNull();
    });
    it('falls back to the placeholder without another signing when the fresh URL fails too', async () => {
        thumbService.mockResolvedValue(freshUrl);
        render(card(photoRecipe));
        fireEvent.error(cardImage(shownCard()));
        await waitFor(() => expect(cardImage(shownCard()).getAttribute('src')).toBe(freshUrl));
        fireEvent.error(cardImage(shownCard()));
        expectPlaceholder(shownCard());
        await act(async () => { await Promise.resolve(); });
        expect(thumbService).toHaveBeenCalledTimes(1);
        expectPlaceholder(shownCard());
    });
    it('falls back to the placeholder when signing again returns no URL or the same URL', async () => {
        thumbService.mockResolvedValueOnce(null).mockResolvedValueOnce(thumbUrl);
        render(card(photoRecipe));
        fireEvent.error(cardImage(shownCard()));
        await findPlaceholder(shownCard);
        expect(thumbService).toHaveBeenCalledExactlyOnceWith(thumbPath, { refresh: true });
        cleanup();
        render(card(photoRecipe));
        fireEvent.error(cardImage(shownCard()));
        await findPlaceholder(shownCard);
        expect(thumbService).toHaveBeenCalledTimes(2);
    });
    it('ignores a fresh URL that arrives after the thumbnail URL changed or the card unmounted', async () => {
        const late = deferred<string | null>();
        thumbService.mockReturnValue(late.promise);
        const view = render(card(photoRecipe));
        fireEvent.error(cardImage(shownCard()));
        expect(thumbService).toHaveBeenCalledTimes(1);
        const next = 'https://storage.test/signed/thumb.webp?token=2';
        view.rerender(card({ ...photoRecipe, thumb_url: next }));
        await act(async () => { late.resolve(freshUrl); await late.promise; });
        expect(cardImage(shownCard()).getAttribute('src')).toBe(next);
        const unmounted = deferred<string | null>();
        thumbService.mockReturnValue(unmounted.promise);
        fireEvent.error(cardImage(shownCard()));
        view.unmount();
        await act(async () => { unmounted.resolve(freshUrl); await unmounted.promise; });
        expect(thumbService).toHaveBeenCalledTimes(2);
    });
});

// ADR 0015 "Delete a recipe": the page passes the photo paths of the recipe it holds; no extra read.
describe('recipe photo deletion', () => {
    it('passes the photo paths of the shown recipe to the delete', async () => {
        const paths = { image_thumb_path: `${recipeId}/u/thumb.webp`, image_full_path: `${recipeId}/u/full.webp` };
        service.getRecipe.mockResolvedValue(makeRecipe(paths));
        open(`/recipes/${recipeId}`); const user = userEvent.setup();
        await chooseRecipeAction(user, await screen.findByRole('article', { name: 'Пирог' }), 'Удалить');
        await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
        await waitFor(() => expect(service.deleteRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, expect.objectContaining(paths)));
        expect(service.getRecipe).toHaveBeenCalledTimes(1);
    });
});
