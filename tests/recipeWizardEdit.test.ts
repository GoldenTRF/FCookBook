import { describe, expect, it } from 'vitest';
import { fullRecipeDraftSchema } from '../src/lib/recipe-rules';
import { isSameWizardState, recipeToWizardState, toRecipeUpdate } from '../src/lib/recipe-wizard-edit';
import { checkWizard, createInitialWizardState, toFullRecipeDraft } from '../src/lib/recipe-wizard-validation';
import type { WizardIngredientRow, WizardState } from '../src/types/recipe-wizard';
import { categories, makeIngredient, makeRecipe } from './recipeFixtures';

const groupA = '40000000-0000-4000-8000-00000000000a';
const ing = (id: string, name: string, extra: Parameters<typeof makeIngredient>[0] = {}) => makeIngredient({ id, name, ...extra });
/** A row without its generated id, for content comparison. */
const content = ({ id, ...rest }: WizardIngredientRow) => { void id; return rest; };
const row = (name: string, extra: Partial<Omit<WizardIngredientRow, 'id'>> = {}): Omit<WizardIngredientRow, 'id'> => ({
    name, quantity: '', unit: null, isToTaste: false, isOptional: false, note: null, ...extra
});

describe('recipeToWizardState (#197)', () => {
    it('opens a full recipe with all its data', () => {
        const recipe = makeRecipe({
            title: 'Пирог', description: 'Семейный', categories: [categories[5], categories[6]], groups: [{ id: groupA, name: 'Любимое' }],
            cooking_time_minutes: 90, servings: 6, difficulty: 'hard', is_published: true,
            image_thumb_path: 'u/t.webp', image_full_path: 'u/f.webp',
            steps: [{ id: 'st1', title: 'Тесто', body: 'Замесить' }, { id: 'st2', title: '', body: 'Выпекать' }],
            ingredient_groups: [{ id: 'gB', name: 'Начинка' }, { id: 'gA', name: 'Тесто' }],
            ingredients: [
                ing('i1', 'Мука', { quantity: 0.5, unit: 'кг', group_id: 'gA', note: 'просеять' }),
                ing('i2', 'Яблоки', { quantity: 3, unit: 'шт.', group_id: 'gB', is_optional: true }),
                ing('i3', 'Соль', { quantity: null, unit: null, is_to_taste: true, group_id: 'gA' }),
                ing('i4', 'Сахар', { quantity: 2, unit: null, group_id: 'gB' })
            ],
            links: [{ url: 'https://example.test/pie', label: 'Видео' }]
        });
        const state = recipeToWizardState(recipe, { isCreator: true });
        expect(state).toMatchObject({
            title: 'Пирог', description: 'Семейный', categoryIds: ['dessert', 'baking'], groupIds: [groupA],
            cookingTime: 90, servings: 6, difficulty: 'hard', hasPhoto: true, visibility: 'public',
            steps: [{ title: 'Тесто', body: 'Замесить' }, { title: '', body: 'Выпекать' }],
            links: [{ url: 'https://example.test/pie', label: 'Видео' }]
        });
        expect(state.ingredients.kind).toBe('grouped');
        if (state.ingredients.kind !== 'grouped') return;
        expect(state.ingredients.groups.map(group => [group.name, group.rows.map(content)])).toEqual([
            ['Начинка', [row('Яблоки', { quantity: '3', unit: 'шт.', isOptional: true }), row('Сахар', { quantity: '2' })]],
            ['Тесто', [row('Мука', { quantity: '0,5', unit: 'кг', note: 'просеять' }), row('Соль', { isToTaste: true })]]
        ]);
        const ids = [...state.steps, ...state.links, ...state.ingredients.groups, ...state.ingredients.groups.flatMap(g => g.rows)]
            .map(item => item.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.every(id => id.length > 0)).toBe(true);
    });
    it('opens a recipe saved before 0.5.0: no steps, no groups, no notes, a legacy unit and time are kept', () => {
        const recipe = makeRecipe({
            is_published: false, cooking_time_minutes: 45, steps: [], ingredient_groups: [],
            ingredients: [ing('i1', 'Молоко', { quantity: 1, unit: 'стакан' }), ing('i2', 'Мука', { quantity: 250, unit: 'гр' })]
        });
        const state = recipeToWizardState(recipe, { isCreator: true });
        expect(state).toMatchObject({ steps: [], visibility: 'private', hasPhoto: false, cookingTime: 45, groupIds: [] });
        expect(state.ingredients.kind).toBe('ungrouped');
        if (state.ingredients.kind !== 'ungrouped') return;
        expect(state.ingredients.rows.map(content)).toEqual([
            row('Молоко', { quantity: '1', unit: 'стакан' }), row('Мука', { quantity: '250', unit: 'гр' })
        ]);
        const draft = toFullRecipeDraft(state);
        expect(draft.cooking_time_minutes).toBe(45);
        expect(draft.ingredients.map(item => item.unit)).toEqual(['стакан', 'гр']);
        expect(fullRecipeDraftSchema.safeParse(draft).success).toBe(true);
    });
    it('puts the ungrouped ingredients of a mixed legacy recipe into a leading unnamed group', () => {
        const recipe = makeRecipe({
            ingredient_groups: [{ id: 'gA', name: 'Соус' }],
            ingredients: [ing('i1', 'Сливки', { group_id: 'gA' }), ing('i2', 'Мука', { group_id: null }), ing('i3', 'Соль', { group_id: null })]
        });
        const state = recipeToWizardState(recipe, { isCreator: true });
        expect(state.ingredients.kind).toBe('grouped');
        if (state.ingredients.kind !== 'grouped') return;
        expect(state.ingredients.groups.map(group => [group.name, group.rows.map(item => item.name)])).toEqual([
            ['', ['Мука', 'Соль']], ['Соус', ['Сливки']]
        ]);
        const leading = state.ingredients.groups[0].id;
        expect(checkWizard(state).errors.map(error => error.field)).toContain(`group:${leading}:name`);
    });
    it('does not show the creator\'s groups to another editor', () => {
        const recipe = makeRecipe({ groups: [{ id: groupA, name: 'Любимое' }] });
        expect(recipeToWizardState(recipe, { isCreator: false }).groupIds).toEqual([]);
    });
});

describe('isSameWizardState (#197)', () => {
    const opened = () => recipeToWizardState(makeRecipe({
        categories: [categories[5], categories[6]], steps: [{ id: 'st1', title: '', body: 'Выпекать' }],
        ingredient_groups: [{ id: 'gA', name: 'Тесто' }], ingredients: [ing('i1', 'Мука', { group_id: 'gA' })]
    }), { isCreator: true });
    it('treats two openings of the same recipe as equal although their ids differ', () => {
        const a = opened();
        const b = opened();
        expect(a.steps[0].id).not.toBe(b.steps[0].id);
        expect(isSameWizardState(a, b)).toBe(true);
        expect(isSameWizardState(a, { ...b, categoryIds: [...b.categoryIds].reverse() })).toBe(true);
    });
    it.each<[string, (state: WizardState) => WizardState]>([
        ['title', s => ({ ...s, title: s.title + '!' })],
        ['photo', s => ({ ...s, hasPhoto: !s.hasPhoto })],
        ['dish type', s => ({ ...s, categoryIds: ['dessert'] })],
        ['visibility', s => ({ ...s, visibility: s.visibility === 'public' ? 'private' : 'public' })],
        ['cooking time', s => ({ ...s, cookingTime: 45 })],
        ['step order', s => ({ ...s, steps: [...s.steps, { id: 'x', title: 'Новый', body: '' }].reverse() })],
        ['a removed link', s => ({ ...s, links: [] })],
        ['ingredient unit', s => s.ingredients.kind !== 'grouped' ? s : ({ ...s, ingredients: { kind: 'grouped', groups: s.ingredients.groups
            .map(g => ({ ...g, rows: g.rows.map(r => ({ ...r, unit: 'г' })) })) } })],
        ['ungrouping', s => ({ ...s, ingredients: { kind: 'ungrouped', rows: s.ingredients.kind === 'grouped' ? s.ingredients.groups[0].rows : [] } })]
    ])('sees a change of %s', (_, change) => {
        const state = opened();
        expect(isSameWizardState(state, change(state))).toBe(false);
    });
});

describe('toRecipeUpdate (#197)', () => {
    const valid = (extra: Partial<WizardState> = {}): WizardState => ({
        ...createInitialWizardState(), title: 'Пирог', categoryIds: ['baking'], groupIds: [groupA], steps: [],
        ingredients: { kind: 'ungrouped', rows: [{ id: 'r1', ...row('Мука') }] }, ...extra
    });
    it('sends the group selection for the creator and keeps memberships for another editor', () => {
        expect(toRecipeUpdate(valid(), { isCreator: true, wasPublished: false }).draft.group_ids).toEqual([groupA]);
        expect(toRecipeUpdate(valid(), { isCreator: false, wasPublished: false }).draft.group_ids).toBeNull();
    });
    it.each([
        [false, 'private', null], [true, 'public', null], [true, 'private', false], [false, 'public', true]
    ] as const)('published %s with visibility %s publishes %s', (wasPublished, visibility, publish) => {
        expect(toRecipeUpdate(valid({ visibility }), { isCreator: true, wasPublished }).publish).toBe(publish);
    });
    it('keeps the rest of the draft as toFullRecipeDraft makes it', () => {
        const state = valid({ cookingTime: 45 });
        expect(toRecipeUpdate(state, { isCreator: true, wasPublished: false }).draft).toEqual(toFullRecipeDraft(state));
    });
});

describe('stored quantities longer than the typed limit (#197, owner 2026-12-30)', () => {
    const open = (quantity: number) => recipeToWizardState(makeRecipe({
        ingredients: [ing('i1', 'Мука', { quantity, unit: 'г' })]
    }), { isCreator: true });
    const rowsOf = (state: WizardState) => state.ingredients.kind === 'ungrouped' ? state.ingredients.rows : [];
    const quantityErrors = (state: WizardState) => checkWizard(state).errors.filter(error => error.field.endsWith(':quantity'));

    it.each([[1234.5, '1234,5'], [1234.56, '1234,56']])('opens %s without an error and saves the exact number', (stored, text) => {
        const state = { ...open(stored), steps: [{ id: 's1', title: '', body: 'Выпекать' }] };
        expect(rowsOf(state)[0].quantity).toBe(text);
        expect(quantityErrors(state)).toEqual([]);
        expect(toFullRecipeDraft(state).ingredients[0].quantity).toBe(stored);
    });

    it('applies the 5-character rule once the user edits the text', () => {
        const opened = open(1234.5);
        const [first] = rowsOf(opened);
        const edited: WizardState = { ...opened, ingredients: { kind: 'ungrouped', rows: [{ ...first, quantity: '1234,7' }] } };
        expect(quantityErrors(edited).map(error => error.message)).toEqual(['Количество — число больше 0, до 5 символов']);
    });

    it('formats very small and large stored numbers without an exponent', () => {
        expect(rowsOf(open(0.0000001))[0].quantity).toBe('0,0000001');
        expect(rowsOf(open(1e21))[0].quantity).toBe('1000000000000000000000');
        expect(rowsOf(open(0.5))[0].quantity).toBe('0,5');
        expect(toFullRecipeDraft(open(0.0000001)).ingredients[0].quantity).toBe(0.0000001);
    });

    it('marks no stored quantity on a row that fits the typed rule', () => {
        expect(rowsOf(open(250))[0].storedQuantity).toBeUndefined();
    });
});
