import type { RecipeDifficulty } from './recipes';

/**
 * State of the create-recipe wizard (issue #188, specs create-recipe-wizard.md, create-recipe-ingredients.md,
 * create-recipe-steps.md). Values are kept as the user typed them; trimming and parsing happen in validation and in
 * `toFullRecipeDraft`. Every list item has a client id (stable across edits) that names its field targets.
 */

/** The four stages in tab order: «Основное», «Состав», «Шаги», «Готово». */
export const WIZARD_STAGES = ['main', 'ingredients', 'steps', 'done'] as const;
export type WizardStage = typeof WIZARD_STAGES[number];

/** Saved values of the time list (UI-047): null is «Не указано» / no time, 120 is «120+ мин». */
export const WIZARD_COOKING_TIMES = [15, 30, 60, 90, 120] as const;
export type WizardPresetCookingTime = typeof WIZARD_COOKING_TIMES[number];
/**
 * A preset of the time list, null (no time), or, for a recipe opened for editing (#197), its stored whole number of minutes
 * outside the list (1–10080, e.g. 45); such a value is kept and saved unchanged.
 */
export type WizardCookingTime = WizardPresetCookingTime | number | null;

/** «Только я» (default) or «Все пользователи» (UI-056). */
export type WizardVisibility = 'private' | 'public';

export interface WizardIngredientRow {
    id: string;
    name: string;
    /** Quantity as typed, e.g. «0,5»; '' when empty. Ignored when `isToTaste`. */
    quantity: string;
    /**
     * A unit of the wizard list, or null for «—». A recipe opened for editing (#197) may hold a stored unit outside the list
     * (e.g. «стакан»); it is kept and saved unchanged. Ignored when `isToTaste`.
     */
    unit: string | null;
    /** «по вкусу»: no quantity and no unit are saved. */
    isToTaste: boolean;
    /** The «необязательно» tag. */
    isOptional: boolean;
    /** Note text, or null when the note field is not shown. */
    note: string | null;
    /**
     * Only on a row of a recipe opened for editing (#197) whose stored quantity does not fit the typed rule (e.g. 1234.5,
     * longer than 5 characters): the text it opened with and the exact stored number. While `quantity` equals `text`, the
     * quantity passes by the "> 0" rule only and `value` is saved unchanged; once edited, the usual rule applies.
     */
    storedQuantity?: { text: string; value: number };
}

export interface WizardIngredientGroup {
    id: string;
    name: string;
    rows: WizardIngredientRow[];
}

/** Ungrouped (one block, no header) or grouped (one block per group); never both (ingredients UI-002). */
export type WizardIngredients =
    | { kind: 'ungrouped'; rows: WizardIngredientRow[] }
    | { kind: 'grouped'; groups: WizardIngredientGroup[] };

export interface WizardStep { id: string; title: string; body: string }

export interface WizardLink { id: string; url: string; label: string }

export interface WizardState {
    title: string;
    /** Whether a photo is chosen. The file itself lives outside the state and is never in the draft. */
    hasPhoto: boolean;
    /** Dish type ids (`RECIPE_CATEGORY_IDS`). */
    categoryIds: string[];
    /** The user's recipe group ids («Положить в группу»). */
    groupIds: string[];
    cookingTime: WizardCookingTime;
    /** 1–100, a new recipe starts at 1. */
    servings: number;
    /** A new recipe starts at 'medium'. */
    difficulty: RecipeDifficulty;
    description: string;
    ingredients: WizardIngredients;
    steps: WizardStep[];
    visibility: WizardVisibility;
    links: WizardLink[];
}

/**
 * Focus target of an error: the id of a field (or of the element an error is tied to).
 * - `ingredients`: the first Quick Entry (no ingredients at all);
 * - `ingredient:<rowId>:name|quantity|note`, `group:<groupId>:name`, `group:<groupId>:rows` (its Quick Entry);
 * - `step:<stepId>:title|body`, `link:<linkId>:url|label`.
 */
export type WizardFieldId =
    | 'title' | 'categories' | 'description' | 'ingredients'
    | `ingredient:${string}:${'name' | 'quantity' | 'note'}`
    | `group:${string}:${'name' | 'rows'}`
    | `step:${string}:${'title' | 'body'}`
    | `link:${string}:${'url' | 'label'}`;

export interface WizardFieldError {
    stage: WizardStage;
    field: WizardFieldId;
    /** Text shown under the field. */
    message: string;
    /** Item text of the error summary: «<field> — <message>». */
    summary: string;
}

/** Result of a full save check (UI-030, UI-031): errors in stage and field order. */
export interface WizardValidationResult {
    errors: WizardFieldError[];
    /** The first stage with errors in tab order, or null when the state can be saved. */
    firstInvalidStage: WizardStage | null;
}

/** The error summary (UI-032); null when there are no errors (UI-034). */
export interface WizardErrorSummary {
    title: string;
    items: { stage: WizardStage; field: WizardFieldId; text: string }[];
}

/** A restored local draft (UI-062). */
export interface WizardDraft {
    state: WizardState;
    stage: WizardStage;
    /** Time of the last change. */
    savedAt: Date;
}

/** The part of `Storage` the draft needs; `localStorage` fits. */
export interface WizardDraftStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

/**
 * The edit-mode target of a draft (#197): the recipe being edited and its state as opened. An edit draft is kept per user
 * and recipe, and only while the state differs from `baseline` (the photo aside, which no draft holds).
 */
export interface WizardDraftEdit {
    recipeId: string;
    baseline: WizardState;
}
