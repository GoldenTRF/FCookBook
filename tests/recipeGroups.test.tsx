import { screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipesPage } from '../src/pages/recipes/RecipesPage';
import { CreateRecipeProvider } from '../src/components/recipes/CreateRecipeProvider';
import { recipeService } from '../src/services/recipes';
import type { RecipeGroup } from '../src/types/recipes';
import { categories, makeRecipe, recipeId } from './recipeFixtures';
import { makeProfile } from './authFixtures';
import { memberAuth, renderWithAuth } from './renderWithAuth';

// Spec: docs/ui-specs/recipe-groups.md (frozen) and recipe-page-0-5-0 UI-044: the groups of a recipe on its page. The groups
// field of the recipe form went with the form (issue #197); the wizard groups field is tested in the recipeWizard* files.
// The pages render RecipeCard, whose image service would create the real Supabase client (absent in CI).
vi.mock('../src/services/recipe-images', () => ({ getThumbUrl: vi.fn(async () => null) }));
vi.mock('../src/services/recipes', () => ({ recipeService: {
    listRecipes: vi.fn(), listRecipesByCreator: vi.fn(), getRecipe: vi.fn(), listCategories: vi.fn(), listGroups: vi.fn(),
    listGroupSummaries: vi.fn()
} }));
const service = vi.mocked(recipeService);

// Default groups of every user in position order (ADR 0014).
const groups: RecipeGroup[] = [
    { id: '00000000-0000-4000-8000-000000000001', name: 'На неделю' },
    { id: '00000000-0000-4000-8000-000000000002', name: 'Любимые' }
];
const [week, favourite] = groups;
const adminAuth = () => memberAuth({ profile: makeProfile({ id: 'admin-1', role: 'admin' }), isAdmin: true });
const otherMemberAuth = () => memberAuth({ profile: makeProfile({ id: 'other' }) });

function open(path: string, auth = memberAuth()) {
    return renderWithAuth(<CreateRecipeProvider><Routes>
        <Route path="/recipes" element={<RecipesPage />} />
        <Route path="/recipes/:id" element={<RecipesPage />} />
    </Routes></CreateRecipeProvider>, auth, path);
}

beforeEach(() => {
    vi.resetAllMocks();
    service.listCategories.mockResolvedValue(categories);
    service.listGroups.mockResolvedValue(groups);
    service.listGroupSummaries.mockResolvedValue([]);
    service.listRecipes.mockResolvedValue([makeRecipe()]);
    service.listRecipesByCreator.mockResolvedValue([]);
    service.getRecipe.mockResolvedValue(makeRecipe());
});

describe('recipe groups in the detail', () => {
    async function openDetail(recipe = makeRecipe(), auth = memberAuth()) {
        service.getRecipe.mockResolvedValue(recipe);
        open(`/recipes/${recipeId}`, auth);
        return screen.findByRole('article', { name: recipe.title });
    }
    // recipe-page-0-5-0 UI-044 (owner decision 3, 2026-12-24) replaces the «Группы» section of UI-061..UI-063 on the recipe
    // page: the creator's groups follow «Тип блюда» inside «Приготовление» as chips under «Группы · видны только вам»; a
    // recipe without groups shows nothing; other viewers, administrators included, never see it (UI-051 stays).
    const groupsList = (dialog: HTMLElement) => within(dialog).queryByRole('list', { name: 'Группы · видны только вам' });
    it('UI-062 recipe-page-0-5-0 UI-044 shows the own recipe groups as chips after the dish types', async () => {
        const dialog = await openDetail(makeRecipe({ groups: [week, favourite] }));
        const list = groupsList(dialog) as HTMLElement;
        const items = within(list).getAllByRole('listitem');
        expect(items.map(item => item.textContent)).toEqual(['На неделю', 'Любимые']);
        const categories = within(dialog).getByRole('list', { name: 'Тип блюда' });
        expect(categories.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(within(dialog).getByRole('region', { name: 'Приготовление' }).contains(list)).toBe(true);
        for (const item of items) expect(item.className).toBe(within(categories).getAllByRole('listitem')[0].className);
        expect(service.listGroups).not.toHaveBeenCalled();
    });
    it('recipe-page-0-5-0 UI-044 shows no groups line for the own recipe without groups', async () => {
        const dialog = await openDetail(makeRecipe({ groups: [] }));
        expect(groupsList(dialog)).toBeNull();
        expect(within(dialog).queryByText('Группы не выбраны')).toBeNull();
    });
    it.each([
        ['another member', otherMemberAuth],
        ['an administrator', adminAuth]
    ])('UI-051 recipe-page-0-5-0 UI-044 hides the groups from %s viewing someone else\'s recipe', async (_label, auth) => {
        const dialog = await openDetail(makeRecipe({ created_by: 'member-1', groups: [week] }), auth());
        expect(groupsList(dialog)).toBeNull();
        expect(within(dialog).queryByText('Группы · видны только вам')).toBeNull();
    });
});
