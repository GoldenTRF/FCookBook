import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router';
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { CreateRecipeProvider } from '../src/components/recipes/CreateRecipeProvider';
import { createRecipeRequest } from '../src/components/recipes/create-recipe-navigation';
import { useCreateRecipe } from '../src/hooks/useCreateRecipe';
import { RecipeEditor } from '../src/components/recipes/RecipeEditor';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipesPage } from '../src/pages/recipes/RecipesPage';
import { recipeService, RecipeSavedReadError } from '../src/services/recipes';
import { RecipeImageValidationError } from '../src/lib/recipe-image-processing';
import { categories, ingredientId, makeIngredient, makeMyRecipe, makeRecipe, MockRecipePhotoSaveError, recipeId } from './recipeFixtures';
import { deferred, makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setRootFontSize, setViewport } from './viewport';

// Spec: docs/ui-specs/create-dish-v2.md (frozen). jsdom has no layout engine, so layout
// requirements are asserted through structure (what scrolls, DOM order) and the documented
// breakpoint classes, not pixels.
// The pages render RecipeCard, whose image service would create the real Supabase client (absent in CI).
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn(async () => null) }));
vi.mock('../src/services/recipes', async () => ({ RecipeSavedReadError: (await import('./recipeFixtures')).MockRecipeSavedReadError,
    RecipePhotoSaveError: (await import('./recipeFixtures')).MockRecipePhotoSaveError,
    RecipeGroupUnavailableError: (await import('./recipeFixtures')).MockRecipeGroupUnavailableError,
    RecipeGroupFullError: (await import('./recipeFixtures')).MockRecipeGroupFullError, recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), listGroupSummaries: vi.fn()
} }));
const service = vi.mocked(recipeService);
type User = ReturnType<typeof userEvent.setup>;

// The create dialog belongs to the app shell (CreateRecipeProvider); `opener` renders inside it.
function routes(opener?: ReactNode) {
    return <CreateRecipeProvider>{opener}<Routes>
        <Route path="/recipes" element={<RecipesPage />} />
        <Route path="/recipes/:id" element={<RecipesPage />} />
        <Route path="/recipes/:id/edit" element={<RecipesPage editor />} />
        <Route path="/my-recipes" element={<RecipesPage scope="mine" />} />
    </Routes></CreateRecipeProvider>;
}
// The create dialog over All Recipes, requested with the state the old create URLs redirect with (owner, 2026-12-10).
const createEntry = { pathname: '/recipes', state: createRecipeRequest };
function open(path: string | typeof createEntry = createEntry, auth = memberAuth()) {
    return renderWithAuth(routes(), auth, path);
}
// A control that opens the shared create dialog without naming a focus target, like any opener focused on open.
function CreateOpener() {
    const { openCreateRecipe } = useCreateRecipe();
    return <button type="button" onClick={() => openCreateRecipe()}>Добавить рецепт</button>;
}
const editPath = `/recipes/${recipeId}/edit`;
const createDialog = () => screen.findByRole('dialog', { name: 'Создать блюдо' });
const editDialog = () => screen.findByRole('dialog', { name: 'Редактировать блюдо' });
const titleInput = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Название блюда' });
const descriptionInput = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Описание' });
// Issue #55: one bordered frame around the description tabs, toolbar and textarea (or preview).
const descriptionFrame = () => screen.getByRole('tablist').closest<HTMLElement>('[data-slot="markdown-field"]');
const categoryTrigger = () => screen.getByRole('button', { name: /^Тип блюда, выбрано: \d+$/ });
const groupsTrigger = () => screen.getByRole('button', { name: /^Группы, выбрано: \d+$/ });
const nameInput = (row: number) => screen.getByRole<HTMLInputElement>('textbox', { name: `Название ингредиента ${row}` });
const quantityInput = (row: number) => screen.getByRole<HTMLInputElement>('textbox', { name: `Количество ${row}` });
const unitTrigger = (row: number) => screen.getByRole('button', { name: `Единица измерения ${row}` });
const nameInputs = () => screen.queryAllByRole('textbox', { name: /^Название ингредиента \d+$/ });
// The list behind the modal is aria-hidden, so it has no accessible name; query it by text.
const listHeading = () => screen.getByText('Все рецепты', { selector: 'h1' });
const formBody = (dialog: HTMLElement) => dialog.querySelector('[data-slot="recipe-form-body"]');
const urlInput = (position = '') => screen.getByRole<HTMLInputElement>('textbox', { name: `Ссылка на рецепт${position}` });
const labelInput = (position = '') => screen.getByRole<HTMLInputElement>('textbox', { name: `Название ссылки${position}` });
const describedIds = (element: Element) => (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
const urlMessage = 'Введите ссылку, начинающуюся с http:// или https://';
const describedText = (element: Element) => (element.getAttribute('aria-describedby') ?? '').split(' ').map(id => document.getElementById(id)?.textContent);
// Focus must stay visible through the global :focus-visible outline (index.css); `outline-none` would remove it.
// `outline-hidden` keeps a transparent outline that forced-colors mode still shows; both hide the global ring.
const removesFocusOutline = (element: Element) => /(^|\s)outline-(none|hidden)(\s|$)/.test(element.className);
// Issue #53: a successful create continues on My Recipes (owner, 2026-12-10), an edit on the recipe page (recipe-page
// UI-009, UI-010); no dialog stays open and the success toast is shown.
async function expectListWithToast(message: string, path = '/my-recipes') {
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(path));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByRole('status').some(element => element.textContent === message)).toBe(true);
}
// toasts.md UI-026: an Info toast in the polite status region with the `info` icon in `--icon`.
function expectInfoToast(message: string) {
    const toast = document.querySelector('[data-slot="info-toast"]');
    expect(toast?.textContent).toBe(message);
    expect(toast?.closest('[role="status"][aria-live="polite"]')).not.toBeNull();
    expect(toast?.querySelector('svg.lucide-info')?.getAttribute('class')).toContain('text-icon');
}
const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

async function chooseCategories(user: User, ...names: string[]) {
    await user.click(categoryTrigger());
    for (const name of names) await user.click(await screen.findByRole('option', { name }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox', { name: 'Типы блюд' })).toBeNull());
}
async function fillRow(user: User, row: number, name: string, quantity: string) {
    if (name) await user.type(nameInput(row), name);
    if (quantity) await user.type(quantityInput(row), quantity);
}
async function chooseUnit(user: User, row: number, unit: string) {
    unitTrigger(row).focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('menuitemradio', { name: unit }));
}
// Issue #55 (corrected UI-029, UI-040 tab order): the "Текст" tab and the formatting toolbar precede the textarea.
// Issue #112: the helper text is a link inside the helper paragraph, which carries the id.
const markdownHelper = () => screen.getByText('Поддерживается Markdown').closest('p')!;
const markdownGuideLink = () => screen.getByRole('link', { name: 'Поддерживается Markdown' });
async function tabToDescription(user: User) {
    await user.tab(); await user.tab(); await user.tab();
}
async function fillRequired(user: User) {
    await createDialog();
    await user.type(titleInput(), 'Паста с томатами');
    await chooseCategories(user, 'Суп');
    await fillRow(user, 1, 'Томаты', '2');
}
function stubViewport(wide: boolean) {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
        matches: query === '(min-width: 40rem)' ? wide : false, media: query, onchange: null,
        addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn()
    })));
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listCategories.mockResolvedValue(categories);
    service.getRecipe.mockResolvedValue(makeRecipe());
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([makeMyRecipe()]);
    service.createRecipe.mockResolvedValue(makeRecipe());
    service.updateRecipe.mockResolvedValue(makeRecipe());
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('create dish V2 container', () => {
    it('UI-001 UI-003 renders the create form as a modal dialog over the recipe list', async () => {
        open();
        const dialog = await createDialog();
        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(listHeading()).toBeTruthy();
        expect(service.listRecipes).toHaveBeenCalled();
        const classes = dialog.className.split(/\s+/);
        for (const name of ['inset-0', 'sm:max-w-[720px]', 'sm:w-[min(720px,calc(var(--recipe-content-width,100vw)-2rem))]',
            'sm:max-h-[calc(100svh-2rem)]', 'sm:rounded-3xl', 'sm:border', 'lg:left-[calc(50%+8.5rem)]', 'bg-card']) expect(classes).toContain(name);
    });
    // recipe-page UI-009 supersedes the list behind the edit dialog: the recipe page is rendered behind it.
    it('UI-003 recipe-page UI-009 renders /recipes/:id/edit as the edit dialog over the recipe page', async () => {
        open(editPath);
        const dialog = await editDialog();
        expect(await screen.findByText('Пирог', { selector: 'article h1' })).toBeTruthy();
        expect(screen.queryByText('Все рецепты', { selector: 'h1' })).toBeNull();
        expect(await within(dialog).findByRole('button', { name: 'Сохранить' })).toBeTruthy();
    });
    it('UI-004 describes the create dialog with the wide and compact subtitles and has no close button', async () => {
        open();
        const dialog = await createDialog();
        const description = document.getElementById(dialog.getAttribute('aria-describedby') ?? '');
        const wide = within(dialog).getByText('Сохраните любимый рецепт в семейной книге.');
        const compact = within(dialog).getByText('Добавьте рецепт в вашу книгу.');
        expect(description?.contains(wide)).toBe(true);
        expect(description?.contains(compact)).toBe(true);
        expect(wide.className.split(/\s+/)).toEqual(expect.arrayContaining(['hidden', 'sm:inline']));
        expect(compact.className.split(/\s+/)).toContain('sm:hidden');
        expect(within(dialog).getByRole('heading', { name: 'Создать блюдо' }).className).toContain('font-serif');
        expect(within(dialog).queryByRole('button', { name: /закрыть|close/i })).toBeNull();
    });
    it('UI-004 shows the edit title with only a screen-reader description', async () => {
        open(editPath);
        const dialog = await editDialog();
        const description = document.getElementById(dialog.getAttribute('aria-describedby') ?? '');
        expect(description?.textContent).toBe('Редактирование рецепта');
        expect(description?.className).toContain('sr-only');
        expect(within(dialog).queryByText('Сохраните любимый рецепт в семейной книге.')).toBeNull();
    });
    it('UI-005 keeps the header and action bar outside the scrolling form', async () => {
        open();
        const dialog = await createDialog();
        const body = formBody(dialog);
        expect(body).not.toBeNull();
        expect(body?.contains(titleInput())).toBe(true);
        expect(body?.contains(within(dialog).getByRole('button', { name: 'Добавить ссылку' }))).toBe(true);
        for (const outside of [within(dialog).getByRole('heading', { name: 'Создать блюдо' }),
            within(dialog).getByRole('button', { name: 'Отмена' }), within(dialog).getByRole('button', { name: 'Создать' })]) {
            expect(body?.contains(outside)).toBe(false);
        }
    });
    // ADR 0017 supersedes the UI-029 initial focus: the dialog container takes focus without a ring.
    it('ADR 0017 UI-029 focuses the dialog container without a ring when the create form opens', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await waitFor(() => expect(document.activeElement).toBe(dialog));
        expect(classList(dialog)).toContain('outline-none');
        await user.tab();
        expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Выбрать фото' }));
        await user.tab();
        expect(document.activeElement).toBe(titleInput());
    });
    it('ADR 0017 UI-029 focuses the dialog container, not the title, once the edit form has loaded', async () => {
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(titleInput().value).toBe('Пирог'));
        await waitFor(() => expect(document.activeElement).toBe(dialog));
        await user.tab();
        expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Выбрать фото' }));
    });
    it('UI-029 traps focus inside the dialog when the title is disabled for a non-approved profile', async () => {
        const user = userEvent.setup();
        const auth = memberAuth({ profile: makeProfile({ status: 'pending' }) });
        renderWithAuth(routes(<CreateOpener />), auth, '/recipes');
        await user.click(screen.getByRole('button', { name: 'Добавить рецепт' }));
        const dialog = await createDialog();
        expect(titleInput().matches(':disabled')).toBe(true);
        await waitFor(() => expect(document.activeElement).toBe(dialog));
        for (const step of [() => user.tab(), () => user.tab({ shift: true }), () => user.tab({ shift: true })]) {
            await step();
            expect(document.activeElement).not.toBe(dialog);
            expect(document.activeElement).not.toBe(titleInput());
            expect(dialog.contains(document.activeElement)).toBe(true);
        }
    });
    it('ADR 0017 UI-026 closes the create form with Escape while focus is on the dialog container, without saving', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await waitFor(() => expect(document.activeElement).toBe(dialog));
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    // Radix FocusScope loops only from the first or last tabbable; from the container focus stays on it.
    it('ADR 0017 UI-029 keeps focus on the dialog container on Shift+Tab from it', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await waitFor(() => expect(document.activeElement).toBe(dialog));
        await user.tab({ shift: true });
        expect(document.activeElement).toBe(dialog);
        await user.tab();
        expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Выбрать фото' }));
    });
    it('UI-026 closes the create form with Escape back to the list without saving', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await user.type(titleInput(), 'Черновик');
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/recipes'));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it('UI-026 cancels editing back to the original detail without saving', async () => {
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await user.clear(await screen.findByRole('textbox', { name: 'Название блюда' }));
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
        expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`);
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
    it('UI-026 keeps the form open with its data when the scrim is pressed', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await user.type(titleInput(), 'Черновик');
        fireEvent.pointerDown(listHeading());
        fireEvent.click(listHeading());
        expect(dialog.isConnected).toBe(true);
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(titleInput().value).toBe('Черновик');
    });
    it('UI-026 returns focus to the control that opened the form', async () => {
        const user = userEvent.setup();
        renderWithAuth(routes(<CreateOpener />), memberAuth(), '/recipes');
        const opener = screen.getByRole('button', { name: 'Добавить рецепт' });
        await user.click(opener);
        await createDialog();
        await user.keyboard('{Escape}');
        await waitFor(() => expect(document.activeElement).toBe(opener));
    });    // recipe-page UI-009, UI-012 (review): when neither the preferred target nor the opener is still rendered on close,
    // focus goes to the fallback (the recipe page h1) instead of the body.
    it('recipe-page UI-009 focuses the fallback when the return target and the opener are gone', async () => {
        // One route keeps the fallback h1 mounted across the navigation, as RecipesPage does.
        function Harness() {
            const editing = useLocation().pathname.endsWith('/edit');
            const fallback = useRef<HTMLHeadingElement | null>(null);
            const gone = useRef<HTMLElement | null>(null);
            const navigate = useNavigate();
            return <><h1 ref={fallback} tabIndex={-1}>Страница рецепта</h1>
                {!editing && <Link to={`/recipes/${recipeId}/edit`}>Открыть редактор</Link>}
                {editing && <RecipeEditor recipe={makeRecipe()} returnFocus={gone} fallbackFocus={fallback}
                    onClose={() => { void navigate(`/recipes/${recipeId}`); }} onPersisted={() => undefined} onSaved={() => undefined} />}</>;
        }
        const user = userEvent.setup();
        renderWithAuth(<Routes><Route path="*" element={<Harness />} /></Routes>, memberAuth(), '/recipes');
        await user.click(screen.getByRole('link', { name: 'Открыть редактор' }));
        await screen.findByRole('textbox', { name: 'Название блюда' });
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`));
        await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Страница рецепта', { selector: 'h1' })));
    });
});

describe('create dish V2 fields', () => {
    // recipe-groups UI-052 supersedes the UI-006 order: the groups block and the "Выберите тип блюда *" heading follow the description.
    it('UI-006 recipe-groups UI-052 orders the blocks without chips or a link preview', async () => {
        open(editPath);
        const dialog = await editDialog();
        await waitFor(() => expect(titleInput().value).toBe('Пирог'));
        const order = [titleInput(), descriptionInput(), groupsTrigger(), within(dialog).getByText('Выберите тип блюда'), categoryTrigger(),
            within(dialog).getByText('Ингредиенты'), nameInput(1),
            within(dialog).getByRole('button', { name: 'Добавить ингредиент' }), within(dialog).getByRole('textbox', { name: 'Ссылка на рецепт' }),
            within(dialog).getByRole('button', { name: 'Добавить ссылку' })];
        for (let index = 1; index < order.length; index++) expect(precedes(order[index - 1], order[index])).toBe(true);
        expect(within(dialog).queryByRole('heading', { name: 'Тип блюда' })).toBeNull();
        expect(within(dialog).queryByRole('link', { name: 'Рецепт бабушки' })).toBeNull();
        expect(within(dialog).queryByRole('button', { name: /Удалить Десерт/ })).toBeNull();
        expect(formBody(dialog)?.firstElementChild?.className).toContain('gap-4');
    });
    it('UI-008 labels the required title with an asterisk, a placeholder and required state', async () => {
        open(); const dialog = await createDialog();
        const title = titleInput();
        expect(title.getAttribute('aria-required')).toBe('true');
        expect(title.placeholder).toBe('Например, паста с томатами');
        expect(within(dialog).getByText('Название блюда').closest('label')?.textContent).toContain('*');
    });
    it('UI-009 uses a multi-line description with its placeholder', async () => {
        open(); await createDialog();
        const description = descriptionInput();
        expect(description.tagName).toBe('TEXTAREA');
        expect(description.placeholder).toBe('Расскажите о блюде и как его готовить');
        expect(description.getAttribute('aria-required')).toBeNull();
    });
    it('UI-007 UI-021 uses the V2 field look and action bar buttons', async () => {
        open(); const dialog = await createDialog();
        // Issue #55 (corrected): the description look sits on its frame; the textarea keeps the text size.
        for (const field of [titleInput(), descriptionFrame()]) {
            expect(field?.className).toContain('rounded-[5px]');
            expect(field?.className).toContain('bg-card');
        }
        for (const field of [titleInput(), descriptionInput()]) expect(field.className).toContain('sm:text-sm');
        const cancel = within(dialog).getByRole('button', { name: 'Отмена' });
        const submit = within(dialog).getByRole('button', { name: 'Создать' });
        expect(cancel.getAttribute('data-variant')).toBe('ghost');
        expect(submit.getAttribute('data-variant')).toBe('default');
        expect(submit.getAttribute('type')).toBe('submit');
        // create-dish-v2-v4 UI-052: «Создать» now sits in a right-hand pair with the globe button, in the same bar.
        expect(cancel.parentElement).toBe(submit.parentElement?.parentElement);
        expect(precedes(cancel, submit)).toBe(true);
    });
});

// Spec: docs/ui-specs/create-dish-v2-v2.md (frozen), UI-032..UI-035; border colours per issue #128 (owner decision
// 2026-12-22): --input at rest, --muted-foreground on hover, --ring on focus and while open, --destructive on error.
// jsdom computes neither :hover, :focus-visible nor CSS variables, so the state mapping is asserted as the rendered class contract.
const classList = (element: Element) => element.className.split(/\s+/);
// Character counters stay mounted (issue #54) and are hidden while their field is not focused (UI-040, UI-041).
const shownCounters = (container: HTMLElement) => within(container).queryAllByText(/символов/).filter(counter => !counter.closest('[hidden]'));
const textFieldStateClasses = ['border-input', 'hover:border-muted-foreground', 'focus:border-ring',
    'focus-visible:border-ring', 'outline-none', 'focus-visible:[box-shadow:none]', 'aria-invalid:[box-shadow:none]',
    'aria-invalid:border-destructive', 'dark:aria-invalid:border-destructive', 'disabled:opacity-50'];
const removedFieldClasses = ['focus-visible:ring-3', 'aria-invalid:ring-3', 'dark:aria-invalid:border-destructive/50', 'dark:disabled:bg-input/80'];
const triggerStateClasses = ['border-input', 'hover:border-muted-foreground', 'focus-visible:border-ring', 'outline-none',
    'data-[state=open]:border-ring', 'aria-invalid:border-destructive', 'disabled:opacity-50', 'disabled:pointer-events-none'];
function expectTextFieldStates(field: Element) {
    expect(classList(field)).toEqual(expect.arrayContaining(textFieldStateClasses));
    for (const removed of removedFieldClasses) expect(classList(field)).not.toContain(removed);
    expect(field.className).not.toContain('#');
}
// Issue #55 M-09 (corrected UI-032 for the description): the frame carries the rest, hover, focus, invalid and
// disabled states of the former textarea; the borderless textarea still has no outline, ring or halo.
const descriptionFrameStateClasses = ['border', 'border-input', 'hover:border-muted-foreground',
    'has-[textarea:focus]:border-ring', 'data-invalid:border-destructive', 'has-[textarea:disabled]:opacity-50',
    'has-[[role=tab]:disabled]:opacity-50'];
function expectDescriptionStates() {
    const frame = descriptionFrame();
    expect(classList(frame as Element)).toEqual(expect.arrayContaining(descriptionFrameStateClasses));
    expect(frame?.className).not.toContain('#');
    const textarea = descriptionInput();
    expect(classList(textarea)).toContain('outline-none');
    expect(classList(textarea)).not.toContain('border');
    expect(classList(textarea).filter(name => /(^|:)(ring-|border-|shadow-)/.test(name))).toEqual([]);
    for (const removed of removedFieldClasses) expect(classList(textarea)).not.toContain(removed);
}
function expectTriggerStates(trigger: Element) {
    expect(classList(trigger)).toEqual(expect.arrayContaining(triggerStateClasses));
    expect(classList(trigger).filter(name => /(^|:)ring-/.test(name))).toEqual([]);
    expect(trigger.className).not.toContain('#');
}

describe('create dish V2 field states', () => {
    it('UI-032 title, description and link inputs use the field border tokens without a focus halo or outline', async () => {
        open(); await createDialog();
        for (const field of [titleInput(), screen.getByRole('textbox', { name: 'Ссылка на рецепт' }),
            screen.getByRole('textbox', { name: 'Название ссылки' })]) expectTextFieldStates(field);
        expectDescriptionStates();
        // Issue #128: the removed field-border and option-selected tokens are no longer referenced anywhere in the form.
        expect(document.body.innerHTML).not.toMatch(/field-border|option-selected/);
    });
    it('UI-032 UI-033 invalid fields keep the destructive border contract', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await user.type(quantityInput(1), '2');
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(titleInput().getAttribute('aria-invalid')).toBe('true'));
        expect(nameInput(1).getAttribute('aria-invalid')).toBe('true');
        expectTextFieldStates(titleInput());
        expectTextFieldStates(nameInput(1));
    });
    it('UI-033 ingredient name and quantity inputs follow the text field states', async () => {
        open(); await createDialog();
        expectTextFieldStates(nameInput(1));
        expectTextFieldStates(quantityInput(1));
    });
    it('UI-034 category trigger uses token borders, a ring border on keyboard focus and the active border when open', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        expectTriggerStates(categoryTrigger());
        expect(classList(categoryTrigger())).toContain('hover:bg-background');
        await user.click(categoryTrigger());
        await screen.findByRole('listbox', { name: 'Типы блюд' });
        expect(categoryTrigger().getAttribute('data-state')).toBe('open');
    });
    it('UI-035 unit trigger follows UI-034 but keeps the card fill on hover', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        // The modal menu hides the rest of the dialog from the accessibility tree, so keep the element.
        const trigger = unitTrigger(1);
        expectTriggerStates(trigger);
        expect(classList(trigger)).toContain('bg-card');
        expect(classList(trigger).filter(name => name.startsWith('hover:bg-'))).toEqual([]);
        trigger.focus();
        await user.keyboard('{Enter}');
        await screen.findByRole('menuitemradio', { name: 'гр' });
        expect(trigger.getAttribute('data-state')).toBe('open');
    });
    it('issue #128 unit option: selected text is the primary green, the darker primary-hover green while hovered over the hover fill', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        unitTrigger(1).focus();
        await user.keyboard('{Enter}');
        const selected = await screen.findByRole('menuitemradio', { name: 'шт' });
        const other = screen.getByRole('menuitemradio', { name: 'гр' });
        expect(selected.getAttribute('aria-checked')).toBe('true');
        // Selected: primary text. Selected + hover/highlight: primary-hover text (owner decision 2026-12-22: --primary on
        // --background is 4.30:1, --primary-hover 5.65:1; a stacked variant outranks the plain hover text) over the
        // ordinary item hover fill.
        expect(classList(selected)).toEqual(expect.arrayContaining([
            'data-[state=checked]:text-primary', 'data-[state=checked]:data-[highlighted]:text-primary-hover',
            'data-[state=checked]:hover:text-primary-hover', 'data-[highlighted]:bg-background', 'hover:bg-background']));
        expect(classList(selected)).not.toContain('data-[state=checked]:data-[highlighted]:text-primary');
        expect(classList(selected)).not.toContain('data-[state=checked]:hover:text-primary');
        expect(classList(selected).filter(name => name.includes('option-selected'))).toEqual([]);
        expect(classList(other)).toEqual(classList(selected));
        // ADR 0017: no focus ring on unit options; the highlight above is the indicator.
        expect(removesFocusOutline(selected)).toBe(true);
    });
});

describe('create dish V2 categories', () => {
    it('UI-011 #78 UI-1 shows the Тип блюда trigger with the selected count and popup state', async () => {
        open(); await createDialog();
        const trigger = categoryTrigger();
        expect(trigger.getAttribute('aria-label')).toBe('Тип блюда, выбрано: 0');
        expect(trigger.textContent).toBe('Тип блюда0');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        // Approved deviation from UI-011: aria-required is not allowed on a button (ARIA 1.2); the description carries it.
        expect(trigger.hasAttribute('aria-required')).toBe(false);
        const description = (trigger.getAttribute('aria-describedby') ?? '').split(' ').map(id => document.getElementById(id)?.textContent);
        expect(description).toContain('Обязательное поле');
    });
    it('UI-012 lists categories in order and toggles them while the menu stays open', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await user.click(categoryTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Типы блюд' });
        expect(within(listbox).getAllByRole('option').map(option => option.textContent)).toEqual(categories.map(category => category.name));
        // ADR 0017: options draw no focus ring; the fill and text highlight is the indicator for pointer and keyboard.
        for (const option of within(listbox).getAllByRole('option')) {
            expect(removesFocusOutline(option)).toBe(true);
            expect(classList(option)).toEqual(expect.arrayContaining(['focus-visible:bg-background', 'focus-visible:text-foreground']));
        }
        await user.click(within(listbox).getByRole('option', { name: 'Суп' }));
        await user.click(within(listbox).getByRole('option', { name: 'Основное блюдо' }));
        expect(listbox.isConnected).toBe(true);
        expect(within(listbox).getByRole('option', { name: 'Суп' }).getAttribute('aria-selected')).toBe('true');
        expect(within(listbox).getByRole('option', { name: 'Основное блюдо' }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getByRole('button', { name: 'Тип блюда, выбрано: 2' }).getAttribute('aria-expanded')).toBe('true');
        await user.click(within(listbox).getByRole('option', { name: 'Суп' }));
        expect(within(listbox).getByRole('option', { name: 'Суп' }).getAttribute('aria-selected')).toBe('false');
        expect(screen.getByRole('button', { name: 'Тип блюда, выбрано: 1' })).toBeTruthy();
    });
    it('issue #128 selected option radio uses the primary fill with a primary-foreground dot', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await user.click(categoryTrigger());
        const listbox = await screen.findByRole('listbox', { name: 'Типы блюд' });
        await user.click(within(listbox).getByRole('option', { name: 'Основное блюдо' }));
        const radio = (name: string) => within(listbox).getByRole('option', { name }).querySelector('[aria-hidden="true"]')!;
        expect(classList(radio('Основное блюдо'))).toEqual(expect.arrayContaining(['border-primary', 'bg-primary']));
        expect(classList(radio('Основное блюдо')).filter(name => name.includes('option-selected'))).toEqual([]);
        expect(classList(radio('Основное блюдо').firstElementChild as Element)).toContain('bg-primary-foreground');
        expect(classList(radio('Суп'))).toContain('border-current');
        expect(classList(radio('Суп')).filter(name => /(border|bg)-primary$/.test(name))).toEqual([]);
    });
    it('UI-012 supports arrows and Space, and Escape closes the menu back to the trigger', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        categoryTrigger().focus();
        await user.keyboard('{Enter}');
        const listbox = await screen.findByRole('listbox', { name: 'Типы блюд' });
        await waitFor(() => expect(listbox.contains(document.activeElement)).toBe(true));
        within(listbox).getByRole('option', { name: 'Салат' }).focus();
        await user.keyboard('{ArrowDown}');
        expect(document.activeElement).toBe(within(listbox).getByRole('option', { name: 'Гарнир' }));
        await user.keyboard(' ');
        expect(within(listbox).getByRole('option', { name: 'Гарнир' }).getAttribute('aria-selected')).toBe('true');
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Тип блюда, выбрано: 1' }));
        expect(screen.getByRole('dialog', { name: 'Создать блюдо' })).toBeTruthy();
    });
    it('UI-012 keeps loading and retry inside the menu', async () => {
        const pending = deferred<typeof categories>();
        service.listCategories.mockResolvedValue(categories);
        open(); const user = userEvent.setup();
        await createDialog();
        // The list behind the form reads the categories for its filter on mount (issue #93); the menu's own read is next.
        await waitFor(() => expect(service.listCategories).toHaveBeenCalledTimes(1));
        service.listCategories.mockReturnValueOnce(pending.promise);
        await user.click(categoryTrigger());
        // The page also keeps an empty success-toast status region (issue #53), so select the loading status by its text.
        expect(await screen.findByText('Загрузка типов блюд…', { selector: '[role="status"]' })).toBeTruthy();
        await act(async () => pending.reject(new Error('private categories')));
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось загрузить данные. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private categories');
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(await screen.findByRole('option', { name: 'Десерт' })).toBeTruthy();
    });
});

describe('create dish V2 ingredients', () => {
    it('UI-013 UI-017 starts with the label, one empty row and the add button with a trailing plus', async () => {
        open(); const dialog = await createDialog();
        expect(within(dialog).getByText('Ингредиенты').textContent).toBe('Ингредиенты');
        expect(within(dialog).getByText('Ингредиенты').parentElement?.textContent).toBe('Ингредиенты *');
        expect(nameInputs()).toHaveLength(1);
        expect(nameInput(1).value).toBe('');
        expect(quantityInput(1).value).toBe('');
        expect(unitTrigger(1).textContent).toBe('шт');
        const add = within(dialog).getByRole('button', { name: 'Добавить ингредиент' });
        expect(add.lastElementChild?.tagName.toLowerCase()).toBe('svg');
        expect(add.lastElementChild?.getAttribute('aria-hidden')).toBe('true');
        expect(add.textContent).toBe('Добавить ингредиент');
    });
    it('#111 styles "Добавить ссылку" like "Добавить ингредиент", with a trailing plus', async () => {
        open(); const dialog = await createDialog();
        const ingredient = within(dialog).getByRole('button', { name: 'Добавить ингредиент' });
        const link = within(dialog).getByRole('button', { name: 'Добавить ссылку' });
        expect(link.getAttribute('data-variant')).toBeNull();
        expect(link.className).toBe(ingredient.className);
        expect(link.textContent).toBe('Добавить ссылку');
        expect(link.lastElementChild?.tagName.toLowerCase()).toBe('svg');
        expect(link.lastElementChild?.getAttribute('aria-hidden')).toBe('true');
        expect(link.lastElementChild?.getAttribute('class')).toBe(ingredient.lastElementChild?.getAttribute('class'));
    });
    it('#111 keeps the add-link gap as small as the add-ingredient gap, and pairs 16px apart (class contract)', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        const ingredient = within(dialog).getByRole('button', { name: 'Добавить ингредиент' });
        const link = within(dialog).getByRole('button', { name: 'Добавить ссылку' });
        expect(classList(ingredient.parentElement!)).toContain('gap-2');
        expect(classList(link.parentElement!)).toContain('gap-2');
        expect(classList(link.parentElement!)).not.toContain('gap-4');
        await user.click(link);
        await user.type(within(dialog).getByRole('textbox', { name: 'Ссылка на рецепт' }), 'https://example.test/a');
        await user.click(link);
        const pairs = within(dialog).getAllByRole('textbox', { name: /^Ссылка на рецепт/ })
            .map(input => input.closest('[data-slot="recipe-link-pair"]')!.parentElement!);
        expect(pairs[0].parentElement).toBe(pairs[1].parentElement);
        expect(classList(pairs[0].parentElement!)).toContain('gap-4');
    });
    it('#112 links the Markdown helper to the cheat sheet in a new tab, underlined in the helper colour', async () => {
        open(); const dialog = await createDialog();
        const guide = within(dialog).getByRole('link', { name: 'Поддерживается Markdown' });
        expect(guide.getAttribute('href')).toBe('https://www.markdownguide.org/cheat-sheet/');
        expect(guide.getAttribute('target')).toBe('_blank');
        expect(guide.getAttribute('rel')).toBe('noopener noreferrer');
        expect(classList(guide)).toEqual(expect.arrayContaining(['underline', 'hover:no-underline']));
        // A 10x10 decorative question-mark-in-a-circle icon precedes the text and inherits its colour.
        const icon = guide.firstElementChild;
        expect(icon?.tagName.toLowerCase()).toBe('svg');
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(icon?.getAttribute('class')).toMatch(/\blucide-circle-(help|question-mark)\b/);
        expect(icon?.getAttribute('class')).toContain('size-2.5');
        expect(icon?.getAttribute('class')).not.toMatch(/\btext-/);
        expect(guide.textContent).toBe('Поддерживается Markdown');
        // Same colour as the helper: the link sets no colour of its own and inherits the muted helper text.
        expect(guide.className).not.toMatch(/\btext-/);
        expect(classList(guide.closest('p')!)).toContain('text-muted-foreground');
        expect(describedIds(descriptionInput())).toContain(guide.closest('p')!.id);
    });
    it('UI-014 names row controls by position and tabs name, quantity, unit, remove in order', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await fillRow(user, 1, 'Томаты', '2');
        await user.click(screen.getByRole('button', { name: 'Добавить ингредиент' }));
        expect(nameInput(1).placeholder).toBe('Название ингредиента');
        expect(quantityInput(1).placeholder).toBe('');
        expect(quantityInput(1).getAttribute('inputmode')).toBe('decimal');
        nameInput(1).focus();
        await user.tab(); expect(document.activeElement).toBe(quantityInput(1));
        await user.tab(); expect(document.activeElement).toBe(unitTrigger(1));
        await user.tab(); expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Удалить ингредиент «Томаты»' }));
        await user.tab(); expect(document.activeElement).toBe(nameInput(2));
    });
    it('UI-014 uses the compact name placeholder below 640px', async () => {
        stubViewport(false);
        open(); await createDialog();
        expect(nameInput(1).placeholder).toBe('Название');
    });
    it('UI-014 resolves the compact placeholder breakpoint in rem like the CSS sm breakpoint (issue #161)', async () => {
        // At a 20px root font, sm (40rem) starts at 800px, so a 700px viewport is still compact.
        setRootFontSize(20); setViewport(700);
        open(); await createDialog();
        expect(nameInput(1).placeholder).toBe('Название');
    });
    it('UI-015 offers the eight units in order, defaults to шт and keeps the chosen unit', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        expect(describedText(unitTrigger(1))).toEqual(['шт']);
        unitTrigger(1).focus();
        await user.keyboard('{Enter}');
        const options = await screen.findAllByRole('menuitemradio');
        expect(options.map(option => option.textContent)).toEqual(['шт', 'с/л', 'ч/л', 'гр', 'кг', 'щип', 'мл', 'л']);
        expect(screen.getByRole('menuitemradio', { name: 'шт' }).getAttribute('aria-checked')).toBe('true');
        await user.click(screen.getByRole('menuitemradio', { name: 'гр' }));
        await waitFor(() => expect(screen.queryByRole('menuitemradio')).toBeNull());
        expect(unitTrigger(1).textContent).toBe('гр');
        expect(describedText(unitTrigger(1))).toEqual(['гр']);
    });
    it('UI-015 shows a stored unlisted unit as an extra option and saves it unchanged', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ ingredients: [makeIngredient({ id: ingredientId, name: 'Мука', quantity: 2, unit: 'ч\\л' })] }));
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(unitTrigger(1).textContent).toBe('ч\\л'));
        expect(describedText(unitTrigger(1))).toEqual(['ч\\л']);
        expect(unitTrigger(2).textContent).toBe('шт');
        unitTrigger(1).focus();
        await user.keyboard('{Enter}');
        const options = await screen.findAllByRole('menuitemradio');
        expect(options.map(option => option.textContent)).toEqual(['шт', 'с/л', 'ч/л', 'гр', 'кг', 'щип', 'мл', 'л', 'ч\\л']);
        expect(screen.getByRole('menuitemradio', { name: 'ч\\л' }).getAttribute('aria-checked')).toBe('true');
        await user.keyboard('{Escape}');
        await user.type(titleInput(), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, expect.objectContaining({
            ingredients: [{ id: ingredientId, quantity: 2, unit: 'ч\\л' }]
        })));
    });
    it('UI-016 accepts a decimal comma and a decimal dot', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await user.type(titleInput(), 'Соус');
        await chooseCategories(user, 'Выпечка');
        await fillRow(user, 1, 'Масло', '0,5');
        await user.click(screen.getByRole('button', { name: 'Добавить ингредиент' }));
        await fillRow(user, 2, 'Соль', '0.5');
        await chooseUnit(user, 2, 'щип');
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
            ingredients: [{ name: 'Масло', quantity: 0.5, unit: 'шт' }, { name: 'Соль', quantity: 0.5, unit: 'щип' }]
        })));
    });
    // "-1" and "abc" can no longer be typed (create-dish-v2-v3 UI-045); "0,0" and "," are still enterable and invalid.
    it.each([
        ['0', 'Укажите количество больше нуля.'], ['0,0', 'Укажите количество больше нуля.'],
        [',', 'Укажите количество больше нуля.'], ['', 'Заполните название и количество.']
    ])('UI-016 blocks saving with quantity "%s" and marks the quantity invalid', async (quantity, message) => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await user.clear(quantityInput(1));
        if (quantity) await user.type(quantityInput(1), quantity);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        expect(await screen.findByText(message)).toBeTruthy();
        expect(quantityInput(1).getAttribute('aria-invalid')).toBe('true');
        expect(quantityInput(1).getAttribute('aria-describedby')).toBe(screen.getByText(message).id);
        expect(nameInput(1).getAttribute('aria-invalid')).toBe('false');
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it('UI-017 adds or focuses the trailing empty row and Enter adds instead of submitting', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        const add = screen.getByRole('button', { name: 'Добавить ингредиент' });
        await user.click(add);
        expect(nameInputs()).toHaveLength(2);
        expect(nameInput(1).value).toBe('Томаты');
        expect(document.activeElement).toBe(nameInput(2));
        await user.click(add);
        expect(nameInputs()).toHaveLength(2);
        expect(document.activeElement).toBe(nameInput(2));
        await user.keyboard('{Enter}');
        expect(nameInputs()).toHaveLength(2);
        await user.type(nameInput(2), 'Соль');
        await user.type(quantityInput(2), '1{Enter}');
        expect(nameInputs()).toHaveLength(3);
        expect(document.activeElement).toBe(nameInput(3));
        expect(unitTrigger(3).textContent).toBe('шт');
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it('UI-017 saves filled rows in screen order and ignores empty rows', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Добавить ингредиент' }));
        await fillRow(user, 2, 'Соль', '1');
        await chooseUnit(user, 2, 'гр');
        await user.click(screen.getByRole('button', { name: 'Добавить ингредиент' }));
        await chooseUnit(user, 3, 'кг');
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledExactlyOnceWith({
            title: 'Паста с томатами', description: '', category_ids: ['first-course'],
            ingredients: [{ name: 'Томаты', quantity: 2, unit: 'шт' }, { name: 'Соль', quantity: 1, unit: 'гр' }], links: [], group_ids: []
        }));
    });
    it('UI-017 shows the ingredients error and marks the entry row when only empty rows exist', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await user.type(titleInput(), 'Паста');
        await chooseCategories(user, 'Гарнир');
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        const message = await within(dialog).findByText('Добавьте хотя бы один ингредиент');
        expect(precedes(within(dialog).getByText('Ингредиенты'), message)).toBe(true);
        expect(precedes(message, nameInput(1))).toBe(true);
        expect(nameInput(1).getAttribute('aria-invalid')).toBe('true');
        expect(nameInput(1).getAttribute('aria-describedby')).toContain(message.id);
        expect(document.activeElement).toBe(nameInput(1));
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    // A typed name is cut at 30 characters (create-dish-v2-v3 UI-038), so the oversized-name message comes only from a
    // stored value (UI-039 test below). The focused name input also references its counter (UI-041).
    it('UI-014 shows row messages for a duplicate and a half-filled row, and a 31-character typed name is cut to a valid 30', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        const add = screen.getByRole('button', { name: 'Добавить ингредиент' });
        await user.click(add); await fillRow(user, 2, '  тОМАТЫ ', '1');
        await user.click(add); await fillRow(user, 3, 'Я'.repeat(31), '1');
        await user.click(add); await fillRow(user, 4, '', '3');
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        expect(await screen.findByText('Этот ингредиент уже добавлен.')).toBeTruthy();
        expect(nameInput(2).getAttribute('aria-invalid')).toBe('true');
        expect(describedIds(nameInput(2))).toContain(screen.getByText('Этот ингредиент уже добавлен.').id);
        expect(nameInput(3).value).toBe('Я'.repeat(30));
        expect(nameInput(3).getAttribute('aria-invalid')).toBe('false');
        expect(screen.queryByText('Название ингредиента слишком длинное.')).toBeNull();
        expect(nameInput(4).getAttribute('aria-invalid')).toBe('true');
        expect(quantityInput(4).getAttribute('aria-invalid')).toBe('false');
        expect(screen.getByText('Заполните название и количество.')).toBeTruthy();
        expect(nameInput(1).getAttribute('aria-invalid')).toBe('false');
        expect(document.activeElement).toBe(nameInput(2));
        expect(document.body.textContent).not.toMatch(/байт/);
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it('UI-018 hides removal on a sole row and removes rows by keyboard with focus kept in the list', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        expect(screen.queryByRole('button', { name: /^Удалить ингредиент/ })).toBeNull();
        await fillRow(user, 1, 'Томаты', '2');
        await user.click(screen.getByRole('button', { name: 'Добавить ингредиент' }));
        expect(screen.getByRole('button', { name: 'Удалить ингредиент «Томаты»' })).toBeTruthy();
        const removeEmpty = screen.getByRole('button', { name: 'Удалить ингредиент 2' });
        expect(removeEmpty.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        await fillRow(user, 2, 'Соль', '1');
        await user.click(screen.getByRole('button', { name: 'Добавить ингредиент' }));
        screen.getByRole('button', { name: 'Удалить ингредиент «Томаты»' }).focus();
        await user.keyboard('{Enter}');
        expect(nameInputs().map(input => (input as HTMLInputElement).value)).toEqual(['Соль', '']);
        expect(document.activeElement).toBe(nameInput(1));
        screen.getByRole('button', { name: 'Удалить ингредиент 2' }).focus();
        await user.keyboard(' ');
        expect(nameInputs()).toHaveLength(1);
        expect(document.activeElement).toBe(nameInput(1));
        expect(screen.queryByRole('button', { name: /^Удалить ингредиент/ })).toBeNull();
    });
    // create-dish-v2-v6 (issue #81): jsdom has no layout, so the widths are checked as the class contract; the measured
    // widths of UI-075..UI-079 need a browser check.
    it('v6 UI-075 UI-076 keeps the unit trigger 66px with 12px padding below 640px and 98px with 16px from 640px', async () => {
        open(); await createDialog();
        const classes = classList(unitTrigger(1));
        expect(classes).toEqual(expect.arrayContaining(['w-[66px]', 'px-3', 'sm:w-[98px]', 'sm:px-4', 'shrink-0', 'py-[11px]']));
        expect(classes).not.toContain('w-[65px]');
        expect(classes).not.toContain('px-4');
    });
    it('v6 UI-077 UI-078 lets the remove button narrow to 24px before the name drops below 122px, desktop unchanged', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await fillRow(user, 1, 'Томаты', '2');
        await user.click(screen.getByRole('button', { name: 'Добавить ингредиент' }));
        const remove = screen.getByRole('button', { name: 'Удалить ингредиент «Томаты»' });
        const removeClasses = classList(remove);
        expect(removeClasses).toEqual(expect.arrayContaining(['h-11', 'w-11', 'min-w-6', 'shrink-[1000]', 'sm:shrink-0']));
        expect(removeClasses).not.toContain('size-11');
        expect(removeClasses).not.toContain('shrink-0');
        expect(remove.querySelector('svg')?.getAttribute('class')?.split(/\s+/)).toContain('size-2.5');
        const nameClasses = classList(nameInput(1));
        expect(nameClasses).toEqual(expect.arrayContaining(['min-w-0', 'grow', 'basis-[122px]']));
        expect(nameClasses).not.toContain('flex-1');
        expect(nameClasses).not.toContain('shrink-0');
        expect(classList(quantityInput(1))).toEqual(expect.arrayContaining(['w-[74px]', 'shrink-0', 'sm:w-[98px]']));
    });
});

describe('create dish V2 links', () => {
    it('UI-019 shows one empty pair in a two-column grid and saves it as no link', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        const url = screen.getByRole<HTMLInputElement>('textbox', { name: 'Ссылка на рецепт' });
        const label = screen.getByRole<HTMLInputElement>('textbox', { name: 'Название ссылки' });
        expect(url.placeholder).toBe('https://…');
        expect(label.placeholder).toBe('Например, видео рецепта');
        expect(url.closest('[data-slot="recipe-link-pair"]')?.className).toContain('sm:grid-cols-2');
        expect(screen.queryByRole('button', { name: /Удалить ссылку/ })).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ links: [] })));
    });
    it('UI-020 adds pairs with focus on the URL and removes them down to one', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        const add = screen.getByRole('button', { name: 'Добавить ссылку' });
        await user.click(add);
        expect(screen.getAllByRole('textbox', { name: /^Ссылка на рецепт/ })).toHaveLength(1);
        expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Ссылка на рецепт' }));
        await user.type(screen.getByRole('textbox', { name: 'Ссылка на рецепт' }), 'https://example.test/a');
        await user.click(add);
        expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Ссылка на рецепт 2' }));
        await user.type(screen.getByRole('textbox', { name: 'Название ссылки 2' }), 'Видео');
        await user.click(add);
        expect(screen.getAllByRole('textbox', { name: /^Ссылка на рецепт/ })).toHaveLength(3);
        const removes = screen.getAllByRole('button', { name: /^Удалить ссылку \d$/ });
        expect(removes.map(button => button.getAttribute('aria-label'))).toEqual(['Удалить ссылку 1', 'Удалить ссылку 2', 'Удалить ссылку 3']);
        expect(removes[0].getAttribute('data-variant')).toBe('destructive-ghost');
        expect(removes[0].textContent).toBe('Удалить ссылку');
        await user.click(screen.getByRole('button', { name: 'Удалить ссылку 1' }));
        expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название ссылки 1' }).value).toBe('Видео');
        expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Ссылка на рецепт 1' }));
        await user.click(screen.getByRole('button', { name: 'Удалить ссылку 2' }));
        expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название ссылки' }).value).toBe('Видео');
        expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Ссылка на рецепт' }));
        expect(screen.queryByRole('button', { name: /Удалить ссылку/ })).toBeNull();
    });
    it('UI-019 shows link errors at their fields and saves corrected links in order', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        const add = screen.getByRole('button', { name: 'Добавить ссылку' });
        await user.type(screen.getByRole('textbox', { name: 'Название ссылки' }), 'Только название');
        await user.click(add);
        await user.type(screen.getByRole('textbox', { name: 'Ссылка на рецепт 2' }), 'javascript:alert(1)');
        await user.click(add);
        await user.type(screen.getByRole('textbox', { name: 'Ссылка на рецепт 3' }), 'http://example.test/second');
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        // Pair 2 already shows the blur message (UI-046); submit adds the empty URL of pair 1, which has a label.
        const urlErrors = await screen.findAllByText(urlMessage);
        expect(urlErrors).toHaveLength(2);
        expect(screen.getByRole('textbox', { name: 'Ссылка на рецепт 1' }).getAttribute('aria-describedby')).toBe(urlErrors[0].id);
        expect(screen.getByRole('textbox', { name: 'Ссылка на рецепт 2' }).getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByRole('textbox', { name: 'Ссылка на рецепт 3' }).getAttribute('aria-invalid')).toBe('false');
        expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Ссылка на рецепт 1' }));
        expect(service.createRecipe).not.toHaveBeenCalled();
        await user.type(screen.getByRole('textbox', { name: 'Ссылка на рецепт 1' }), 'https://example.test/first');
        expect(screen.queryAllByText(urlMessage)).toHaveLength(1);
        await user.click(screen.getByRole('button', { name: 'Удалить ссылку 2' }));
        await user.clear(screen.getByRole('textbox', { name: 'Название ссылки 2' }));
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ links: [
            { url: 'https://example.test/first', label: 'Только название' }, { url: 'http://example.test/second', label: '' }
        ] })));
    });
});

describe('create dish V2 validation and saving', () => {
    it('UI-022 shows each message at its field without a banner and focuses the title', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        const title = await within(dialog).findByText('Введите название блюда');
        const category = within(dialog).getByText('Выберите хотя бы один тип блюда.');
        expect(within(dialog).getByText('Добавьте хотя бы один ингредиент')).toBeTruthy();
        expect(titleInput().getAttribute('aria-invalid')).toBe('true');
        expect(titleInput().getAttribute('aria-describedby')).toContain(title.id);
        expect(precedes(titleInput(), title)).toBe(true);
        expect(categoryTrigger().getAttribute('aria-invalid')).toBe('true');
        expect(categoryTrigger().getAttribute('aria-describedby')?.split(' ')).toContain(category.id);
        expect(precedes(category, categoryTrigger())).toBe(true);
        expect(within(dialog).queryByRole('alert')).toBeNull();
        expect(dialog.textContent).not.toContain('Проверьте заполнение полей рецепта.');
        expect(document.activeElement).toBe(titleInput());
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it('UI-022 clears only the changed field error until the next submit', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await within(dialog).findByText('Введите название блюда');
        await user.type(titleInput(), 'П');
        expect(within(dialog).queryByText('Введите название блюда')).toBeNull();
        expect(titleInput().getAttribute('aria-invalid')).toBe('false');
        expect(within(dialog).getByText('Выберите хотя бы один тип блюда.')).toBeTruthy();
        await chooseCategories(user, 'Десерт');
        expect(within(dialog).queryByText('Выберите хотя бы один тип блюда.')).toBeNull();
        expect(within(dialog).getByText('Добавьте хотя бы один ингредиент')).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(document.activeElement).toBe(nameInput(1)));
    });
    // Typing cannot exceed the limits any more (create-dish-v2-v3 UI-038); over-limit values come from storage (UI-039).
    it('UI-008 UI-009 UI-039 keeps stored oversized values, blocks saving with every length message and focuses the first', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({
            title: 'Я'.repeat(51), description: 'Я'.repeat(1001),
            ingredients: [makeIngredient({ id: ingredientId, name: 'Я'.repeat(31), quantity: 2, unit: 'шт' })],
            links: [{ url: 'https://example.test/pie', label: 'L'.repeat(60) }]
        }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(titleInput().value).toBe('Я'.repeat(51)));
        expect(descriptionInput().value).toBe('Я'.repeat(1001));
        expect(nameInput(1).value).toBe('Я'.repeat(31));
        expect(labelInput().value).toBe('L'.repeat(60));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        expect(await screen.findByText('Название слишком длинное.')).toBeTruthy();
        const descriptionError = screen.getByText('Описание слишком длинное.');
        expect(descriptionInput().getAttribute('aria-invalid')).toBe('true');
        expect(describedIds(descriptionInput())).toContain(descriptionError.id);
        expect(nameInput(1).getAttribute('aria-invalid')).toBe('true');
        expect(screen.getByText('Название ингредиента слишком длинное.')).toBeTruthy();
        expect(labelInput().getAttribute('aria-invalid')).toBe('true');
        expect(describedIds(labelInput())).toContain(screen.getByText('Название ссылки слишком длинное.').id);
        expect(document.activeElement).toBe(titleInput());
        expect(service.updateRecipe).not.toHaveBeenCalled();
        expect(dialog.textContent).not.toMatch(/байт/);
        await user.click(labelInput());
        const labelCounter = within(dialog).getByText('60 / 30 символов');
        expect(classList(labelCounter)).toContain('text-destructive');
        expect(describedIds(labelInput())).toContain(labelCounter.id);
        // Once the earlier fields are fixed, submit focuses the next invalid control in order: the link label.
        await user.clear(titleInput()); await user.type(titleInput(), 'Пирог');
        await user.clear(descriptionInput());
        await user.clear(nameInput(1)); await user.type(nameInput(1), 'Мука');
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(document.activeElement).toBe(labelInput()));
        expect(screen.getByText('Название ссылки слишком длинное.')).toBeTruthy();
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
    it('UI-023 shows a safe save error in the action bar, keeps the data and saves on retry', async () => {
        service.createRecipe.mockRejectedValueOnce(new Error('private SQL 42501'));
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        const alert = await within(dialog).findByRole('alert');
        expect(alert.textContent).toBe('Не удалось сохранить рецепт. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private SQL');
        const cancel = within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Отмена' });
        expect(formBody(dialog)?.contains(alert)).toBe(false);
        expect(precedes(alert, cancel)).toBe(true);
        expect(alert.parentElement?.contains(cancel)).toBe(true);
        expect(cancel.matches(':disabled')).toBe(false);
        expect(titleInput().value).toBe('Паста с томатами');
        expect(nameInput(1).value).toBe('Томаты');
        expect(titleInput().matches(':disabled')).toBe(false);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await expectListWithToast('Успешно создано');
        expect(service.createRecipe).toHaveBeenCalledTimes(2);
    });
    it('UI-023 explains a stale ingredient on edit and saves the corrected draft', async () => {
        service.updateRecipe.mockRejectedValueOnce({ code: '23503', message: 'private stale reference' });
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(nameInput(1).value).toBe('Мука'));
        await user.type(titleInput(), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect((await screen.findByRole('alert')).textContent).toBe('Ингредиент больше недоступен. Удалите или замените его и сохраните рецепт снова.');
        expect(document.body.textContent).not.toContain('private stale reference');
        await user.click(screen.getByRole('button', { name: 'Удалить ингредиент «Мука»' }));
        await fillRow(user, 1, 'Корица', '1');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await expectListWithToast('Успешно сохранено', `/recipes/${recipeId}`);
        expect(service.updateRecipe).toHaveBeenLastCalledWith(recipeId, {
            title: 'Пирог!', description: 'Семейный рецепт', category_ids: ['dessert'],
            ingredients: [{ name: 'Корица', quantity: 1, unit: 'шт' }], links: [{ url: 'https://example.test/pie', label: 'Рецепт бабушки' }],
            group_ids: []
        });
    });
    it('UI-023 maps a server duplicate-name rejection to the safe save message', async () => {
        service.updateRecipe.mockRejectedValueOnce({ code: '22023', message: 'private duplicate ingredient' });
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(nameInput(1).value).toBe('Мука'));
        await user.type(titleInput(), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect((await screen.findByRole('alert')).textContent).toBe('Не удалось сохранить рецепт. Попробуйте ещё раз.');
        expect(document.body.textContent).not.toContain('private duplicate');
    });
    it('UI-024 disables the form while saving, ignores repeated saves and Escape', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>>();
        service.createRecipe.mockReturnValueOnce(pending.promise);
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        const saving = await within(dialog).findByRole('button', { name: 'Сохранение…' });
        expect(saving.getAttribute('data-variant')).toBe('default');
        expect((saving as HTMLButtonElement).disabled).toBe(false);
        expect(within(dialog).getByRole('status').textContent).toBe('Сохранение…');
        await user.click(saving);
        fireEvent.submit(saving.closest('form') as HTMLFormElement);
        expect(service.createRecipe).toHaveBeenCalledTimes(1);
        for (const control of [titleInput(), descriptionInput(), categoryTrigger(), nameInput(1), quantityInput(1), unitTrigger(1),
            within(dialog).getByRole('button', { name: 'Добавить ингредиент' }), within(dialog).getByRole('button', { name: 'Добавить ссылку' }),
            within(dialog).getByRole('textbox', { name: 'Ссылка на рецепт' }), within(dialog).getByRole('button', { name: 'Отмена' })]) {
            expect(control.matches(':disabled')).toBe(true);
        }
        await user.keyboard('{Escape}');
        expect(dialog.isConnected).toBe(true);
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        await act(async () => pending.resolve(makeRecipe()));
        await expectListWithToast('Успешно создано');
    });
    it('UI-025 refreshes the list when a pending save completes after leaving the form, without navigating', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>>();
        service.createRecipe.mockReturnValueOnce(pending.promise);
        const user = userEvent.setup();
        renderWithAuth(<><Link to="/recipes">К списку</Link>{routes()}</>, memberAuth(), createEntry);
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await screen.findByRole('button', { name: 'Сохранение…' });
        fireEvent.click(screen.getByText('К списку'));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(service.listRecipes).toHaveBeenCalledTimes(1);
        await act(async () => pending.resolve(makeRecipe()));
        await waitFor(() => expect(service.listRecipes).toHaveBeenCalledTimes(2));
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(screen.queryByRole('dialog')).toBeNull();
    });
    // Owner, 2026-12-10: a create continues on My Recipes, which reads the new recipe once; All Recipes is not re-read.
    it('UI-025 #53 returns to the refreshed list with the success toast instead of the detail', async () => {
        const saved = makeMyRecipe({ id: 'saved-recipe', title: 'Паста с томатами' });
        service.listRecipesByCreator.mockResolvedValue([saved]);
        service.createRecipe.mockResolvedValue(saved);
        service.getRecipe.mockResolvedValue(saved);
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await expectListWithToast('Успешно создано');
        const list = screen.getByText('Мои рецепты', { selector: 'h1' }).parentElement as HTMLElement;
        expect(await within(list).findByText('Паста с томатами', { selector: 'a *' })).toBeTruthy();
        expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1);
        expect(service.listRecipes).toHaveBeenCalledTimes(1);
    });
    it('UI-025 #53 treats a stored recipe whose re-read failed as created, without a second create', async () => {
        service.createRecipe.mockRejectedValue(new RecipeSavedReadError(recipeId, new Error('private reload')));
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await expectListWithToast('Успешно создано');
        expect(document.body.textContent).not.toContain('private reload');
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1));
        expect(service.createRecipe).toHaveBeenCalledTimes(1);
    });
    it('UI-029 creates a complete recipe with the keyboard only', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        // ADR 0017: the form opens on the dialog container; the photo field comes before the title.
        await waitFor(() => expect(document.activeElement).toBe(dialog));
        await user.tab(); await user.tab();
        expect(document.activeElement).toBe(titleInput());
        await user.keyboard('Суп');
        await tabToDescription(user); await user.keyboard('Горячий');
        // recipe-groups UI-065: the groups trigger sits between the description and the category trigger;
        // issue #112: the Markdown guide link under the description comes first.
        await user.tab(); expect(document.activeElement).toBe(markdownGuideLink());
        await user.tab(); expect(document.activeElement).toBe(groupsTrigger());
        await user.tab(); expect(document.activeElement).toBe(categoryTrigger());
        await user.keyboard('{Enter}');
        const first = await screen.findByRole('option', { name: 'Основное блюдо' });
        await waitFor(() => expect(screen.getByRole('listbox').contains(document.activeElement)).toBe(true));
        first.focus();
        await user.keyboard('{End}{Enter}{Escape}');
        await waitFor(() => expect(document.activeElement).toBe(categoryTrigger()));
        await user.tab(); await user.keyboard('Вода');
        await user.tab(); await user.keyboard('1,5{Enter}');
        expect(document.activeElement).toBe(nameInput(2));
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledExactlyOnceWith({
            title: 'Суп', description: 'Горячий', category_ids: ['drink'],
            ingredients: [{ name: 'Вода', quantity: 1.5, unit: 'шт' }], links: [], group_ids: []
        }));
    });
});

describe('create dish V2 edit mode', () => {
    it('UI-027 prefills every stored field with one trailing empty row and saves by id', async () => {
        service.updateRecipe.mockResolvedValue(makeRecipe({ title: 'Новый пирог' }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(titleInput().value).toBe('Пирог'));
        expect(descriptionInput().value).toBe('Семейный рецепт');
        expect(categoryTrigger().getAttribute('aria-label')).toBe('Тип блюда, выбрано: 1');
        expect(nameInputs()).toHaveLength(2);
        expect(nameInput(1).value).toBe('Мука');
        expect(quantityInput(1).value).toBe('250');
        expect(unitTrigger(1).textContent).toBe('гр');
        expect(nameInput(2).value).toBe('');
        expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Ссылка на рецепт' }).value).toBe('https://example.test/pie');
        expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Название ссылки' }).value).toBe('Рецепт бабушки');
        expect(within(dialog).getByText('5 / 50 символов')).toBeTruthy();
        await user.clear(titleInput()); await user.type(titleInput(), 'Новый пирог');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, {
            title: 'Новый пирог', description: 'Семейный рецепт', category_ids: ['dessert'],
            ingredients: [{ id: ingredientId, quantity: 250, unit: 'гр' }], links: [{ url: 'https://example.test/pie', label: 'Рецепт бабушки' }],
            group_ids: []
        }));
        await expectListWithToast('Успешно сохранено', `/recipes/${recipeId}`);
        // Prefilled from the recipe page's read; the page shows the recipe the save returned (owner, 2026-12-10).
        expect(service.getRecipe).toHaveBeenCalledExactlyOnceWith(recipeId);
        expect(await screen.findByRole('article', { name: 'Новый пирог' })).toBeTruthy();
    });
    it('UI-016 UI-027 shows a stored fraction in Russian format and saves a renamed row by name', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ ingredients: [makeIngredient({ id: ingredientId, name: 'Мука', quantity: 1.5, unit: 'кг' })] }));
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(quantityInput(1).value).toBe('1,5'));
        await user.type(nameInput(1), ' ржаная');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({
            ingredients: [{ name: 'Мука ржаная', quantity: 1.5, unit: 'кг' }]
        })));
    });
    // UI-027 loading, load error and not-found inside the edit dialog are superseded (owner, 2026-12-10): the dialog
    // opens only once the recipe page has the recipe; those states are the page's (recipePage.test.tsx).
    it('UI-027 denies another member editing even when the edit URL is entered directly', async () => {
        open(editPath, memberAuth({ profile: makeProfile({ id: 'other' }) }));
        const dialog = await editDialog();
        expect((await within(dialog).findByRole('alert')).textContent).toBe('Недостаточно прав для редактирования рецепта.');
        expect(within(dialog).queryByRole('textbox', { name: 'Название блюда' })).toBeNull();
        expect(within(dialog).queryByRole('button', { name: 'Сохранить' })).toBeNull();
        expect(within(dialog).getByRole('button', { name: 'Отмена' })).toBeTruthy();
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
    it('does not retain another account draft after the current account changes', async () => {
        const { rerenderAuth } = open(); const user = userEvent.setup();
        await fillRequired(user);
        rerenderAuth(memberAuth({ profile: makeProfile({ id: 'other' }) }));
        await waitFor(() => expect(titleInput().value).toBe(''));
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
});

// Issue #57: saving an edit that changes nothing stores nothing and closes the editor like «Отмена»: no request, no
// notice, no re-read of the page. Drafts are compared after validation, so normalized whitespace and order-free
// categories or groups do not count as changes.
describe('issue #57 unchanged edit', () => {
    const favourite = { id: '30000000-0000-4000-8000-000000000001', name: 'Любимое' };
    const later = { id: '30000000-0000-4000-8000-000000000002', name: 'На потом' };
    beforeEach(() => {
        // Issue #89 GC-03: the form menu offers the groups with their counts; the draft keeps plain group ids.
        service.listGroupSummaries.mockResolvedValue([{ ...favourite, recipe_count: 1, color: 7 }, { ...later, recipe_count: 0, color: 7 }]);
        service.getRecipe.mockResolvedValue(makeRecipe({ categories: [categories[2], categories[5]], groups: [favourite] }));
    });
    async function openEditor() {
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(titleInput().value).toBe('Пирог'));
        return user;
    }
    async function expectClosedWithoutSaving(listReads: number) {
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe(`/recipes/${recipeId}`));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(await screen.findByRole('article', { name: 'Пирог' })).toBeTruthy();
        expect(service.updateRecipe).not.toHaveBeenCalled();
        expect(screen.queryAllByRole('status').some(element => element.textContent === 'Успешно сохранено')).toBe(false);
        expect(service.getRecipe).toHaveBeenCalledExactlyOnceWith(recipeId);
        expect(service.listRecipes).toHaveBeenCalledTimes(listReads);
    }
    async function toggleOptions(user: User, trigger: HTMLElement, ...names: string[]) {
        await user.click(trigger);
        for (const name of names) await user.click(await screen.findByRole('option', { name }));
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    }
    it('closes without saving when nothing changed', async () => {
        const user = await openEditor();
        const listReads = service.listRecipes.mock.calls.length;
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await expectClosedWithoutSaving(listReads);
    });
    it('closes without saving on Enter when nothing changed', async () => {
        const user = await openEditor();
        const listReads = service.listRecipes.mock.calls.length;
        await user.click(titleInput());
        await user.keyboard('{Enter}');
        await expectClosedWithoutSaving(listReads);
    });
    it('closes without saving after edits that are reverted or normalize away', async () => {
        const user = await openEditor();
        const listReads = service.listRecipes.mock.calls.length;
        await user.type(titleInput(), 'x{Backspace} ');
        await user.type(descriptionInput(), ' ');
        await user.clear(quantityInput(1)); await user.type(quantityInput(1), '250');
        await fillRow(user, 2, 'Соль', '1');
        await user.clear(nameInput(2)); await user.clear(quantityInput(2));
        await user.click(screen.getByRole('button', { name: 'Добавить ссылку' }));
        await toggleOptions(user, categoryTrigger(), 'Салат', 'Салат');
        await toggleOptions(user, groupsTrigger(), 'Любимое 1/50', 'Любимое 1/50');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await expectClosedWithoutSaving(listReads);
    });
    it('closes without saving when categories are reselected in another order', async () => {
        const user = await openEditor();
        const listReads = service.listRecipes.mock.calls.length;
        await toggleOptions(user, categoryTrigger(), 'Салат', 'Салат');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await expectClosedWithoutSaving(listReads);
    });
    it('still shows validation errors for invalid input', async () => {
        const user = await openEditor();
        await user.clear(titleInput());
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        expect(await screen.findByText('Введите название блюда')).toBeTruthy();
        expect(screen.getByRole('dialog', { name: 'Редактировать блюдо' })).toBeTruthy();
        expect(service.updateRecipe).not.toHaveBeenCalled();
    });
    const changes: [string, (user: User) => Promise<void>, object][] = [
        ['title', async user => { await user.type(titleInput(), ' с яблоками'); }, { title: 'Пирог с яблоками' }],
        ['category', async user => { await toggleOptions(user, categoryTrigger(), 'Гарнир'); }, { category_ids: ['salad', 'dessert', 'side-dish'] }],
        ['ingredient quantity', async user => { await user.clear(quantityInput(1)); await user.type(quantityInput(1), '300'); },
            { ingredients: [{ id: ingredientId, quantity: 300, unit: 'гр' }] }],
        ['link', async user => { await user.type(labelInput(), '!'); }, { links: [{ url: 'https://example.test/pie', label: 'Рецепт бабушки!' }] }],
        ['group', async user => { await toggleOptions(user, groupsTrigger(), 'На потом 0/50'); }, { group_ids: [favourite.id, later.id] }]
    ];
    it.each(changes)('saves a changed %s and shows the notice', async (_name, change, expected) => {
        const user = await openEditor();
        await change(user);
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, expect.objectContaining(expected)));
        await expectListWithToast('Успешно сохранено', `/recipes/${recipeId}`);
    });
});

// Spec: docs/ui-specs/create-dish-v2-v3.md (frozen), UI-038..UI-046. jsdom has no layout, resize handle or text
// overflow rendering, so UI-042 and UI-044 are asserted as class contracts and need a browser check.
describe('create dish V2 v3 limits, counters and field types', () => {
    it.each([['390px', false], ['1280px', true]])('UI-038 cuts typed and pasted text at the static limits at %s', async (_width, wide) => {
        stubViewport(wide);
        open(); const user = userEvent.setup();
        await createDialog();
        await user.type(titleInput(), 'Я'.repeat(51));
        expect(titleInput().value).toBe('Я'.repeat(50));
        await user.click(nameInput(1));
        await user.paste('Б'.repeat(40));
        expect(nameInput(1).value).toBe('Б'.repeat(30));
        await user.click(descriptionInput());
        await user.paste('д'.repeat(1200));
        expect(descriptionInput().value).toBe('д'.repeat(1000));
        await user.click(labelInput());
        await user.paste('л'.repeat(31));
        expect(labelInput().value).toBe('л'.repeat(30));
        await user.click(urlInput());
        const longUrl = `https://example.test/${'u'.repeat(100)}`;
        await user.paste(longUrl);
        expect(urlInput().value).toBe(longUrl);
    });
    it('UI-039 shows a stored over-limit title in full, counts the excess and saves once shortened', async () => {
        const stored = 'Т'.repeat(62);
        service.getRecipe.mockResolvedValue(makeRecipe({ title: stored }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(titleInput().value).toBe(stored));
        await user.click(titleInput());
        expect(classList(within(dialog).getByText('62 / 50 символов'))).toContain('text-destructive');
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        expect(await within(dialog).findByText('Название слишком длинное.')).toBeTruthy();
        expect(titleInput().getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(titleInput());
        expect(service.updateRecipe).not.toHaveBeenCalled();
        await user.type(titleInput(), 'x');
        expect(titleInput().value).toBe(stored);
        await user.type(titleInput(), '{Backspace}'.repeat(12));
        expect(classList(within(dialog).getByText('50 / 50 символов'))).toContain('text-muted-foreground');
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({ title: 'Т'.repeat(50) })));
    });
    it('UI-040 shows the title, description and link label counters only while focused and links them', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await user.click(titleInput());
        const titleCounter = within(dialog).getByText('0 / 50 символов');
        expect(titleCounter.parentElement?.contains(within(dialog).getByText('Название блюда'))).toBe(true);
        expect(describedIds(titleInput())).toContain(titleCounter.id);
        expect(titleCounter.getAttribute('aria-live')).toBeNull();
        expect(titleCounter.getAttribute('role')).toBeNull();
        await user.type(titleInput(), 'Паста');
        expect(classList(within(dialog).getByText('5 / 50 символов'))).toContain('text-muted-foreground');
        await tabToDescription(user);
        expect(document.activeElement).toBe(descriptionInput());
        expect(shownCounters(dialog).map(counter => counter.textContent)).toEqual(['0 / 1000 символов']);
        expect(titleInput().getAttribute('aria-describedby')).toBeNull();
        const descriptionCounter = within(dialog).getByText('0 / 1000 символов');
        expect(describedIds(descriptionInput())).toContain(descriptionCounter.id);
        await user.type(urlInput(), 'https://example.test');
        expect(shownCounters(dialog)).toHaveLength(0);
        await user.click(within(dialog).getByRole('button', { name: 'Добавить ссылку' }));
        await user.click(labelInput(' 2'));
        const [labelCounter] = shownCounters(dialog);
        expect(labelCounter.textContent).toBe('0 / 30 символов');
        expect(labelInput(' 2').closest('[data-slot="recipe-link-pair"]')?.contains(labelCounter)).toBe(true);
        expect(labelCounter.parentElement?.contains(labelInput(' 2').labels?.[0] ?? null)).toBe(true);
        expect(describedIds(labelInput(' 2'))).toContain(labelCounter.id);
        expect(shownCounters(dialog)).toHaveLength(1);
        expect(labelInput(' 1').getAttribute('aria-describedby')).toBeNull();
        expect(dialog.textContent).not.toMatch(/байт/);
    });
    // Issue #54: in a browser, clicking field B while counter field A is focused fires focusout on A while
    // document.activeElement is body and runs microtasks before B receives focus. If the counter is removed from the DOM
    // then, Radix FocusScope moves focus to the dialog and the browser drops the pending focus of B. `blur()` reproduces
    // that phase: focus is on body when the counter field loses focus; focus must stay there (not on the dialog).
    it.each([
        ['title', () => titleInput()],
        ['description', () => descriptionInput()],
        ['ingredient name', () => nameInput(1)],
        ['link label', () => labelInput()],
    ])('issue #54 UI-040 UI-041 keeps the dialog from taking focus when the %s field loses focus', async (_field, field) => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await user.click(field());
        expect(document.activeElement).toBe(field());
        expect(shownCounters(dialog)).toHaveLength(1);
        const removed: Node[] = [];
        const observer = new MutationObserver(records => { for (const record of records) removed.push(...record.removedNodes); });
        observer.observe(dialog, { childList: true, subtree: true });
        act(() => { field().blur(); });
        await act(async () => { await Promise.resolve(); });
        observer.disconnect();
        expect(document.activeElement).not.toBe(dialog);
        expect(removed).toHaveLength(0);
        expect(shownCounters(dialog)).toHaveLength(0);
    });
    it('UI-041 shows the focused ingredient name counter in the Ингредиенты label row', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await fillRow(user, 1, 'Мука', '1');
        await user.click(within(dialog).getByRole('button', { name: 'Добавить ингредиент' }));
        await fillRow(user, 2, 'Томаты', '2');
        expect(shownCounters(dialog)).toHaveLength(0);
        await user.click(nameInput(2));
        const counter = within(dialog).getByText('6 / 30 символов');
        expect(counter.parentElement?.contains(within(dialog).getByText('Ингредиенты'))).toBe(true);
        expect(precedes(counter, nameInput(1))).toBe(true);
        expect(classList(counter)).toContain('text-muted-foreground');
        expect(describedIds(nameInput(2))).toContain(counter.id);
        expect(nameInput(1).getAttribute('aria-describedby')).toBeNull();
        await user.click(nameInput(1));
        expect(within(dialog).getByText('4 / 30 символов')).toBeTruthy();
        await user.click(quantityInput(2));
        expect(shownCounters(dialog)).toHaveLength(0);
        expect(nameInput(2).getAttribute('aria-describedby')).toBeNull();
    });
    it('UI-042 makes the description vertically resizable from a 118px minimum (class contract)', async () => {
        open(); await createDialog();
        const classes = classList(descriptionInput());
        expect(classes).toEqual(expect.arrayContaining(['resize-y', 'h-[118px]', 'min-h-[118px]', 'w-full']));
        expect(classes).not.toContain('resize-none');
        expect(classes).not.toContain('resize');
        expect(classes).not.toContain('field-sizing-content');
    });
    it('UI-043 always shows the Markdown helper below the description and above its error', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ description: 'Я'.repeat(1001) }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(descriptionInput().value).toHaveLength(1001));
        const helper = within(dialog).getByText('Поддерживается Markdown').closest('p')!;
        expect(describedIds(descriptionInput())).toContain(helper.id);
        expect(precedes(descriptionInput(), helper)).toBe(true);
        expect(classList(helper)).toEqual(expect.arrayContaining(['text-xs', 'text-muted-foreground']));
        expect(helper.querySelector('a')).toBe(within(dialog).getByRole('link', { name: 'Поддерживается Markdown' }));
        expect(within(dialog).getByText('Описание')).toBeTruthy();
        expect(within(dialog).queryByText('Краткое описание')).toBeNull();
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        const error = await within(dialog).findByText('Описание слишком длинное.');
        expect(precedes(helper, error)).toBe(true);
        expect(describedIds(descriptionInput())).toEqual(expect.arrayContaining([helper.id, error.id]));
        await user.click(descriptionInput());
        expect(classList(within(dialog).getByText('1001 / 1000 символов'))).toContain('text-destructive');
    });
    it('UI-044 keeps title, ingredient name, link label and URL single-line with an ellipsis until focused (class contract)', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        for (const field of [titleInput(), nameInput(1), labelInput(), urlInput()]) {
            expect(field.tagName).toBe('INPUT');
            expect(classList(field)).toEqual(expect.arrayContaining(['h-11', 'truncate', 'focus:text-clip']));
        }
        await user.type(titleInput(), 'Ж'.repeat(50));
        expect(titleInput().value).toBe('Ж'.repeat(50));
    });
    it.each([['a', ''], ['-', ''], [' ', ''], ['1,5,', '1,5'], ['1.5.', '1.5'], ['1,5.', '1,5'], ['123456', '12345']])(
        'UI-045 typing "%s" into an empty quantity gives "%s"', async (typed, expected) => {
            open(); const user = userEvent.setup();
            await createDialog();
            await user.type(quantityInput(1), typed);
            expect(quantityInput(1).value).toBe(expected);
        });
    it('UI-045 filters pasted quantity text, cuts it to 5 characters and keeps the input attributes', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        expect(quantityInput(1).getAttribute('maxlength')).toBe('5');
        expect(quantityInput(1).getAttribute('inputmode')).toBe('decimal');
        await user.click(quantityInput(1));
        await user.paste('12abc3.4.5');
        expect(quantityInput(1).value).toBe('123.4');
        await user.clear(quantityInput(1));
        await user.paste('123456');
        expect(quantityInput(1).value).toBe('12345');
        await user.clear(quantityInput(1));
        await user.paste('1,5');
        await user.paste(',7');
        expect(quantityInput(1).value).toBe('1,57');
    });
    it('UI-045 leaves the value and caret unchanged when a rejected character is typed inside the value', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await user.type(quantityInput(1), '15');
        await user.keyboard('{ArrowLeft}');
        await user.keyboard('a');
        expect(quantityInput(1).value).toBe('15');
        expect(quantityInput(1).selectionStart).toBe(1);
        await user.keyboard(',');
        expect(quantityInput(1).value).toBe('1,5');
        await user.keyboard('{Home}.');
        expect(quantityInput(1).value).toBe('1,5');
        expect(quantityInput(1).selectionStart).toBe(0);
    });
    it('UI-039 UI-045 shows a stored quantity longer than 5 characters in full and saves it by the > 0 rule only', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ ingredients: [makeIngredient({ id: ingredientId, name: 'Мука', quantity: 1234.5, unit: 'гр' })] }));
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(quantityInput(1).value).toBe('1234,5'));
        await user.type(quantityInput(1), '6');
        expect(quantityInput(1).value).toBe('1234,5');
        await user.type(titleInput(), '!'); // Issue #57: saving needs a change.
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({
            ingredients: [{ id: ingredientId, quantity: 1234.5, unit: 'гр' }]
        })));
        expect(screen.queryByText('Укажите количество больше нуля.')).toBeNull();
    });
    it('UI-039 UI-045 saves a stored over-length quantity shortened to a still over-length positive value', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ ingredients: [makeIngredient({ id: ingredientId, name: 'Мука', quantity: 1234.56, unit: 'гр' })] }));
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(quantityInput(1).value).toBe('1234,56'));
        await user.type(quantityInput(1), '{Backspace}');
        expect(quantityInput(1).value).toBe('1234,5');
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledWith(recipeId, expect.objectContaining({
            ingredients: [{ id: ingredientId, quantity: 1234.5, unit: 'гр' }]
        })));
        expect(screen.queryByText('Укажите количество больше нуля.')).toBeNull();
    });
    it('UI-046 validates a non-empty link URL on blur without moving focus and ignores an empty one', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await user.click(urlInput());
        await user.tab();
        expect(within(dialog).queryByText(urlMessage)).toBeNull();
        expect(urlInput().getAttribute('aria-invalid')).toBe('false');
        await user.type(urlInput(), 'example.com');
        expect(within(dialog).queryByText(urlMessage)).toBeNull();
        await user.tab();
        const message = within(dialog).getByText(urlMessage);
        expect(urlInput().getAttribute('aria-invalid')).toBe('true');
        expect(describedIds(urlInput())).toContain(message.id);
        expect(precedes(urlInput(), message)).toBe(true);
        expect(document.activeElement).toBe(labelInput());
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it('UI-046 re-checks the URL on every change while the message is shown and clears it on the first valid value', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await user.type(urlInput(), 'ftp://x');
        await user.tab();
        expect(within(dialog).getByText(urlMessage)).toBeTruthy();
        await user.type(urlInput(), '/y');
        expect(within(dialog).getByText(urlMessage)).toBeTruthy();
        expect(urlInput().getAttribute('aria-invalid')).toBe('true');
        await user.type(urlInput(), 'http', { initialSelectionStart: 0, initialSelectionEnd: urlInput().value.length });
        expect(urlInput().value).toBe('http');
        expect(within(dialog).getByText(urlMessage)).toBeTruthy();
        await user.type(urlInput(), '://example.com');
        expect(within(dialog).queryByText(urlMessage)).toBeNull();
        expect(urlInput().getAttribute('aria-invalid')).toBe('false');
        expect(document.activeElement).toBe(urlInput());
        expect(urlInput().value).toBe('http://example.com');
    });
});

// Issue #55 "Markdown controls are missed": architect requirements M-01..M-11 (no Figma design; GitHub's comment field
// is the visual reference). Text transformations themselves are unit-tested in markdownFormat.test.ts.
const textTab = () => screen.getByRole('tab', { name: 'Текст' });
const previewTab = () => screen.getByRole('tab', { name: 'Просмотр' });
const formatToolbar = () => screen.queryByRole('toolbar', { name: 'Форматирование' });
const formatButton = (name: string) => screen.getByRole('button', { name });
const formatButtonNames = ['Заголовок', 'Жирный', 'Курсив', 'Ссылка', 'Маркированный список', 'Нумерованный список', 'Чек-лист'];
async function typeDescription(user: User, text: string) {
    await user.click(descriptionInput());
    await user.paste(text);
}
const selection = (element: HTMLTextAreaElement) => [element.selectionStart, element.selectionEnd];

function frameLooksDisabled() {
    const selectors = classList(descriptionFrame() as Element).flatMap(name => /^has-\[(.+)\]:opacity-50$/.exec(name)?.[1] ?? []);
    expect(selectors).not.toEqual([]);
    return selectors.some(selector => (descriptionFrame() as Element).matches(`:has(*:is(${selector.replaceAll('_', ' ')}))`));
}

describe('issue #55 Markdown controls', () => {
    it('M-01 M-11 starts on the Текст tab and keeps the text when switching to Просмотр and back', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        expect(screen.getByRole('tablist').contains(textTab())).toBe(true);
        expect(textTab().getAttribute('aria-selected')).toBe('true');
        expect(previewTab().getAttribute('aria-selected')).toBe('false');
        const panel = screen.getByRole('tabpanel');
        expect(panel.contains(descriptionInput())).toBe(true);
        expect(panel.getAttribute('aria-labelledby')).toBe(textTab().id);
        await typeDescription(user, 'Паста **с томатами**');
        await user.click(previewTab());
        expect(previewTab().getAttribute('aria-selected')).toBe('true');
        expect(screen.queryByRole('textbox', { name: 'Описание' })).toBeNull();
        await user.click(textTab());
        expect(descriptionInput().value).toBe('Паста **с томатами**');
        expect(descriptionInput().id).toBe('recipe-description');
        expect(describedIds(descriptionInput())).toContain(markdownHelper().id);
        expect(descriptionInput().getAttribute('aria-invalid')).toBe('false');
    });
    it('M-02 previews the current description with the detail Markdown renderer inside a scrolling panel', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, '### Шаги\n**Жирный** [сайт](javascript:alert(1)) и [ссылка](https://example.test)');
        await user.click(previewTab());
        const panel = screen.getByRole('tabpanel');
        expect(panel.getAttribute('aria-labelledby')).toBe(previewTab().id);
        expect(panel.querySelector('[data-slot="recipe-markdown"]')).not.toBeNull();
        expect(within(panel).getByText('Жирный').tagName).toBe('STRONG');
        expect(within(panel).getByText('Шаги').tagName).toBe('P');
        expect(within(panel).queryByRole('heading')).toBeNull();
        expect(within(panel).getByText('сайт').closest('a')).toBeNull();
        expect(within(panel).getByRole('link', { name: 'ссылка' }).getAttribute('href')).toBe('https://example.test');
        expect(classList(panel)).toEqual(expect.arrayContaining(['min-h-[118px]', 'overflow-y-auto']));
        expect(within(panel).queryByText('Нечего показывать')).toBeNull();
    });
    it.each([['empty', ''], ['whitespace-only', '  \n  ']])('M-02 shows a muted placeholder for an %s description', async (_name, text) => {
        open(); const user = userEvent.setup();
        await createDialog();
        if (text) await typeDescription(user, text);
        await user.click(previewTab());
        const empty = within(screen.getByRole('tabpanel')).getByText('Нечего показывать');
        expect(classList(empty)).toContain('text-muted-foreground');
    });
    // Review item U1: the textarea unmounts while focused; its counter must not stay on the preview (UI-040).
    it('M-01 UI-040 hides the description counter when Просмотр is clicked from the focused textarea', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await typeDescription(user, 'Соль');
        expect(within(dialog).getByText('4 / 1000 символов')).toBeTruthy();
        await user.click(previewTab());
        expect(previewTab().getAttribute('aria-selected')).toBe('true');
        expect(shownCounters(dialog)).toHaveLength(0);
        await user.click(textTab());
        expect(shownCounters(dialog)).toHaveLength(0);
    });
    it('M-01 UI-040 hides the counter when only mousedown reaches the tab (browser commit order)', async () => {
        // In a browser React commits the mousedown tab switch before the default focus change. Radix's trigger focuses
        // itself inside its mousedown handler, so the textarea still blurs before it is removed. fireEvent (inside act)
        // dispatches mousedown without user-event's own focus step, so this guards that order.
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await typeDescription(user, 'Соль');
        expect(document.activeElement).toBe(descriptionInput());
        expect(within(dialog).getByText('4 / 1000 символов')).toBeTruthy();
        fireEvent.mouseDown(previewTab());
        expect(document.activeElement).toBe(previewTab());
        expect(previewTab().getAttribute('aria-selected')).toBe('true');
        expect(shownCounters(dialog)).toHaveLength(0);
    });
    it('M-03 M-11 shows the labelled formatting toolbar in order only on the Текст tab', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        const toolbar = formatToolbar();
        expect(toolbar?.getAttribute('aria-controls')).toBe(descriptionInput().id);
        const buttons = within(toolbar as HTMLElement).getAllByRole('button');
        expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual(formatButtonNames);
        for (const button of buttons) {
            expect(button.getAttribute('type')).toBe('button');
            expect(button.getAttribute('title')).toBe(button.getAttribute('aria-label'));
            expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        }
        const separator = within(toolbar as HTMLElement).getByRole('separator', { hidden: true });
        expect(precedes(formatButton('Ссылка'), separator)).toBe(true);
        expect(precedes(separator, formatButton('Маркированный список'))).toBe(true);
        expect(precedes(screen.getByRole('tablist'), toolbar as HTMLElement)).toBe(true);
        expect(precedes(toolbar as HTMLElement, descriptionInput())).toBe(true);
        await user.click(previewTab());
        expect(formatToolbar()).toBeNull();
        await user.click(textTab());
        expect(formatToolbar()).not.toBeNull();
    });
    it('M-04 M-05 formats the selection like typing: value, selection, focus and counter', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, 'Паста с томатами');
        descriptionInput().setSelectionRange(6, 16);
        await user.click(formatButton('Жирный'));
        expect(descriptionInput().value).toBe('Паста **с томатами**');
        expect(selection(descriptionInput())).toEqual([8, 18]);
        expect(document.activeElement).toBe(descriptionInput());
        expect(screen.getByText('20 / 1000 символов')).toBeTruthy();
        await user.click(formatButton('Ссылка'));
        expect(descriptionInput().value).toBe('Паста **[с томатами](url)**');
        expect(selection(descriptionInput())).toEqual([21, 24]);
        descriptionInput().setSelectionRange(0, 0);
        await user.click(formatButton('Нумерованный список'));
        expect(descriptionInput().value).toBe('1. Паста **[с томатами](url)**');
        expect(selection(descriptionInput())).toEqual([3, 3]);
    });
    // Review finding R1: the textarea normalizes a stored CRLF to LF, so its selection offsets are LF-based.
    it('M-04 formats the second line of a stored CRLF description at the selected text', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ description: 'Мука\r\nСоль' }));
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await waitFor(() => expect(descriptionInput().value).toBe('Мука\nСоль'));
        await user.click(descriptionInput());
        descriptionInput().setSelectionRange(5, 9);
        await user.click(formatButton('Жирный'));
        expect(descriptionInput().value).toBe('Мука\n**Соль**');
        expect(selection(descriptionInput())).toEqual([7, 11]);
    });
    it('M-05 clears the description error through a toolbar edit', async () => {
        const stored = `**${'Я'.repeat(999)}**`;
        service.getRecipe.mockResolvedValue(makeRecipe({ description: stored }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(descriptionInput().value).toBe(stored));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await within(dialog).findByText('Описание слишком длинное.');
        await user.click(descriptionInput());
        descriptionInput().setSelectionRange(0, stored.length);
        await user.click(formatButton('Жирный'));
        expect(descriptionInput().value).toBe('Я'.repeat(999));
        expect(within(dialog).queryByText('Описание слишком длинное.')).toBeNull();
        expect(descriptionInput().getAttribute('aria-invalid')).toBe('false');
    });
    it('M-05 leaves a full description unchanged when an action would exceed the limit', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, 'д'.repeat(1000));
        descriptionInput().setSelectionRange(10, 20);
        await user.click(formatButton('Курсив'));
        expect(descriptionInput().value).toBe('д'.repeat(1000));
        expect(selection(descriptionInput())).toEqual([10, 20]);
        expect(document.activeElement).toBe(descriptionInput());
    });
    it('M-06 toolbar buttons keep the textarea focus and selection on pointer down', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, 'мука');
        descriptionInput().setSelectionRange(0, 4);
        for (const name of formatButtonNames) expect(fireEvent.mouseDown(formatButton(name))).toBe(false);
        expect(document.activeElement).toBe(descriptionInput());
        expect(selection(descriptionInput())).toEqual([0, 4]);
    });
    it('M-06 a keyboard user reaches the toolbar and formats the last textarea selection', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, 'Мука\nСоль');
        descriptionInput().setSelectionRange(0, 9);
        await user.tab({ shift: true });
        expect(document.activeElement).toBe(formatButton('Заголовок'));
        await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}');
        expect(document.activeElement).toBe(formatButton('Маркированный список'));
        await user.keyboard('{Enter}');
        expect(descriptionInput().value).toBe('- Мука\n- Соль');
        expect(document.activeElement).toBe(descriptionInput());
        expect(selection(descriptionInput())).toEqual([0, 13]);
        await user.tab({ shift: true });
        await user.keyboard(' ');
        expect(descriptionInput().value).toBe('Мука\nСоль');
    });
    it('M-11 corrected UI-029 tab order: photo, title, Текст tab, toolbar, textarea, groups (recipe-groups UI-065), category', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await waitFor(() => expect(document.activeElement).toBe(dialog));
        await user.tab(); expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Выбрать фото' }));
        await user.tab(); expect(document.activeElement).toBe(titleInput());
        await user.tab(); expect(document.activeElement).toBe(textTab());
        await user.tab(); expect(formatToolbar()?.contains(document.activeElement)).toBe(true);
        await user.tab(); expect(document.activeElement).toBe(descriptionInput());
        await user.tab(); expect(document.activeElement).toBe(markdownGuideLink());
        await user.tab(); expect(document.activeElement).toBe(groupsTrigger());
        await user.tab(); expect(document.activeElement).toBe(categoryTrigger());
        textTab().focus();
        await user.keyboard('{ArrowRight}');
        expect(document.activeElement).toBe(previewTab());
        expect(previewTab().getAttribute('aria-selected')).toBe('true');
    });
    it('M-07 switches from Просмотр to Текст and focuses the textarea when saving finds a description error', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ description: 'Я'.repeat(1001) }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(descriptionInput().value).toHaveLength(1001));
        await user.click(previewTab());
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(document.activeElement).toBe(descriptionInput()));
        expect(textTab().getAttribute('aria-selected')).toBe('true');
        expect(descriptionInput().getAttribute('aria-invalid')).toBe('true');
        expect(descriptionFrame()?.getAttribute('data-invalid')).toBe('true');
        expect(service.updateRecipe).not.toHaveBeenCalled();
        // A repeated save from Просмотр with the error still present switches back again.
        await user.click(previewTab());
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(document.activeElement).toBe(descriptionInput()));
    });
    it('M-08 disables the tabs and toolbar buttons while saving', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>>();
        service.createRecipe.mockReturnValueOnce(pending.promise);
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await fillRequired(user);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await within(dialog).findByRole('button', { name: 'Сохранение…' });
        for (const control of [textTab(), previewTab(), ...formatButtonNames.map(formatButton)]) expect(control.matches(':disabled')).toBe(true);
        await act(async () => pending.resolve(makeRecipe()));
        await expectListWithToast('Успешно создано');
    });
    // M-13: jsdom computes no Tailwind styles, so the frame's `has-[…]:opacity-50` selectors are evaluated against the
    // real DOM with Element.matches: the frame dims exactly when one of them matches (Tailwind writes `_` for spaces).
    it('M-13 M-09 dims the frame for a disabled textarea but not for disabled task checkboxes in the preview', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>>();
        service.createRecipe.mockReturnValueOnce(pending.promise);
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await fillRequired(user);
        await typeDescription(user, '- [ ] мука\n- [x] соль');
        await user.click(previewTab());
        expect(within(screen.getByRole('tabpanel')).getAllByRole('checkbox')).toHaveLength(2);
        expect(frameLooksDisabled()).toBe(false);
        await user.click(textTab());
        expect(frameLooksDisabled()).toBe(false);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await within(dialog).findByRole('button', { name: 'Сохранение…' });
        expect(descriptionInput().matches(':disabled')).toBe(true);
        expect(frameLooksDisabled()).toBe(true);
        await act(async () => pending.resolve(makeRecipe()));
        await expectListWithToast('Успешно создано');
    });
    it('M-13 M-08 dims the frame while saving with Просмотр open, where the textarea is not rendered', async () => {
        const pending = deferred<ReturnType<typeof makeRecipe>>();
        service.createRecipe.mockReturnValueOnce(pending.promise);
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await fillRequired(user);
        await typeDescription(user, '- [ ] мука');
        await user.click(previewTab());
        expect(frameLooksDisabled()).toBe(false);
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await within(dialog).findByRole('button', { name: 'Сохранение…' });
        expect(previewTab().getAttribute('aria-selected')).toBe('true');
        expect(screen.queryByRole('textbox', { name: 'Описание' })).toBeNull();
        expect(frameLooksDisabled()).toBe(true);
        await act(async () => pending.resolve(makeRecipe()));
        await expectListWithToast('Успешно создано');
    });
    it('M-15 keeps the preview task checkboxes disabled and stores no ticks', async () => {
        localStorage.clear();
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, '- [ ] мука\n- [x] соль');
        await user.click(previewTab());
        const checkboxes = within(screen.getByRole('tabpanel')).getAllByRole<HTMLInputElement>('checkbox');
        expect(checkboxes.map(checkbox => [checkbox.disabled, checkbox.checked])).toEqual([[true, false], [true, true]]);
        expect(localStorage.length).toBe(0);
    });
    it('M-09 M-10 frames tabs, toolbar and textarea in one field and scrolls the toolbar on narrow screens (class contract)', async () => {
        open(); await createDialog();
        const frame = descriptionFrame() as HTMLElement;
        expect(frame.contains(formatToolbar())).toBe(true);
        expect(frame.contains(descriptionInput())).toBe(true);
        expectDescriptionStates();
        const header = screen.getByRole('tablist').parentElement as HTMLElement;
        expect(header.contains(formatToolbar())).toBe(true);
        expect(classList(header)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'sm:flex-row', 'sm:flex-wrap', 'sm:justify-between']));
        const toolbar = formatToolbar() as HTMLElement;
        expect(classList(toolbar)).toEqual(expect.arrayContaining(['flex', 'overflow-x-auto']));
        expect(classList(toolbar)).not.toContain('flex-wrap');
        for (const control of [textTab(), previewTab(), ...formatButtonNames.map(formatButton)]) {
            expect(classList(control).some(name => ['size-8', 'h-8'].includes(name))).toBe(true);
        }
        expect(markdownHelper().parentElement?.contains(frame)).toBe(true);
        expect(precedes(frame, markdownHelper())).toBe(true);
    });
});

// M-12 (owner-approved native undo): toolbar results go through document.execCommand so the browser records them in
// its undo stack. jsdom has neither execCommand nor an undo stack, so a fake applies the edit to the focused element
// and dispatches the native input event, as a browser does; the undo stack itself is checked manually.
// 'truncate' applies only what fits the textarea maxlength and still reports success, as Chromium does for insertText.
type ExecOutcome = 'apply' | 'truncate' | 'refuse' | 'throw';
function stubExecCommand(outcome: ExecOutcome) {
    const calls: { command: string; value: string; range: number[] }[] = [];
    const execCommand = vi.fn((command: string, _showUi?: boolean, value = '') => {
        if (outcome === 'throw') throw new Error('unsupported');
        if (outcome === 'refuse') return false;
        const element = document.activeElement as HTMLTextAreaElement;
        calls.push({ command, value, range: [element.selectionStart, element.selectionEnd] });
        const room = element.maxLength - (element.value.length - (element.selectionEnd - element.selectionStart));
        const inserted = command === 'delete' ? '' : outcome === 'truncate' ? value.slice(0, Math.max(0, room)) : value;
        element.setRangeText(inserted, element.selectionStart, element.selectionEnd, 'end');
        element.dispatchEvent(new InputEvent('input', { bubbles: true }));
        return true;
    });
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true, writable: true });
    return { execCommand, calls };
}

describe('issue #55 M-12 native undo for toolbar edits', () => {
    afterEach(() => { Reflect.deleteProperty(document, 'execCommand'); });

    it('M-12 M-04 applies a toolbar result as one insertText over the smallest changed range', async () => {
        const { execCommand, calls } = stubExecCommand('apply');
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, 'Паста с томатами');
        descriptionInput().setSelectionRange(6, 16);
        await user.click(formatButton('Жирный'));
        expect(execCommand).toHaveBeenCalledTimes(1);
        expect(calls).toEqual([{ command: 'insertText', value: '**с томатами**', range: [6, 16] }]);
        expect(descriptionInput().value).toBe('Паста **с томатами**');
        expect(selection(descriptionInput())).toEqual([8, 18]);
        expect(document.activeElement).toBe(descriptionInput());
        expect(screen.getByText('20 / 1000 символов')).toBeTruthy();
    });
    it('M-12 removes text with the delete command when the change is a pure deletion', async () => {
        const { calls } = stubExecCommand('apply');
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, '- соль');
        await user.click(formatButton('Маркированный список'));
        expect(calls).toEqual([{ command: 'delete', value: '', range: [0, 2] }]);
        expect(descriptionInput().value).toBe('соль');
        expect(selection(descriptionInput())).toEqual([4, 4]);
        expect(screen.getByText('4 / 1000 символов')).toBeTruthy();
    });
    it('M-12 M-05 clears the description error through the native input event', async () => {
        const { execCommand } = stubExecCommand('apply');
        const stored = `**${'Я'.repeat(999)}**`;
        service.getRecipe.mockResolvedValue(makeRecipe({ description: stored }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(descriptionInput().value).toBe(stored));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await within(dialog).findByText('Описание слишком длинное.');
        await user.click(descriptionInput());
        descriptionInput().setSelectionRange(0, stored.length);
        await user.click(formatButton('Жирный'));
        expect(execCommand).toHaveBeenCalledTimes(1);
        expect(descriptionInput().value).toBe('Я'.repeat(999));
        expect(within(dialog).queryByText('Описание слишком длинное.')).toBeNull();
        expect(descriptionInput().getAttribute('aria-invalid')).toBe('false');
    });
    it.each(['refuse', 'throw'] as const)('M-12 falls back to the controlled value when execCommand does not apply (%s)', async outcome => {
        const { execCommand } = stubExecCommand(outcome);
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, 'Паста с томатами');
        descriptionInput().setSelectionRange(6, 16);
        await user.click(formatButton('Жирный'));
        expect(execCommand).toHaveBeenCalledTimes(1);
        expect(descriptionInput().value).toBe('Паста **с томатами**');
        expect(selection(descriptionInput())).toEqual([8, 18]);
        expect(document.activeElement).toBe(descriptionInput());
        expect(screen.getByText('20 / 1000 символов')).toBeTruthy();
    });
    it('M-12 M-05 falls back to the expected value when the browser trims the insert to the maxlength', async () => {
        const { calls } = stubExecCommand('truncate');
        const inner = 'Я'.repeat(1005);
        const stored = `x**${inner}**`;
        service.getRecipe.mockResolvedValue(makeRecipe({ description: stored }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await waitFor(() => expect(descriptionInput().value).toBe(stored));
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await within(dialog).findByText('Описание слишком длинное.');
        await user.click(descriptionInput());
        descriptionInput().setSelectionRange(3, 3 + inner.length);
        await user.click(formatButton('Жирный'));
        // The unwrap shortens 1010 to 1006 characters, so it is allowed, but only 999 characters fit the maxlength.
        expect(calls).toEqual([{ command: 'insertText', value: inner, range: [1, 1010] }]);
        expect(descriptionInput().value).toBe(`x${inner}`);
        expect(selection(descriptionInput())).toEqual([1, 1006]);
        expect(within(dialog).getByText('1006 / 1000 символов')).toBeTruthy();
        expect(within(dialog).queryByText('Описание слишком длинное.')).toBeNull();
        expect(descriptionInput().getAttribute('aria-invalid')).toBe('false');
    });
    it('M-12 M-05 does not call execCommand for an action blocked by the limit', async () => {
        const { execCommand } = stubExecCommand('apply');
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, 'д'.repeat(1000));
        descriptionInput().setSelectionRange(10, 20);
        await user.click(formatButton('Курсив'));
        expect(execCommand).not.toHaveBeenCalled();
        expect(descriptionInput().value).toBe('д'.repeat(1000));
        expect(selection(descriptionInput())).toEqual([10, 20]);
    });
});

// M-14: Enter in a list item continues the list (the cases themselves are unit-tested in markdownFormat.test.ts). user-event
// inserts a newline for an Enter keydown that is not prevented, as a browser does, so a plain newline proves the default.
describe('issue #55 M-14 Enter continues lists', () => {
    afterEach(() => { Reflect.deleteProperty(document, 'execCommand'); });

    it('M-14 M-05 continues a list item, then leaves the list on the empty item, through the typing path', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await typeDescription(user, '- мука');
        await user.keyboard('{Enter}');
        expect(descriptionInput().value).toBe('- мука\n- ');
        expect(selection(descriptionInput())).toEqual([9, 9]);
        expect(within(dialog).getByText('9 / 1000 символов')).toBeTruthy();
        await user.keyboard('{Enter}');
        expect(descriptionInput().value).toBe('- мука\n');
        expect(selection(descriptionInput())).toEqual([7, 7]);
        await user.keyboard('Шаги');
        expect(descriptionInput().value).toBe('- мука\nШаги');
    });
    it('M-14 continues a numbered item in the middle of the text and moves the rest of the line', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, '1. мука соль\nШаги');
        descriptionInput().setSelectionRange(7, 7);
        await user.keyboard('{Enter}');
        expect(descriptionInput().value).toBe('1. мука\n2.  соль\nШаги');
        expect(selection(descriptionInput())).toEqual([11, 11]);
    });
    it('M-14 keeps the default newline for Shift+Enter and outside lists', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, '- мука');
        await user.keyboard('{Shift>}{Enter}{/Shift}');
        expect(descriptionInput().value).toBe('- мука\n');
        await user.keyboard('Шаги{Enter}');
        expect(descriptionInput().value).toBe('- мука\nШаги\n');
    });
    it.each([['Control', { ctrlKey: true }], ['Alt', { altKey: true }], ['Meta', { metaKey: true }]])('M-14 does not continue the list for %s+Enter', async (_name, init) => {
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, '- мука');
        expect(fireEvent.keyDown(descriptionInput(), { key: 'Enter', ...init })).toBe(true);
        expect(descriptionInput().value).toBe('- мука');
    });
    it.each([['isComposing', { isComposing: true }], ['keyCode 229', { keyCode: 229 }]])('M-14 does not intercept Enter during IME composition (%s)', async (_name, init) => {
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, '- мука');
        expect(fireEvent.keyDown(descriptionInput(), { key: 'Enter', ...init })).toBe(true);
        expect(descriptionInput().value).toBe('- мука');
    });
    it('M-14 M-12 applies the new item and the marker removal as native edits', async () => {
        const { calls } = stubExecCommand('apply');
        open(); const user = userEvent.setup();
        await createDialog();
        await typeDescription(user, '- [x] мука');
        await user.keyboard('{Enter}');
        expect(descriptionInput().value).toBe('- [x] мука\n- [ ] ');
        expect(selection(descriptionInput())).toEqual([17, 17]);
        await user.keyboard('{Enter}');
        expect(descriptionInput().value).toBe('- [x] мука\n');
        expect(selection(descriptionInput())).toEqual([11, 11]);
        expect(calls).toEqual([
            { command: 'insertText', value: '\n- [ ] ', range: [10, 10] },
            { command: 'delete', value: '', range: [11, 17] }
        ]);
        expect(screen.getByText('11 / 1000 символов')).toBeTruthy();
    });
});

// ADR 0015 owner decision 5 and "Flows": a minimal photo field (choose, replace, remove) without a UI specification.
describe('recipe photo field', () => {
    const storedPaths = { image_thumb_path: `${recipeId}/u/thumb.webp`, image_full_path: `${recipeId}/u/full.webp` };
    const storedUrl = 'https://storage.test/signed/thumb.webp?token=1';
    const photoInput = () => document.querySelector<HTMLInputElement>('input[type="file"]');
    const preview = () => screen.queryByRole('img', { name: 'Фото блюда' });
    const photoFile = (name = 'pie.jpg') => new File(['jpeg'], name, { type: 'image/jpeg' });
    const createUrl = vi.fn<(file: Blob) => string>();
    const revokeUrl = vi.fn<(url: string) => void>();
    async function choosePhoto(user: User, file: File) {
        const input = photoInput();
        if (!input) throw new Error('No photo input');
        await user.upload(input, file);
    }
    beforeEach(() => {
        let count = 0;
        createUrl.mockReset().mockImplementation(() => `blob:preview-${++count}`);
        revokeUrl.mockReset();
        Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl });
    });
    afterEach(() => { Reflect.deleteProperty(URL, 'createObjectURL'); Reflect.deleteProperty(URL, 'revokeObjectURL'); });

    it('offers to choose a photo with the accepted image types and no preview on create', async () => {
        open();
        const dialog = await createDialog();
        expect(within(dialog).getByText('Фото')).toBeTruthy();
        expect(within(dialog).getByRole('button', { name: 'Выбрать фото' })).toBeTruthy();
        expect(within(dialog).queryByRole('button', { name: 'Удалить фото' })).toBeNull();
        expect(photoInput()?.accept).toBe('image/jpeg,image/png,image/webp');
        expect(preview()).toBeNull();
    });
    // Owner, 2026-12-10: the photo field opens the form, before the title, and its content is centered.
    it('ADR 0017 places the centered photo field first, before the title, with the initial focus on the dialog container', async () => {
        open();
        const dialog = await createDialog();
        const field = within(dialog).getByRole('group', { name: 'Фото' });
        expect(precedes(field, titleInput())).toBe(true);
        // The preview, the buttons and the error share one centered column; the "Фото" heading stays aligned with the other labels.
        const column = within(field).getByRole('button', { name: 'Выбрать фото' }).closest('.items-center');
        expect(column && field.contains(column)).toBe(true);
        await waitFor(() => expect(document.activeElement).toBe(dialog));
    });
    it('previews a chosen file and creates the recipe with a replace change', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        const file = photoFile();
        await choosePhoto(user, file);
        expect(preview()?.getAttribute('src')).toBe('blob:preview-1');
        expect(screen.getByRole('button', { name: 'Заменить фото' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Удалить фото' })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: 'Паста с томатами' }), { kind: 'replace', file }));
    });
    it('revokes the previous preview when another file is chosen and on close', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await choosePhoto(user, photoFile('first.jpg'));
        await choosePhoto(user, photoFile('second.jpg'));
        expect(revokeUrl).toHaveBeenCalledExactlyOnceWith('blob:preview-1');
        expect(preview()?.getAttribute('src')).toBe('blob:preview-2');
        await user.click(screen.getByRole('button', { name: 'Отмена' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(revokeUrl).toHaveBeenLastCalledWith('blob:preview-2');
    });
    it('clears a chosen file with "Удалить фото" and creates without a photo change', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await choosePhoto(user, photoFile());
        await user.click(screen.getByRole('button', { name: 'Удалить фото' }));
        expect(preview()).toBeNull();
        expect(revokeUrl).toHaveBeenCalledExactlyOnceWith('blob:preview-1');
        expect(screen.getByRole('button', { name: 'Выбрать фото' })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledTimes(1));
        expect(service.createRecipe.mock.calls[0]).toHaveLength(1);
    });
    it('shows the stored thumbnail on edit and keeps it by default', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ ...storedPaths, thumb_url: storedUrl }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        expect(within(dialog).getByRole('img', { name: 'Фото блюда' }).getAttribute('src')).toBe(storedUrl);
        expect(within(dialog).getByRole('button', { name: 'Заменить фото' })).toBeTruthy();
        await user.type(titleInput(), '!'); // Issue #57: saving needs a change.
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledTimes(1));
        expect(service.updateRecipe.mock.calls[0]).toHaveLength(2);
    });
    it('hides a stored thumbnail that fails to load and keeps the photo actions', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ ...storedPaths, thumb_url: storedUrl }));
        open(editPath);
        const dialog = await editDialog();
        fireEvent.error(within(dialog).getByRole('img', { name: 'Фото блюда' }));
        expect(within(dialog).queryByRole('img', { name: 'Фото блюда' })).toBeNull();
        expect(within(dialog).getByRole('button', { name: 'Заменить фото' })).toBeTruthy();
        expect(within(dialog).getByRole('button', { name: 'Удалить фото' })).toBeTruthy();
    });
    it('marks a stored photo for removal and saves a remove change', async () => {
        service.getRecipe.mockResolvedValue(makeRecipe({ ...storedPaths, thumb_url: storedUrl }));
        open(editPath); const user = userEvent.setup();
        const dialog = await editDialog();
        await user.click(within(dialog).getByRole('button', { name: 'Удалить фото' }));
        expect(within(dialog).queryByRole('img', { name: 'Фото блюда' })).toBeNull();
        expect(within(dialog).getByRole('button', { name: 'Выбрать фото' })).toBeTruthy();
        expect(within(dialog).queryByRole('button', { name: 'Удалить фото' })).toBeNull();
        await user.click(within(dialog).getByRole('button', { name: 'Сохранить' }));
        await waitFor(() => expect(service.updateRecipe).toHaveBeenCalledExactlyOnceWith(recipeId, expect.objectContaining({ title: 'Пирог' }), { kind: 'remove' }));
    });
    it('shows a rejected photo next to the field and keeps the form open with its input', async () => {
        service.createRecipe.mockRejectedValue(new RecipeImageValidationError('type'));
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await choosePhoto(user, photoFile());
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        const message = await screen.findByText('Выберите фото в формате JPEG, PNG или WebP.');
        const chooser = screen.getByRole('button', { name: 'Заменить фото' });
        expect(chooser.getAttribute('aria-describedby')).toBe(message.id);
        expect(screen.getByRole('dialog', { name: 'Создать блюдо' })).toBeTruthy();
        expect(titleInput().value).toBe('Паста с томатами');
        expect(titleInput().disabled).toBe(false);
        expect(screen.getByRole('button', { name: 'Создать' }).getAttribute('aria-disabled')).toBeNull();
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        expect(screen.queryByRole('alert')?.textContent ?? '').not.toContain('Не удалось сохранить рецепт');
    });
    it('closes a created recipe whose photo failed and tells that the photo was not saved', async () => {
        service.createRecipe.mockRejectedValue(new MockRecipePhotoSaveError(recipeId, new Error('private storage')));
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await choosePhoto(user, photoFile());
        await user.click(screen.getByRole('button', { name: 'Создать' }));
        await expectListWithToast('Рецепт сохранён, но фото не загружено');
        expectInfoToast('Рецепт сохранён, но фото не загружено');
        expect(document.body.textContent).not.toContain('Успешно создано');
        expect(document.body.textContent).not.toContain('private storage');
        await waitFor(() => expect(service.listRecipesByCreator).toHaveBeenCalledTimes(1));
        expect(service.createRecipe).toHaveBeenCalledTimes(1);
    });
    it('returns an edited recipe whose photo failed to its page with the photo notice', async () => {
        service.updateRecipe.mockRejectedValue(new MockRecipePhotoSaveError(recipeId, new Error('private storage')));
        open(editPath); const user = userEvent.setup();
        await editDialog();
        await choosePhoto(user, photoFile());
        await user.click(screen.getByRole('button', { name: 'Сохранить' }));
        await expectListWithToast('Рецепт сохранён, но фото не загружено', `/recipes/${recipeId}`);
        expectInfoToast('Рецепт сохранён, но фото не загружено');
        await waitFor(() => expect(service.getRecipe).toHaveBeenCalledTimes(2));
    });
});

// Specs: docs/ui-specs/create-dish-v2-v4.md (UI-051..UI-063, «Создать и опубликовать») and create-dish-v2-v5.md
// (UI-064..UI-074, the trash button replacing «Отмена» in create mode), both frozen, issue #75. jsdom has no layout,
// :hover, :active or computed theme, so geometry and state colours are asserted as class contracts; pixels, the 320px
// row (UI-073) and dark theme need a browser check.
describe('create dish V2 v4 v5 create action bar', () => {
    const publishName = 'Создать и опубликовать';
    const publishButton = () => screen.getByRole<HTMLButtonElement>('button', { name: publishName });
    const trashButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Отмена' });
    const submitButton = () => screen.getByRole<HTMLButtonElement>('button', { name: /^(Создать|Сохранение…)$/ });
    const svgClasses = (button: Element) => button.querySelector('svg')?.getAttribute('class')?.split(/\s+/) ?? [];
    const iconOf = (button: Element) => svgClasses(button).find(name => name.startsWith('lucide-') && name !== 'lucide-icon');
    const publishedFlag = (call: unknown[]) => (call[2] as { publish?: boolean } | undefined)?.publish ?? false;

    it('UI-051 UI-053 UI-057 UI-064 UI-066 UI-070 shows the icon-only globe and trash buttons in the create dialog', async () => {
        open();
        const dialog = await createDialog();
        const globe = publishButton();
        expect(globe.getAttribute('title')).toBe(publishName);
        expect(globe.textContent).toBe('');
        expect(globe.querySelectorAll('svg')).toHaveLength(1);
        expect(iconOf(globe)).toBe('lucide-globe');
        expect(globe.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        const trash = trashButton();
        expect(trash.getAttribute('title')).toBe('Отмена');
        expect(trash.getAttribute('type')).toBe('button');
        expect(trash.textContent).toBe('');
        expect(trash.querySelectorAll('svg')).toHaveLength(1);
        expect(svgClasses(trash)).toContain('lucide-trash-2');
        expect(trash.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        for (const button of [globe, trash]) {
            expect(button.getAttribute('data-size')).toBe('icon');
            expect(classList(button)).toEqual(expect.arrayContaining(['size-11', 'rounded-(--radius-control)']));
            expect(classList(button)).toContain('[&_svg]:size-5');
        }
        expect(within(dialog).queryByText('Отмена')).toBeNull();
    });
    it('UI-051 UI-064 keeps the edit action bar as «Отмена» + «Сохранить» without the globe or a trash icon', async () => {
        open(editPath);
        const dialog = await editDialog();
        const cancel = within(dialog).getByRole('button', { name: 'Отмена' });
        expect(cancel.textContent).toBe('Отмена');
        expect(cancel.querySelector('svg')).toBeNull();
        expect(within(dialog).queryByRole('button', { name: publishName })).toBeNull();
        expect(within(dialog).getByRole('button', { name: 'Сохранить' })).toBeTruthy();
    });
    it('UI-052 UI-065 places the trash at the left and the globe 12px before «Создать» on the right, in one row', async () => {
        open();
        await createDialog();
        const row = trashButton().parentElement as HTMLElement;
        expect(classList(row)).toEqual(expect.arrayContaining(['flex', 'items-center', 'justify-between', 'gap-3']));
        expect(row.firstElementChild).toBe(trashButton());
        const pair = publishButton().parentElement as HTMLElement;
        expect(pair.parentElement).toBe(row);
        expect(submitButton().parentElement).toBe(pair);
        expect(classList(pair)).toEqual(expect.arrayContaining(['flex', 'items-center', 'gap-3']));
        expect(precedes(publishButton(), submitButton())).toBe(true);
        expect(classList(row)).not.toContain('flex-wrap');
    });
    it('UI-054 UI-055 UI-056 UI-063 styles the globe with tokens: primary icon, active-item hover and press, global focus, 60% disabled', async () => {
        open();
        await createDialog();
        const globe = classList(publishButton());
        expect(publishButton().getAttribute('data-variant')).toBe('ghost');
        expect(globe).toEqual(expect.arrayContaining(['text-primary', 'hover:text-primary', 'hover:bg-sidebar-active-item',
            'active:bg-sidebar-active-item', 'active:border-primary', 'aria-disabled:opacity-60', 'focus-visible:outline-solid', 'focus-visible:ring-0']));
        expect(globe).not.toContain('hover:bg-muted');
        expect(globe).not.toContain('hover:text-foreground');
        expect(globe.some(name => /#|\[rgb|-(red|green|gray|zinc)-\d/.test(name))).toBe(false);
    });
    it('UI-067 UI-068 UI-069 UI-074 styles the trash with tokens: destructive icon, background hover, active-item press, global focus, 60% disabled', async () => {
        open();
        await createDialog();
        const trash = classList(trashButton());
        expect(trash).toEqual(expect.arrayContaining(['text-destructive', 'hover:text-destructive', 'hover:bg-background',
            'active:bg-sidebar-active-item', 'disabled:opacity-60', 'focus-visible:outline-solid', 'focus-visible:ring-0']));
        expect(trash).not.toContain('hover:bg-muted');
        expect(trash).not.toContain('hover:text-foreground');
        expect(trashButton().getAttribute('data-variant')).not.toBe('destructive-ghost');
        expect(trash.some(name => /#|\[rgb|-(red|green|gray|zinc)-\d/.test(name))).toBe(false);
    });
    it('UI-058 creates the recipe published with the globe, once', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await user.click(publishButton());
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledTimes(1));
        expect(service.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ title: 'Паста с томатами' }), undefined, { publish: true });
    });
    it('UI-058 creates the recipe unpublished with «Создать»', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await user.click(submitButton());
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledTimes(1));
        expect(publishedFlag(service.createRecipe.mock.calls[0])).toBe(false);
    });
    it('UI-059 submits as «Создать» (unpublished) on Enter in the title', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        titleInput().focus();
        await user.keyboard('{Enter}');
        await waitFor(() => expect(service.createRecipe).toHaveBeenCalledTimes(1));
        expect(publishedFlag(service.createRecipe.mock.calls[0])).toBe(false);
    });
    it('UI-058 validates the same way with the globe: messages, focus on the title, no request', async () => {
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await user.click(publishButton());
        expect(await within(dialog).findByText('Введите название блюда')).toBeTruthy();
        expect(within(dialog).getByText('Выберите хотя бы один тип блюда.')).toBeTruthy();
        expect(within(dialog).getByText('Добавьте хотя бы один ингредиент')).toBeTruthy();
        expect(document.activeElement).toBe(titleInput());
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
    it.each(['globe', 'Создать'] as const)('UI-060 UI-069 disables all three action buttons while a save started by %s runs', async starter => {
        const pending = deferred<ReturnType<typeof makeRecipe>>();
        service.createRecipe.mockReturnValueOnce(pending.promise);
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await fillRequired(user);
        await user.click(starter === 'globe' ? publishButton() : submitButton());
        expect(await within(dialog).findByRole('button', { name: 'Сохранение…' })).toBeTruthy();
        expect(publishButton().getAttribute('aria-disabled')).toBe('true');
        expect(trashButton().matches(':disabled')).toBe(true);
        await user.click(publishButton());
        await user.click(submitButton());
        fireEvent.click(trashButton());
        expect(service.createRecipe).toHaveBeenCalledTimes(1);
        await user.keyboard('{Escape}');
        expect(dialog.isConnected).toBe(true);
        expect(screen.getByTestId('location').textContent).toBe('/recipes');
        await act(async () => pending.resolve(makeRecipe()));
        await expectListWithToast('Успешно создано');
    });
    it('UI-061 closes with «Успешно создано» on the list after «Создать и опубликовать»', async () => {
        open(); const user = userEvent.setup();
        await fillRequired(user);
        await user.click(publishButton());
        await expectListWithToast('Успешно создано');
    });
    it('UI-061 shows the save error after a failed «Создать и опубликовать» and enables the buttons again', async () => {
        service.createRecipe.mockRejectedValueOnce(new Error('private'));
        open(); const user = userEvent.setup();
        const dialog = await createDialog();
        await fillRequired(user);
        await user.click(publishButton());
        expect((await within(dialog).findByRole('alert')).textContent).toBe('Не удалось сохранить рецепт. Попробуйте ещё раз.');
        expect(publishButton().getAttribute('aria-disabled')).toBeNull();
        expect(submitButton().textContent).toBe('Создать');
        expect(trashButton().matches(':disabled')).toBe(false);
        expect(titleInput().value).toBe('Паста с томатами');
    });
    it('UI-062 UI-072 orders the Tab stops trash («Отмена»), globe, «Создать» after the last link control', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        screen.getByRole('button', { name: 'Добавить ссылку' }).focus();
        await user.tab(); expect(document.activeElement).toBe(trashButton());
        await user.tab(); expect(document.activeElement).toBe(publishButton());
        await user.tab(); expect(document.activeElement).toBe(submitButton());
    });
    it('UI-071 closes a partly filled create form with the trash button without saving or a notice', async () => {
        open(); const user = userEvent.setup();
        await createDialog();
        await user.type(titleInput(), 'Черновик');
        await user.click(trashButton());
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/recipes'));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(service.createRecipe).not.toHaveBeenCalled();
        expect(screen.queryAllByRole('status').some(region => /Успешно/.test(region.textContent ?? ''))).toBe(false);
    });
    it.each(['{Enter}', ' '])('UI-071 closes the My Recipes create form with %s on the focused trash button', async key => {
        service.listRecipesByCreator.mockResolvedValue([]);
        renderWithAuth(routes(), memberAuth(), { pathname: '/my-recipes', state: createRecipeRequest }); const user = userEvent.setup();
        await createDialog();
        trashButton().focus();
        await user.keyboard(key);
        await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/my-recipes'));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(service.createRecipe).not.toHaveBeenCalled();
    });
});
