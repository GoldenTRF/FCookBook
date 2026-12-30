import { describe, expect, it } from 'vitest';
import {
    WIZARD_DRAFT_VERSION, deleteWizardDraft, formatDraftTime, isWizardStateEmpty, loadWizardDraft, saveWizardDraft,
    wizardDraftKey
} from '../src/lib/recipe-wizard-draft';
import { recipeToWizardState } from '../src/lib/recipe-wizard-edit';
import { createInitialWizardState, toFullRecipeDraft } from '../src/lib/recipe-wizard-validation';
import { makeIngredient, makeRecipe } from './recipeFixtures';
import type { WizardDraftStorage, WizardState } from '../src/types/recipe-wizard';

class MemoryStorage implements WizardDraftStorage {
    items = new Map<string, string>();
    getItem(key: string) { return this.items.get(key) ?? null; }
    setItem(key: string, value: string) { this.items.set(key, value); }
    removeItem(key: string) { this.items.delete(key); }
}
const throwing: WizardDraftStorage = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('quota'); },
    removeItem() { throw new Error('denied'); }
};

const USER = 'user-1';
const storage0 = () => new MemoryStorage();
const NOW = new Date(2026, 11, 29, 14, 32, 10);

function filledState(): WizardState {
    return {
        ...createInitialWizardState(), title: 'Пирог', hasPhoto: true, categoryIds: ['baking'], groupIds: ['g-1'],
        cookingTime: 120, servings: 6, difficulty: 'hard', description: 'Описание',
        ingredients: {
            kind: 'grouped', groups: [{
                id: 'g1', name: 'Тесто', rows: [{
                    id: 'r1', name: 'Мука', quantity: '0,5', unit: 'кг', isToTaste: false, isOptional: true, note: 'просеять'
                }, { id: 'r2', name: 'Соль', quantity: '', unit: null, isToTaste: true, isOptional: false, note: null }]
            }]
        },
        steps: [{ id: 's1', title: '', body: 'Замесите тесто' }],
        visibility: 'public',
        links: [{ id: 'l1', url: 'https://example.com', label: 'Видео' }]
    };
}
const storedJson = (storage: MemoryStorage) => JSON.parse(storage.getItem(wizardDraftKey(USER)) ?? 'null') as Record<string, unknown>;

describe('wizard draft storage (UI-062)', () => {
    it('round-trips all values, the stage and the time, without the photo', () => {
        const storage = new MemoryStorage();
        saveWizardDraft(USER, filledState(), 'steps', NOW, storage);
        expect(storedJson(storage)).toMatchObject({ version: WIZARD_DRAFT_VERSION, stage: 'steps' });
        expect(storedJson(storage).state).not.toHaveProperty('hasPhoto');
        expect(loadWizardDraft(USER, storage)).toEqual({
            state: { ...filledState(), hasPhoto: false }, stage: 'steps', savedAt: NOW
        });
    });
    it('keeps drafts per account: another user never gets it', () => {
        const storage = new MemoryStorage();
        saveWizardDraft(USER, filledState(), 'main', NOW, storage);
        expect(wizardDraftKey('user-2')).not.toBe(wizardDraftKey(USER));
        expect(loadWizardDraft('user-2', storage)).toBeNull();
        expect(loadWizardDraft('', storage)).toBeNull();
    });
    it('deletes the draft', () => {
        const storage = new MemoryStorage();
        saveWizardDraft(USER, filledState(), 'main', NOW, storage);
        deleteWizardDraft(USER, storage);
        expect(storage.items.size).toBe(0);
        expect(loadWizardDraft(USER, storage)).toBeNull();
    });
    it('does not keep an empty state as a draft', () => {
        const storage = new MemoryStorage();
        saveWizardDraft(USER, filledState(), 'main', NOW, storage);
        saveWizardDraft(USER, { ...createInitialWizardState(), hasPhoto: true }, 'ingredients', NOW, storage);
        expect(storage.items.size).toBe(0);
    });
    it.each([
        ['corrupt JSON', '{"version":1,'],
        ['not an object', '"text"'],
        ['an older version', JSON.stringify({ version: 0, stage: 'main', savedAt: NOW.toISOString(), state: {} })],
        ['an unknown version', 'VERSION_2'],
        ['an unknown stage', 'STAGE'],
        ['an invalid time', 'TIME'],
        ['servings out of range', 'SERVINGS'],
        ['a time outside the stored range', 'COOKING'],
        ['a fractional time', 'COOKING_FRACTION'],
        ['a row without an id', 'ROW']
    ])('treats %s as no draft and removes it', (_name, raw) => {
        const storage = new MemoryStorage();
        saveWizardDraft(USER, filledState(), 'main', NOW, storage);
        const valid = storedJson(storage);
        const state = valid.state as Record<string, unknown>;
        const variants: Record<string, unknown> = {
            VERSION_2: { ...valid, version: WIZARD_DRAFT_VERSION + 1 },
            STAGE: { ...valid, stage: 'photo' },
            TIME: { ...valid, savedAt: 'yesterday' },
            SERVINGS: { ...valid, state: { ...state, servings: 101 } },
            COOKING: { ...valid, state: { ...state, cookingTime: 10081 } },
            COOKING_FRACTION: { ...valid, state: { ...state, cookingTime: 45.5 } },
            ROW: { ...valid, state: { ...state, ingredients: { kind: 'ungrouped', rows: [{ name: 'Мука' }] } } }
        };
        storage.setItem(wizardDraftKey(USER), raw in variants ? JSON.stringify(variants[raw]) : raw);
        expect(loadWizardDraft(USER, storage)).toBeNull();
        expect(storage.items.size).toBe(0);
    });
    it('never throws when the storage fails', () => {
        expect(() => saveWizardDraft(USER, filledState(), 'main', NOW, throwing)).not.toThrow();
        expect(loadWizardDraft(USER, throwing)).toBeNull();
        expect(() => deleteWizardDraft(USER, throwing)).not.toThrow();
        expect(loadWizardDraft(USER, null)).toBeNull();
    });
});

describe('edit drafts (#197)', () => {
    const RECIPE = 'recipe-1';
    const opened = () => recipeToWizardState(makeRecipe({
        cooking_time_minutes: 45, image_thumb_path: 't', image_full_path: 'f',
        ingredients: [makeIngredient({ name: 'Молоко', quantity: 1, unit: 'стакан' })]
    }), { isCreator: true });
    const edit = (baseline: WizardState) => ({ recipeId: RECIPE, baseline });
    it('restores a stored long quantity so it still saves unchanged (#197)', () => {
        const baseline = recipeToWizardState(makeRecipe({ ingredients: [makeIngredient({ name: 'Мука', quantity: 1234.56, unit: 'г' })] }),
            { isCreator: true });
        const storage = storage0();
        saveWizardDraft(USER, { ...baseline, title: 'Пирог 2' }, 'main', NOW, storage, edit(baseline));
        const restored = loadWizardDraft(USER, storage, RECIPE)?.state;
        expect(restored).toEqual({ ...baseline, title: 'Пирог 2', hasPhoto: false });
        expect(restored && toFullRecipeDraft(restored).ingredients[0].quantity).toBe(1234.56);
    });
    it('keeps an edit draft per user and recipe, apart from the create draft', () => {
        const baseline = opened();
        const storage = storage0();
        saveWizardDraft(USER, filledState(), 'ingredients', NOW, storage);
        saveWizardDraft(USER, { ...baseline, title: 'Пирог 2' }, 'steps', NOW, storage, edit(baseline));
        expect(wizardDraftKey(USER, RECIPE)).not.toBe(wizardDraftKey(USER));
        expect(wizardDraftKey(USER, RECIPE)).not.toBe(wizardDraftKey(USER, 'recipe-2'));
        expect(wizardDraftKey(USER)).toBe(`fcookbook:recipe-wizard-draft:${USER}`);
        expect(loadWizardDraft(USER, storage)?.stage).toBe('ingredients');
        const restored = loadWizardDraft(USER, storage, RECIPE);
        expect(restored?.stage).toBe('steps');
        expect(restored?.state).toEqual({ ...baseline, title: 'Пирог 2', hasPhoto: false });
        expect(loadWizardDraft(USER, storage, 'recipe-2')).toBeNull();
        expect(loadWizardDraft('user-2', storage, RECIPE)).toBeNull();
        deleteWizardDraft(USER, storage, RECIPE);
        expect(loadWizardDraft(USER, storage, RECIPE)).toBeNull();
        expect(loadWizardDraft(USER, storage)?.stage).toBe('ingredients');
    });
    it('removes the edit draft once the state equals the opened recipe again, the photo aside', () => {
        const baseline = opened();
        const storage = storage0();
        saveWizardDraft(USER, { ...baseline, title: 'Пирог 2' }, 'main', NOW, storage, edit(baseline));
        saveWizardDraft(USER, { ...opened(), hasPhoto: false }, 'main', NOW, storage, edit(baseline));
        expect(storage.getItem(wizardDraftKey(USER, RECIPE))).toBeNull();
    });
    it('keeps an edit state that looks empty to a create draft', () => {
        const baseline = opened();
        const storage = storage0();
        saveWizardDraft(USER, createInitialWizardState(), 'main', NOW, storage, edit(baseline));
        expect(loadWizardDraft(USER, storage, RECIPE)?.state.title).toBe('');
    });
});

describe('isWizardStateEmpty', () => {
    it('is true for the initial state and blank lists, false once a value is set', () => {
        expect(isWizardStateEmpty(createInitialWizardState())).toBe(true);
        expect(isWizardStateEmpty({
            ...createInitialWizardState(), title: '  ', steps: [{ id: 's1', title: '', body: ' ' }],
            links: [{ id: 'l1', url: '', label: '' }]
        })).toBe(true);
        expect(isWizardStateEmpty({ ...createInitialWizardState(), servings: 2 })).toBe(false);
        expect(isWizardStateEmpty({ ...createInitialWizardState(), visibility: 'public' })).toBe(false);
        expect(isWizardStateEmpty({ ...createInitialWizardState(), steps: [{ id: 's1', title: 'Т', body: '' }] })).toBe(false);
        expect(isWizardStateEmpty({ ...createInitialWizardState(), ingredients: { kind: 'grouped', groups: [{ id: 'g', name: '', rows: [] }] } })).toBe(false);
    });
});

describe('formatDraftTime (UI-063)', () => {
    it('shows ЧЧ:ММ for today', () => {
        expect(formatDraftTime(new Date(2026, 11, 29, 14, 32), NOW)).toBe('14:32');
        expect(formatDraftTime(new Date(2026, 11, 29, 0, 5), NOW)).toBe('00:05');
    });
    it('shows ДД.ММ.ГГГГ ЧЧ:ММ for another day', () => {
        expect(formatDraftTime(new Date(2026, 11, 28, 23, 59), NOW)).toBe('28.12.2026 23:59');
        expect(formatDraftTime(new Date(2025, 0, 3, 9, 7), NOW)).toBe('03.01.2025 09:07');
    });
});
