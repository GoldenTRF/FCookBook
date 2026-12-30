import {
    FULL_INGREDIENT_NAME_MAX_LENGTH, INGREDIENT_GROUP_NAME_MAX_LENGTH, INGREDIENT_NOTE_MAX_LENGTH, LINK_LABEL_MAX_LENGTH,
    RECIPE_DESCRIPTION_MAX_LENGTH, RECIPE_STEP_BODY_MAX_LENGTH, RECIPE_STEP_TITLE_MAX_LENGTH, RECIPE_TITLE_MAX_LENGTH,
    isRecipeLinkUrl, parseIngredientQuantity
} from './recipe-rules';
import type { FullRecipeDraft, RecipeCreateOptions, RecipeDraftIngredient } from '../types/recipes';
import {
    WIZARD_STAGES, type WizardErrorSummary, type WizardFieldError, type WizardFieldId, type WizardIngredientGroup,
    type WizardIngredientRow, type WizardStage, type WizardState, type WizardStep, type WizardValidationResult
} from '../types/recipe-wizard';

/**
 * Validation of the create-recipe wizard (issue #188): «Далее» per stage (wizard UI-027), the full save check
 * (UI-030, UI-031), the error summary (UI-032, UI-034) and the mapping to the save draft. Pure, no I/O. Lengths are
 * counted on trimmed values with `String.length`, as `fullRecipeDraftSchema` does.
 */

let idCount = 0;
/**
 * A client id unique within the page and across restored drafts (steps, ingredient rows and groups, links). It does not use
 * `crypto.randomUUID()`, which is missing in insecure contexts (plain HTTP on the local network).
 */
export function createWizardId(): string {
    idCount += 1;
    return `${Date.now().toString(36)}-${idCount}`;
}

/** An empty step (steps UI-002, UI-004, UI-025). */
export function createWizardStep(body = ''): WizardStep {
    return { id: createWizardId(), title: '', body };
}

/** A new recipe opens «Шаги» with one empty step (steps UI-002); an emptied list stays empty (UI-003). */
export function createInitialWizardState(): WizardState {
    return {
        title: '', hasPhoto: false, categoryIds: [], groupIds: [], cookingTime: null, servings: 1, difficulty: 'medium',
        description: '', ingredients: { kind: 'ungrouped', rows: [] }, steps: [createWizardStep()], visibility: 'private', links: []
    };
}

/** The title's first letter as a capital, the rest unchanged (#101); leading whitespace is kept. */
export function capitalizeFirstLetter(value: string): string {
    const index = value.search(/\S/);
    if (index < 0) return value;
    return value.slice(0, index) + value.charAt(index).toUpperCase() + value.slice(index + 1);
}

/** The Russian word form for a whole count: `one` (1, 21; not 11), `few` (2–4, 22; not 12–14), `many` otherwise. */
export function pluralizeRu(count: number, forms: { one: string; few: string; many: string }): string {
    const lastTwo = count % 100;
    const last = count % 10;
    if (last === 1 && lastTwo !== 11) return forms.one;
    if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return forms.few;
    return forms.many;
}

/** «поле» / «поля» / «полей» for a count. */
export function pluralizeFields(count: number): string {
    return pluralizeRu(count, { one: 'поле', few: 'поля', many: 'полей' });
}

/**
 * The number of a row's quantity text, or null when invalid. An edited recipe's stored quantity (#197) counts while its
 * text is unchanged, by the "> 0" rule only; otherwise the typed rule of `parseIngredientQuantity` applies.
 */
function rowQuantity(row: WizardIngredientRow): number | null {
    const stored = row.storedQuantity;
    if (stored !== undefined && row.quantity.trim() === stored.text) return stored.value > 0 ? stored.value : null;
    return parseIngredientQuantity(row.quantity);
}

function fieldError(stage: WizardStage, field: WizardFieldId, message: string, summary: string): WizardFieldError {
    return { stage, field, message, summary };
}

function checkMain(state: WizardState): WizardFieldError[] {
    const errors: WizardFieldError[] = [];
    const title = state.title.trim();
    if (title.length === 0) {
        errors.push(fieldError('main', 'title', 'Введите название рецепта', 'Название — обязательное поле'));
    } else if (title.length > RECIPE_TITLE_MAX_LENGTH) {
        const text = `Название — не длиннее ${RECIPE_TITLE_MAX_LENGTH} символов`;
        errors.push(fieldError('main', 'title', text, text));
    }
    if (state.categoryIds.length === 0) {
        errors.push(fieldError('main', 'categories', 'Выберите хотя бы один тип блюда', 'Тип блюда — выберите хотя бы один'));
    }
    if (state.description.trim().length > RECIPE_DESCRIPTION_MAX_LENGTH) {
        const text = `Описание — не длиннее ${RECIPE_DESCRIPTION_MAX_LENGTH} символов`;
        errors.push(fieldError('main', 'description', text, text));
    }
    return errors;
}

/** Ingredient rows of one block (a group, or the whole ungrouped list), each with its 1-based position in the list. */
function checkRows(
    rows: readonly WizardIngredientRow[], firstPosition: number, grouped: boolean, errors: WizardFieldError[]
): void {
    const seen = new Set<string>();
    rows.forEach((row, index) => {
        const label = `Ингредиент ${firstPosition + index}`;
        const name = row.name.trim();
        const nameField: WizardFieldId = `ingredient:${row.id}:name`;
        if (name.length === 0) {
            errors.push(fieldError('ingredients', nameField, 'Введите название ингредиента', `${label} — введите название`));
        } else if (name.length > FULL_INGREDIENT_NAME_MAX_LENGTH) {
            errors.push(fieldError('ingredients', nameField,
                `Название — не больше ${FULL_INGREDIENT_NAME_MAX_LENGTH} символов (сейчас ${name.length})`,
                `${label} — название не больше ${FULL_INGREDIENT_NAME_MAX_LENGTH} символов`));
        } else {
            const key = name.toLowerCase();
            if (seen.has(key)) {
                const message = grouped ? 'Такой ингредиент уже есть в этой группе' : 'Такой ингредиент уже есть в списке';
                errors.push(fieldError('ingredients', nameField, message, `${label} — ${message.toLowerCase()}`));
            }
            seen.add(key);
        }
        if (!row.isToTaste && row.quantity.trim() !== '' && rowQuantity(row) === null) {
            errors.push(fieldError('ingredients', `ingredient:${row.id}:quantity`,
                'Количество — число больше 0, до 5 символов', `${label} — количество: число больше 0, до 5 символов`));
        }
        if (row.note !== null && row.note.trim().length > INGREDIENT_NOTE_MAX_LENGTH) {
            errors.push(fieldError('ingredients', `ingredient:${row.id}:note`,
                `Примечание — не больше ${INGREDIENT_NOTE_MAX_LENGTH} символов`,
                `${label} — примечание не больше ${INGREDIENT_NOTE_MAX_LENGTH} символов`));
        }
    });
}

function checkGroup(group: WizardIngredientGroup, position: number, firstRow: number, errors: WizardFieldError[]): void {
    const label = `Группа ${position}`;
    const name = group.name.trim();
    if (name.length === 0) {
        errors.push(fieldError('ingredients', `group:${group.id}:name`, 'Введите название группы', `${label} — введите название`));
    } else if (name.length > INGREDIENT_GROUP_NAME_MAX_LENGTH) {
        errors.push(fieldError('ingredients', `group:${group.id}:name`,
            `Название группы — не больше ${INGREDIENT_GROUP_NAME_MAX_LENGTH} символов (сейчас ${name.length})`,
            `${label} — название не больше ${INGREDIENT_GROUP_NAME_MAX_LENGTH} символов`));
    }
    checkRows(group.rows, firstRow, true, errors);
    if (group.rows.length === 0) {
        errors.push(fieldError('ingredients', `group:${group.id}:rows`,
            'Добавьте в группу хотя бы один ингредиент', `${label} — добавьте хотя бы один ингредиент`));
    }
}

function checkIngredients(state: WizardState): WizardFieldError[] {
    const errors: WizardFieldError[] = [];
    const { ingredients } = state;
    const rowCount = ingredients.kind === 'ungrouped'
        ? ingredients.rows.length
        : ingredients.groups.reduce((sum, group) => sum + group.rows.length, 0);
    if (rowCount === 0) {
        errors.push(fieldError('ingredients', 'ingredients', 'Добавьте хотя бы один ингредиент', 'Ингредиенты — добавьте хотя бы один'));
    }
    if (ingredients.kind === 'ungrouped') {
        checkRows(ingredients.rows, 1, false, errors);
    } else {
        let firstRow = 1;
        ingredients.groups.forEach((group, index) => {
            checkGroup(group, index + 1, firstRow, errors);
            firstRow += group.rows.length;
        });
    }
    return errors;
}

/** Step rules of the full save (steps UI-012, UI-017, UI-018); «Далее» does not run them. */
function checkSteps(state: WizardState): WizardFieldError[] {
    const errors: WizardFieldError[] = [];
    state.steps.forEach((step, index) => {
        const position = index + 1;
        if (step.title.trim().length > RECIPE_STEP_TITLE_MAX_LENGTH) {
            errors.push(fieldError('steps', `step:${step.id}:title`, `Не больше ${RECIPE_STEP_TITLE_MAX_LENGTH} символов`,
                `Название шага ${position} — не длиннее ${RECIPE_STEP_TITLE_MAX_LENGTH} символов`));
        }
        if (step.body.trim().length > RECIPE_STEP_BODY_MAX_LENGTH) {
            errors.push(fieldError('steps', `step:${step.id}:body`, `Сократите шаг до ${RECIPE_STEP_BODY_MAX_LENGTH} символов`,
                `Описание шага ${position} — не длиннее ${RECIPE_STEP_BODY_MAX_LENGTH} символов`));
        }
    });
    return errors;
}

const isEmptyLink = (link: { url: string; label: string }) => link.url.trim() === '' && link.label.trim() === '';

/** Link rules of the full save (UI-058, UI-059, inherited create-dish-v2-v3 UI-046); fully empty rows are dropped. */
function checkLinks(state: WizardState): WizardFieldError[] {
    const errors: WizardFieldError[] = [];
    state.links.forEach((link, index) => {
        if (isEmptyLink(link)) return;
        const position = index + 1;
        if (!isRecipeLinkUrl(link.url)) {
            errors.push(fieldError('done', `link:${link.id}:url`, 'Введите ссылку, начинающуюся с http:// или https://',
                `Ссылка ${position} — начинается с http:// или https://`));
        }
        if (link.label.trim().length > LINK_LABEL_MAX_LENGTH) {
            errors.push(fieldError('done', `link:${link.id}:label`, `Название ссылки — не больше ${LINK_LABEL_MAX_LENGTH} символов`,
                `Название ссылки ${position} — не длиннее ${LINK_LABEL_MAX_LENGTH} символов`));
        }
    });
    return errors;
}

/**
 * The «Далее» check of one stage (UI-027): «Основное» and «Состав» run their rules; «Шаги» checks nothing
 * (steps UI-018) and «Готово» has no «Далее». Errors are in visual order; the first one is the focus target (UI-028).
 */
export function checkWizardStage(state: WizardState, stage: WizardStage): WizardFieldError[] {
    if (stage === 'main') return checkMain(state);
    if (stage === 'ingredients') return checkIngredients(state);
    return [];
}

/** The full save check of all four stages (UI-030, UI-031), errors in stage and field order. */
export function checkWizard(state: WizardState): WizardValidationResult {
    const errors = [...checkMain(state), ...checkIngredients(state), ...checkSteps(state), ...checkLinks(state)];
    const firstInvalidStage = WIZARD_STAGES.find(stage => errors.some(error => error.stage === stage)) ?? null;
    return { errors, firstInvalidStage };
}

/** The summary for the current errors (UI-032), rebuilt as errors change; null when none are left (UI-034). */
export function buildErrorSummary(errors: readonly WizardFieldError[]): WizardErrorSummary | null {
    if (errors.length === 0) return null;
    return {
        title: `Не удалось сохранить: исправьте ${errors.length} ${pluralizeFields(errors.length)}`,
        items: errors.map(error => ({ stage: error.stage, field: error.field, text: error.summary }))
    };
}

function toDraftIngredient(row: WizardIngredientRow, group: number | null): RecipeDraftIngredient {
    return {
        name: row.name.trim(),
        quantity: row.isToTaste || row.quantity.trim() === '' ? null : rowQuantity(row),
        unit: row.isToTaste ? null : row.unit,
        note: row.note?.trim() ?? '',
        is_optional: row.isOptional,
        is_to_taste: row.isToTaste,
        group
    };
}

/**
 * The save draft of a state that passed `checkWizard`: trimmed texts, groups by position, «по вкусу» without amount,
 * unit null for «—», fully empty steps and links dropped (steps UI-019, wizard UI-053).
 */
export function toFullRecipeDraft(state: WizardState): FullRecipeDraft {
    const { ingredients } = state;
    return {
        title: state.title.trim(),
        description: state.description.trim(),
        category_ids: [...state.categoryIds],
        group_ids: [...state.groupIds],
        cooking_time_minutes: state.cookingTime,
        servings: state.servings,
        difficulty: state.difficulty,
        ingredient_groups: ingredients.kind === 'grouped' ? ingredients.groups.map(group => ({ name: group.name.trim() })) : [],
        ingredients: ingredients.kind === 'grouped'
            ? ingredients.groups.flatMap((group, index) => group.rows.map(row => toDraftIngredient(row, index)))
            : ingredients.rows.map(row => toDraftIngredient(row, null)),
        steps: state.steps
            .map(step => ({ title: step.title.trim(), body: step.body.trim() }))
            .filter(step => step.title !== '' || step.body !== ''),
        links: state.links.filter(link => !isEmptyLink(link)).map(link => ({ url: link.url.trim(), label: link.label.trim() }))
    };
}

/** Visibility as the create option: «Все пользователи» publishes in the same save (UI-056, ADR 0016). */
export function toRecipeCreateOptions(state: WizardState): RecipeCreateOptions {
    return { publish: state.visibility === 'public' };
}
