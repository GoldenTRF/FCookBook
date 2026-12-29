import { parseIngredientQuantity } from './recipe-rules';
import { createWizardId, toFullRecipeDraft } from './recipe-wizard-validation';
import type { FullRecipeDraft, Recipe, RecipeIngredient } from '../types/recipes';
import type { WizardIngredientRow, WizardIngredients, WizardState } from '../types/recipe-wizard';

/**
 * Edit mode of the recipe wizard (issue #197): opening a stored recipe as a wizard state, detecting changes against the
 * opened recipe and building the update. Pure, no I/O. A recipe saved before 0.5.0 (no steps, groups or notes, a unit or
 * cooking time outside the wizard lists) opens with its values kept, and they are saved unchanged.
 */

/**
 * A stored quantity as the user would type it: decimal comma, no trailing zeros, never an exponent («0,5», «2»,
 * «0,0000001»). The digits are those of the shortest representation of the number.
 */
function formatQuantity(quantity: number): string {
    const [mantissa, exponentText] = String(quantity).split('e');
    const exponent = exponentText === undefined ? 0 : Number(exponentText);
    const [whole, fraction = ''] = mantissa.split('.');
    const digits = whole + fraction;
    const point = whole.length + exponent;
    const plain = point <= 0
        ? `0.${'0'.repeat(-point)}${digits}`
        : point >= digits.length ? digits + '0'.repeat(point - digits.length) : `${digits.slice(0, point)}.${digits.slice(point)}`;
    return plain.replace('.', ',');
}

function toRow(ingredient: RecipeIngredient): WizardIngredientRow {
    const text = ingredient.is_to_taste || ingredient.quantity === null ? '' : formatQuantity(ingredient.quantity);
    const row: WizardIngredientRow = {
        id: createWizardId(),
        name: ingredient.name,
        quantity: text,
        // null is «—»; a unit outside the wizard list is kept as stored.
        unit: ingredient.is_to_taste ? null : ingredient.unit,
        isToTaste: ingredient.is_to_taste,
        isOptional: ingredient.is_optional,
        note: ingredient.note === '' ? null : ingredient.note
    };
    // A quantity that the typed rule would reject (e.g. longer than 5 characters) is kept and saved unchanged.
    if (text !== '' && ingredient.quantity !== null && parseIngredientQuantity(text) !== ingredient.quantity) {
        row.storedQuantity = { text, value: ingredient.quantity };
    }
    return row;
}

function toIngredients(recipe: Recipe): WizardIngredients {
    const groupIds = new Set(recipe.ingredient_groups.map(group => group.id));
    const ungrouped = recipe.ingredients.filter(item => item.group_id === null || !groupIds.has(item.group_id)).map(toRow);
    if (recipe.ingredient_groups.length === 0) return { kind: 'ungrouped', rows: ungrouped };
    const groups = recipe.ingredient_groups.map(group => ({
        id: createWizardId(),
        name: group.name,
        rows: recipe.ingredients.filter(item => item.group_id === group.id).map(toRow)
    }));
    // Legacy mixed recipe: the ungrouped ingredients lead in an unnamed group, which validation asks to name.
    return { kind: 'grouped', groups: ungrouped.length > 0 ? [{ id: createWizardId(), name: '', rows: ungrouped }, ...groups] : groups };
}

/**
 * The wizard state of a stored recipe. «Положить в группу» shows the creator's own groups; another editor (an approved
 * administrator) gets none, because only the creator manages memberships. A recipe without steps opens with none.
 */
export function recipeToWizardState(recipe: Recipe, options: { isCreator: boolean }): WizardState {
    return {
        title: recipe.title,
        hasPhoto: recipe.image_full_path !== null || recipe.image_thumb_path !== null,
        categoryIds: recipe.categories.map(category => category.id),
        groupIds: options.isCreator ? recipe.groups.map(group => group.id) : [],
        cookingTime: recipe.cooking_time_minutes,
        servings: recipe.servings,
        difficulty: recipe.difficulty,
        description: recipe.description,
        ingredients: toIngredients(recipe),
        steps: recipe.steps.map(step => ({ id: createWizardId(), title: step.title, body: step.body })),
        visibility: recipe.is_published ? 'public' : 'private',
        links: recipe.links.map(link => ({ id: createWizardId(), url: link.url, label: link.label }))
    };
}

const sorted = (values: string[]) => [...values].sort();
const rowValues = (row: WizardIngredientRow) => [row.name, row.quantity, row.unit, row.isToTaste, row.isOptional, row.note];

/** The values of a state in a fixed order, without client ids (object key order differs between restored and built states). */
function comparable(state: WizardState): unknown[] {
    const { ingredients } = state;
    return [
        state.title, state.hasPhoto, sorted(state.categoryIds), sorted(state.groupIds), state.cookingTime, state.servings,
        state.difficulty, state.description, state.visibility,
        ingredients.kind === 'grouped'
            ? ['grouped', ingredients.groups.map(group => [group.name, group.rows.map(rowValues)])]
            : ['ungrouped', ingredients.rows.map(rowValues)],
        state.steps.map(step => [step.title, step.body]),
        state.links.map(link => [link.url, link.label])
    ];
}

/**
 * Whether two states hold the same values: client ids are ignored, rows, groups, steps and links compare by content and
 * order, dish types and recipe groups as sets; texts compare exactly as typed. The photo flag counts.
 */
export function isSameWizardState(a: WizardState, b: WizardState): boolean {
    return JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));
}

/**
 * The update of an edited recipe: the draft of `toFullRecipeDraft`, with group_ids null for anyone but the creator
 * (memberships stay unchanged; save_recipe_v2 rejects a list from another editor with 42501), and the publication change:
 * the new status when the visibility differs from the stored one, else null (status kept).
 */
export function toRecipeUpdate(
    state: WizardState, options: { isCreator: boolean; wasPublished: boolean }
): { draft: FullRecipeDraft; publish: boolean | null } {
    const draft = toFullRecipeDraft(state);
    const publish = state.visibility === 'public';
    return {
        draft: options.isCreator ? draft : { ...draft, group_ids: null },
        publish: publish === options.wasPublished ? null : publish
    };
}
