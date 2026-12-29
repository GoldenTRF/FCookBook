import { describe, expect, it } from 'vitest';
import { fullRecipeDraftSchema } from '../src/lib/recipe-rules';
import {
    buildErrorSummary, capitalizeFirstLetter, checkWizard, checkWizardStage, createInitialWizardState, pluralizeFields,
    toFullRecipeDraft, toRecipeCreateOptions
} from '../src/lib/recipe-wizard-validation';
import type { WizardIngredientRow, WizardState } from '../src/types/recipe-wizard';

let nextId = 0;
function row(name: string, extra: Partial<WizardIngredientRow> = {}): WizardIngredientRow {
    nextId += 1;
    return { id: `r${nextId}`, name, quantity: '', unit: null, isToTaste: false, isOptional: false, note: null, ...extra };
}
function validMain(extra: Partial<WizardState> = {}): WizardState {
    return {
        ...createInitialWizardState(), title: 'Запеканка', categoryIds: ['dessert'],
        ingredients: { kind: 'ungrouped', rows: [row('Творог')] }, ...extra
    };
}
const fields = (state: WizardState, stage: Parameters<typeof checkWizardStage>[1]) =>
    checkWizardStage(state, stage).map(error => [error.field, error.message]);

describe('initial wizard state', () => {
    it('starts empty with servings 1, medium difficulty, no time, private visibility and one empty step (steps UI-002)', () => {
        expect(createInitialWizardState()).toEqual({
            title: '', hasPhoto: false, categoryIds: [], groupIds: [], cookingTime: null, servings: 1,
            difficulty: 'medium', description: '', ingredients: { kind: 'ungrouped', rows: [] },
            steps: [{ id: expect.any(String), title: '', body: '' }], visibility: 'private', links: []
        });
    });
});

describe('capitalizeFirstLetter (#101)', () => {
    it('capitalizes only the first letter', () => {
        expect(capitalizeFirstLetter('творожная запеканка')).toBe('Творожная запеканка');
        expect(capitalizeFirstLetter('pasta aL')).toBe('Pasta aL');
    });
    it('skips leading whitespace and leaves empty or non-letter starts unchanged', () => {
        expect(capitalizeFirstLetter('  суп')).toBe('  Суп');
        expect(capitalizeFirstLetter('')).toBe('');
        expect(capitalizeFirstLetter('5 минут')).toBe('5 минут');
    });
});

describe('pluralizeFields', () => {
    it.each([
        [1, 'поле'], [21, 'поле'], [101, 'поле'], [2, 'поля'], [4, 'поля'], [22, 'поля'],
        [5, 'полей'], [11, 'полей'], [12, 'полей'], [14, 'полей'], [111, 'полей'], [0, 'полей']
    ])('%i -> %s', (count, word) => {
        expect(pluralizeFields(count)).toBe(word);
    });
});

describe('«Далее» on «Основное» (UI-027, UI-028, UI-040)', () => {
    it('reports an empty title and no dish type, title first', () => {
        expect(fields(createInitialWizardState(), 'main')).toEqual([
            ['title', 'Введите название рецепта'], ['categories', 'Выберите хотя бы один тип блюда']
        ]);
    });
    it('treats a whitespace-only title as empty', () => {
        expect(fields(validMain({ title: '   ' }), 'main')).toEqual([['title', 'Введите название рецепта']]);
    });
    it('accepts a title of 50 characters and rejects 51', () => {
        expect(fields(validMain({ title: 'а'.repeat(50) }), 'main')).toEqual([]);
        expect(checkWizardStage(validMain({ title: 'а'.repeat(51) }), 'main').map(error => [error.field, error.summary]))
            .toEqual([['title', 'Название — не длиннее 50 символов']]);
    });
    it('accepts a description of 1000 characters and rejects 1001', () => {
        expect(fields(validMain({ description: 'б'.repeat(1000) }), 'main')).toEqual([]);
        expect(checkWizardStage(validMain({ description: 'б'.repeat(1001) }), 'main').map(error => [error.field, error.summary]))
            .toEqual([['description', 'Описание — не длиннее 1000 символов']]);
    });
    it('passes a valid stage', () => {
        expect(checkWizardStage(validMain(), 'main')).toEqual([]);
    });
});

describe('«Далее» on «Состав» (ingredients spec)', () => {
    const ungrouped = (...rows: WizardIngredientRow[]) => validMain({ ingredients: { kind: 'ungrouped', rows } });

    it('requires at least one ingredient (UI-055)', () => {
        const errors = checkWizardStage(ungrouped(), 'ingredients');
        expect(errors.map(error => [error.field, error.message, error.summary])).toEqual([
            ['ingredients', 'Добавьте хотя бы один ингредиент', 'Ингредиенты — добавьте хотя бы один']
        ]);
    });
    it('requires a trimmed name of at most 50 characters (UI-008)', () => {
        const empty = row('  ');
        const long = row(` ${'м'.repeat(51)} `);
        const max = row(` ${'с'.repeat(50)} `);
        expect(fields(ungrouped(empty, long, max), 'ingredients')).toEqual([
            [`ingredient:${empty.id}:name`, 'Введите название ингредиента'],
            [`ingredient:${long.id}:name`, 'Название — не больше 50 символов (сейчас 51)']
        ]);
    });
    it('marks every later duplicate in an ungrouped list, trimmed and case-insensitive (UI-009)', () => {
        const first = row('Соль');
        const second = row(' соль ');
        const third = row('СОЛЬ');
        expect(fields(ungrouped(first, row('Сахар'), second, third), 'ingredients')).toEqual([
            [`ingredient:${second.id}:name`, 'Такой ингредиент уже есть в списке'],
            [`ingredient:${third.id}:name`, 'Такой ингредиент уже есть в списке']
        ]);
    });
    it('allows the same name in different groups and reports duplicates within a group', () => {
        const dup = row('соль');
        const state = validMain({
            ingredients: {
                kind: 'grouped', groups: [
                    { id: 'g1', name: 'Тесто', rows: [row('Соль'), dup] },
                    { id: 'g2', name: 'Крем', rows: [row('Соль')] }
                ]
            }
        });
        expect(fields(state, 'ingredients')).toEqual([[`ingredient:${dup.id}:name`, 'Такой ингредиент уже есть в этой группе']]);
    });
    it('accepts quantities with a decimal comma or dot up to 5 characters and > 0 (UI-010)', () => {
        const valid = ['200', '0,5', '1.25', ' 12345 ', ''].map(quantity => row(`v${quantity}`, { quantity, unit: 'г' }));
        expect(fields(ungrouped(...valid), 'ingredients')).toEqual([]);
    });
    it.each(['0', '123456', '1/2', '1-2', 'две', '1,2,3', '0,0'])('rejects the quantity %j', quantity => {
        const bad = row('Мука', { quantity });
        expect(fields(ungrouped(bad), 'ingredients')).toEqual([
            [`ingredient:${bad.id}:quantity`, 'Количество — число больше 0, до 5 символов']
        ]);
    });
    it('accepts every amount combination, and ignores a quantity in the «по вкусу» state (UI-011)', () => {
        const rows = [
            row('Имя'), row('Кол-во', { quantity: '2' }), row('Ед', { unit: 'шт.' }), row('Оба', { quantity: '2', unit: 'г' }),
            row('Перец', { isToTaste: true, quantity: 'xx' })
        ];
        expect(fields(ungrouped(...rows), 'ingredients')).toEqual([]);
    });
    it('limits the trimmed note to 50 characters (UI-017)', () => {
        const ok = row('А', { note: ` ${'п'.repeat(50)} ` });
        const long = row('Б', { note: 'п'.repeat(51) });
        expect(fields(ungrouped(ok, long, row('В', { note: '   ' })), 'ingredients')).toEqual([
            [`ingredient:${long.id}:note`, 'Примечание — не больше 50 символов']
        ]);
    });
    it('requires group names of 1–50 characters and rows in every group (UI-029, UI-030)', () => {
        const state = validMain({
            ingredients: {
                kind: 'grouped', groups: [
                    { id: 'g1', name: '  ', rows: [row('Мука')] },
                    { id: 'g2', name: 'к'.repeat(51), rows: [row('Яйца')] },
                    { id: 'g3', name: 'Крем', rows: [] },
                    { id: 'g4', name: 'к'.repeat(50), rows: [row('Сливки')] }
                ]
            }
        });
        expect(fields(state, 'ingredients')).toEqual([
            ['group:g1:name', 'Введите название группы'],
            ['group:g2:name', 'Название группы — не больше 50 символов (сейчас 51)'],
            ['group:g3:rows', 'Добавьте в группу хотя бы один ингредиент']
        ]);
    });
    it('lists errors in document order: group name, rows (name, quantity, note), empty-group message (UI-056)', () => {
        const a = row('', { quantity: 'x', note: 'н'.repeat(51) });
        const state = validMain({
            ingredients: { kind: 'grouped', groups: [{ id: 'g1', name: '', rows: [a] }, { id: 'g2', name: '', rows: [] }] }
        });
        expect(checkWizardStage(state, 'ingredients').map(error => error.field)).toEqual([
            'group:g1:name', `ingredient:${a.id}:name`, `ingredient:${a.id}:quantity`, `ingredient:${a.id}:note`,
            'group:g2:name', 'group:g2:rows'
        ]);
    });
    it('reports «at least one» first when a grouped list has no rows', () => {
        const state = validMain({ ingredients: { kind: 'grouped', groups: [{ id: 'g1', name: 'Тесто', rows: [] }] } });
        expect(checkWizardStage(state, 'ingredients').map(error => error.field)).toEqual(['ingredients', 'group:g1:rows']);
    });
});

describe('«Шаги» and «Готово» checks', () => {
    it('«Далее» on «Шаги» checks nothing (steps UI-018)', () => {
        expect(checkWizardStage(validMain({ steps: [{ id: 's1', title: '', body: 'ш'.repeat(151) }] }), 'steps')).toEqual([]);
    });
    it('the full save blocks a trimmed description over 150 and a title over 50 (steps UI-012, UI-017, UI-018)', () => {
        const state = validMain({
            steps: [
                { id: 's1', title: '', body: ` ${'ш'.repeat(150)} ` },
                { id: 's2', title: 'т'.repeat(51), body: 'ш'.repeat(151) }
            ]
        });
        expect(checkWizard(state).errors.map(error => [error.stage, error.field, error.message, error.summary])).toEqual([
            ['steps', 'step:s2:title', 'Не больше 50 символов', 'Название шага 2 — не длиннее 50 символов'],
            ['steps', 'step:s2:body', 'Сократите шаг до 150 символов', 'Описание шага 2 — не длиннее 150 символов']
        ]);
    });
    it('the full save checks link URLs, ignores fully empty rows and limits labels to 30 (UI-058, UI-059)', () => {
        const state = validMain({
            links: [
                { id: 'l1', url: ' https://example.com/a ', label: 'л'.repeat(30) },
                { id: 'l2', url: '  ', label: ' ' },
                { id: 'l3', url: 'example.com', label: '' },
                { id: 'l4', url: '', label: 'Видео' },
                { id: 'l5', url: 'http://x.ru', label: 'л'.repeat(31) }
            ]
        });
        expect(checkWizard(state).errors.map(error => [error.field, error.message])).toEqual([
            ['link:l3:url', 'Введите ссылку, начинающуюся с http:// или https://'],
            ['link:l4:url', 'Введите ссылку, начинающуюся с http:// или https://'],
            ['link:l5:label', 'Название ссылки — не больше 30 символов']
        ]);
    });
});

describe('full save check and summary (UI-030, UI-031, UI-032, UI-034)', () => {
    it('an empty form fails with three items and opens «Основное»', () => {
        const result = checkWizard(createInitialWizardState());
        expect(result.firstInvalidStage).toBe('main');
        expect(buildErrorSummary(result.errors)).toEqual({
            title: 'Не удалось сохранить: исправьте 3 поля',
            items: [
                { stage: 'main', field: 'title', text: 'Название — обязательное поле' },
                { stage: 'main', field: 'categories', text: 'Тип блюда — выберите хотя бы один' },
                { stage: 'ingredients', field: 'ingredients', text: 'Ингредиенты — добавьте хотя бы один' }
            ]
        });
    });
    it('opens the first stage with errors in tab order', () => {
        const state = validMain({ steps: [{ id: 's1', title: '', body: 'ш'.repeat(151) }] });
        expect(checkWizard(state).firstInvalidStage).toBe('steps');
    });
    it('a valid state has no errors and no summary', () => {
        const result = checkWizard(validMain());
        expect(result).toEqual({ errors: [], firstInvalidStage: null });
        expect(buildErrorSummary(result.errors)).toBeNull();
    });
    it('uses the singular for one field', () => {
        expect(buildErrorSummary(checkWizard(validMain({ title: '' })).errors)?.title).toBe('Не удалось сохранить: исправьте 1 поле');
    });
    it('names ingredient and group items by position', () => {
        const state = validMain({
            ingredients: { kind: 'grouped', groups: [{ id: 'g1', name: '', rows: [row('А'), row('')] }] }
        });
        expect(checkWizard(state).errors.map(error => error.summary)).toEqual([
            'Группа 1 — введите название', 'Ингредиент 2 — введите название'
        ]);
    });
});

describe('toFullRecipeDraft', () => {
    it('maps a grouped state to a draft the save schema accepts', () => {
        const state: WizardState = {
            ...validMain(), title: '  Пирог ', description: ' Вкусно ', groupIds: ['5f1d7f3e-58c5-4d5c-9f25-1b8e7f0c4a11'],
            cookingTime: 120, servings: 4, difficulty: 'hard',
            ingredients: {
                kind: 'grouped', groups: [
                    { id: 'g1', name: ' Тесто ', rows: [
                        row(' Мука ', { quantity: '0,5', unit: 'кг' }),
                        row('Соль', { isToTaste: true, quantity: '3', unit: 'г', note: '  ' })
                    ] },
                    { id: 'g2', name: 'Крем', rows: [row('Сливки', { quantity: '200', isOptional: true, note: ' жирные ' })] }
                ]
            },
            steps: [{ id: 's1', title: ' ', body: '' }, { id: 's2', title: '', body: ' Разогрейте духовку ' }, { id: 's3', title: '', body: '' }],
            links: [{ id: 'l1', url: ' ', label: '' }, { id: 'l2', url: ' https://example.com ', label: ' Видео ' }]
        };
        const draft = toFullRecipeDraft(state);
        expect(draft).toEqual({
            title: 'Пирог', description: 'Вкусно', category_ids: ['dessert'],
            group_ids: ['5f1d7f3e-58c5-4d5c-9f25-1b8e7f0c4a11'],
            cooking_time_minutes: 120, servings: 4, difficulty: 'hard',
            ingredient_groups: [{ name: 'Тесто' }, { name: 'Крем' }],
            ingredients: [
                { name: 'Мука', quantity: 0.5, unit: 'кг', note: '', is_optional: false, is_to_taste: false, group: 0 },
                { name: 'Соль', quantity: null, unit: null, note: '', is_optional: false, is_to_taste: true, group: 0 },
                { name: 'Сливки', quantity: 200, unit: null, note: 'жирные', is_optional: true, is_to_taste: false, group: 1 }
            ],
            steps: [{ title: '', body: 'Разогрейте духовку' }],
            links: [{ url: 'https://example.com', label: 'Видео' }]
        });
        expect(fullRecipeDraftSchema.safeParse(draft).success).toBe(true);
    });
    it('maps an ungrouped list to ungrouped ingredients and no groups', () => {
        const draft = toFullRecipeDraft(validMain({ ingredients: { kind: 'ungrouped', rows: [row('Творог', { unit: 'г' })] } }));
        expect(draft.ingredient_groups).toEqual([]);
        expect(draft.ingredients).toEqual([
            { name: 'Творог', quantity: null, unit: 'г', note: '', is_optional: false, is_to_taste: false, group: null }
        ]);
        expect(draft.cooking_time_minutes).toBeNull();
        expect(fullRecipeDraftSchema.safeParse(draft).success).toBe(true);
    });
    it('maps visibility to the publish option', () => {
        expect(toRecipeCreateOptions(validMain())).toEqual({ publish: false });
        expect(toRecipeCreateOptions(validMain({ visibility: 'public' }))).toEqual({ publish: true });
    });
});
