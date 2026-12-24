import {
    DEFAULT_RECIPE_UNIT, INGREDIENT_QUANTITY_MAX_LENGTH, ingredientNameSchema, isRecipeLinkUrl, parseIngredientAmount, parseIngredientQuantity, recipeDraftSchema, toIngredientSelection
} from '@/lib/recipe-rules';
import type { Category, Recipe, RecipeDraft, RecipeGroup, RecipeIngredient, RecipeIngredientSelection } from '@/types/recipes';
import { formatIngredientAmount } from './formatIngredientAmount';

// Form state of the Create Dish V2 form (docs/ui-specs/create-dish-v2.md). Row keys are stable per form instance.
export interface IngredientRowValue { key: number; name: string; quantity: string; unit: string; stored?: RecipeIngredient }
export interface LinkRowValue { key: number; url: string; label: string }
export interface RecipeFormValues {
    title: string; description: string; categories: Category[];
    ingredients: IngredientRowValue[]; links: LinkRowValue[];
    /** Selected groups (recipe-groups UI-058); null when the groups block is hidden, so memberships stay unchanged. */
    groups: RecipeGroup[] | null;
}
export interface RowError { name: boolean; quantity: boolean; messages: string[] }
export interface LinkError { url?: string; label?: string }
export interface RecipeFormErrors {
    title?: string; description?: string; categories?: string; ingredients?: string;
    rows: Record<number, RowError>; links: Record<number, LinkError>;
}
export const noErrors: RecipeFormErrors = { rows: {}, links: {} };

export function nextKey(rows: { key: number }[]) {
    return rows.reduce((max, row) => Math.max(max, row.key), -1) + 1;
}
export function emptyIngredient(key: number): IngredientRowValue {
    return { key, name: '', quantity: '', unit: DEFAULT_RECIPE_UNIT };
}
export function emptyLink(key: number): LinkRowValue {
    return { key, url: '', label: '' };
}
/** A row without name and quantity is ignored on save; the unit does not count (UI-017). */
export function isEmptyIngredient(row: IngredientRowValue) {
    return !row.name.trim() && !row.quantity.trim();
}
export function isEmptyLink(link: LinkRowValue) {
    return !link.url.trim() && !link.label.trim();
}

// A stored ingredient may have no quantity or unit (issue #147, «по вкусу»); until the editor redesign (step 07) such a row
// opens with an empty quantity and the default unit.
function storedIngredientRow(item: RecipeIngredient, key: number): IngredientRowValue {
    return { key, name: item.name, quantity: item.quantity === null ? '' : formatIngredientAmount(item.quantity, ''),
        unit: item.unit ?? DEFAULT_RECIPE_UNIT, stored: item };
}
export function initialRecipeFormValues(recipe?: Recipe): RecipeFormValues {
    const stored = recipe?.ingredients ?? [];
    const links = recipe?.links.length ? recipe.links : [{ url: '', label: '' }];
    return {
        title: recipe?.title ?? '', description: recipe?.description ?? '', categories: recipe?.categories ?? [],
        ingredients: [...stored.map((item, key) => storedIngredientRow(item, key)), emptyIngredient(stored.length)],
        links: links.map((link, key) => ({ key, url: link.url, label: link.label })),
        groups: recipe?.groups ?? []
    };
}

const messages = {
    titleMissing: 'Введите название блюда', titleLong: 'Название слишком длинное.', descriptionLong: 'Описание слишком длинное.',
    categories: 'Выберите хотя бы один тип блюда.', ingredients: 'Добавьте хотя бы один ингредиент',
    rowIncomplete: 'Заполните название и количество.', quantity: 'Укажите количество больше нуля.',
    nameLong: 'Название ингредиента слишком длинное.', duplicate: 'Этот ингредиент уже добавлен.',
    url: 'Введите ссылку, начинающуюся с http:// или https://', labelLong: 'Название ссылки слишком длинное.'
};

function validateRows(rows: IngredientRowValue[], errors: RecipeFormErrors) {
    const filled = rows.filter(row => !isEmptyIngredient(row));
    const entry = rows.at(-1);
    if (filled.length === 0 && entry) {
        errors.ingredients = messages.ingredients;
        errors.rows[entry.key] = { name: true, quantity: true, messages: [] };
    }
    const seen = new Set<string>();
    const selections: RecipeIngredientSelection[] = [];
    for (const row of filled) {
        const name = row.name.trim();
        const quantityText = row.quantity.trim();
        const quantity = quantityText ? parseRowQuantity(row, quantityText) : null;
        const error: RowError = { name: !name, quantity: !quantityText, messages: [] };
        if (!name || !quantityText) error.messages.push(messages.rowIncomplete);
        if (quantityText && quantity === null) { error.quantity = true; error.messages.push(messages.quantity); }
        if (name && !ingredientNameSchema.safeParse(name).success) { error.name = true; error.messages.push(messages.nameLong); }
        else if (name && seen.has(name.toLowerCase())) { error.name = true; error.messages.push(messages.duplicate); }
        if (name) seen.add(name.toLowerCase());
        if (error.messages.length > 0 || quantity === null) errors.rows[row.key] = error;
        else selections.push(toIngredientSelection({ name, quantity, unit: row.unit }, row.stored));
    }
    return selections;
}

// A row with a stored quantity may hold more than 5 characters (e.g. "1234,56"); it is judged only by > 0, also after
// being shortened (UI-039). Typed text cannot exceed 5 characters (UI-045).
function parseRowQuantity(row: IngredientRowValue, text: string) {
    return row.stored && text.length > INGREDIENT_QUANTITY_MAX_LENGTH ? parseIngredientAmount(text) : parseIngredientQuantity(text);
}

/** Validates the form on submit. Limits come from `recipeDraftSchema`; messages are per field and never mention bytes. */
export function validateRecipeForm(values: RecipeFormValues): { draft: RecipeDraft } | { errors: RecipeFormErrors } {
    const errors: RecipeFormErrors = { rows: {}, links: {} };
    const ingredients = validateRows(values.ingredients, errors);
    const links = values.links.filter(link => !isEmptyLink(link));
    const parsed = recipeDraftSchema.safeParse({
        title: values.title, description: values.description, category_ids: values.categories.map(category => category.id),
        ingredients, links: links.map(({ url, label }) => ({ url, label })),
        ...(values.groups && { group_ids: values.groups.map(group => group.id) })
    });
    for (const issue of parsed.success ? [] : parsed.error.issues) {
        const [field, index, part] = issue.path;
        if (field === 'title') errors.title ??= values.title.trim() ? messages.titleLong : messages.titleMissing;
        else if (field === 'description') errors.description = messages.descriptionLong;
        else if (field === 'category_ids') errors.categories = messages.categories;
        else if (field === 'links' && typeof index === 'number') {
            const key = links[index].key;
            errors.links[key] = { ...errors.links[key], ...(part === 'label' ? { label: messages.labelLong } : { url: messages.url }) };
        }
    }
    const hasErrors = errors.title || errors.description || errors.categories || errors.ingredients
        || Object.keys(errors.rows).length > 0 || Object.keys(errors.links).length > 0;
    if (hasErrors || !parsed.success) return { errors };
    return { draft: parsed.data };
}

/** URL error of one link pair by the same rule as on submit; an empty URL has none (create-dish-v2-v3 UI-046, blur and re-check). */
export function linkUrlError(link: LinkRowValue): string | undefined {
    return link.url.trim() && !isRecipeLinkUrl(link.url) ? messages.url : undefined;
}

/**
 * Quantity text after inserting `inserted` between `before` and `after` (UI-045): only digits and one decimal comma or
 * dot are entered, cut so the value stays within the limit. Text already present is kept as is (stored values, UI-039).
 */
export function insertQuantityText(before: string, inserted: string, after: string) {
    let separator = /[.,]/.test(before + after);
    let accepted = '';
    for (const char of inserted) {
        if (char >= '0' && char <= '9') accepted += char;
        else if ((char === ',' || char === '.') && !separator) { accepted += char; separator = true; }
    }
    accepted = accepted.slice(0, Math.max(0, INGREDIENT_QUANTITY_MAX_LENGTH - before.length - after.length));
    return { value: before + accepted + after, caret: before.length + accepted.length };
}
/** Quantity after the browser changed `previous` into `next`; only the inserted part is filtered (UI-045). */
export function changeQuantityText(previous: string, next: string) {
    let start = 0;
    while (start < previous.length && start < next.length && previous[start] === next[start]) start++;
    let end = 0;
    while (end < previous.length - start && end < next.length - start
        && previous[previous.length - 1 - end] === next[next.length - 1 - end]) end++;
    return insertQuantityText(previous.slice(0, start), next.slice(start, next.length - end), previous.slice(previous.length - end));
}

/** The list with `item` added, or without it when an item with the same `id` is present (multiselect toggle). */
export function toggleById<T extends { id: string }>(list: T[], item: T) {
    return list.some(entry => entry.id === item.id) ? list.filter(entry => entry.id !== item.id) : [...list, item];
}

/** Joins the ids of the descriptions that are present into an `aria-describedby` value. */
export function describedBy(...ids: (string | false | undefined)[]) {
    return ids.filter(Boolean).join(' ') || undefined;
}

/**
 * Whether two validated drafts store the same recipe (issue #57). Categories and groups are sets; ingredients and links
 * keep their visible order. An absent and a null group list both leave memberships unchanged, so they are equal.
 */
export function isSameRecipeDraft(a: RecipeDraft, b: RecipeDraft) {
    return a.title === b.title && a.description === b.description && sameSet(a.category_ids, b.category_ids)
        && sameGroups(a.group_ids, b.group_ids) && sameList(a.ingredients, b.ingredients, sameIngredient)
        && sameList(a.links, b.links, (x, y) => x.url === y.url && x.label === y.label);
}
function sameSet(a: string[], b: string[]) {
    const set = new Set(a);
    return a.length === b.length && b.every(value => set.has(value));
}
function sameGroups(a: string[] | null | undefined, b: string[] | null | undefined) {
    return a == null || b == null ? a == null && b == null : sameSet(a, b);
}
function sameList<T>(a: T[], b: T[], same: (x: T, y: T) => boolean) {
    return a.length === b.length && a.every((item, index) => same(item, b[index]));
}
function sameIngredient(x: RecipeIngredientSelection, y: RecipeIngredientSelection) {
    const sameRef = 'id' in x ? 'id' in y && x.id === y.id : 'name' in y && x.name === y.name;
    return sameRef && x.quantity === y.quantity && x.unit === y.unit;
}
