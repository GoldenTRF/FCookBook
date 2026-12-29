import { z } from 'zod';
import { RECIPE_SERVINGS_MAX } from './recipe-rules';
import {
    WIZARD_COOKING_TIMES, WIZARD_STAGES, type WizardDraft, type WizardDraftStorage, type WizardStage, type WizardState
} from '../types/recipe-wizard';

/**
 * The local draft of the create-recipe wizard (wizard UI-062, UI-063): one entry per account on this device, holding
 * every value except the photo, the current stage and the time of the last change. A missing, corrupt, wrongly shaped
 * or other-version entry is no draft and is removed. Storage failures are ignored; nothing here throws.
 */

/** Bump when the stored shape changes; entries of any other version are discarded. */
export const WIZARD_DRAFT_VERSION = 1;

export function wizardDraftKey(userId: string): string {
    return `fcookbook:recipe-wizard-draft:${userId}`;
}

function browserStorage(): WizardDraftStorage | null {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
}

const id = z.string().min(1);
const rowSchema = z.object({
    id, name: z.string(), quantity: z.string(), unit: z.string().nullable(), isToTaste: z.boolean(),
    isOptional: z.boolean(), note: z.string().nullable()
});
const stateSchema = z.object({
    title: z.string(),
    categoryIds: z.array(z.string()),
    groupIds: z.array(z.string()),
    cookingTime: z.union([z.null(), ...WIZARD_COOKING_TIMES.map(value => z.literal(value))]),
    servings: z.number().int().min(1).max(RECIPE_SERVINGS_MAX),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    description: z.string(),
    ingredients: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('ungrouped'), rows: z.array(rowSchema) }),
        z.object({ kind: z.literal('grouped'), groups: z.array(z.object({ id, name: z.string(), rows: z.array(rowSchema) })) })
    ]),
    steps: z.array(z.object({ id, title: z.string(), body: z.string() })),
    visibility: z.enum(['private', 'public']),
    links: z.array(z.object({ id, url: z.string(), label: z.string() }))
});
const draftSchema = z.object({
    version: z.literal(WIZARD_DRAFT_VERSION),
    stage: z.enum(WIZARD_STAGES),
    savedAt: z.string().refine(value => !Number.isNaN(Date.parse(value))),
    state: stateSchema
});

const isBlank = (value: string) => value.trim() === '';

/** Whether the state holds nothing worth keeping (no draft is stored or offered for it). The photo does not count. */
export function isWizardStateEmpty(state: WizardState): boolean {
    const { ingredients } = state;
    return isBlank(state.title) && isBlank(state.description) && state.categoryIds.length === 0
        && state.groupIds.length === 0 && state.cookingTime === null && state.servings === 1
        && state.difficulty === 'medium' && state.visibility === 'private'
        && ingredients.kind === 'ungrouped' && ingredients.rows.length === 0
        && state.steps.every(step => isBlank(step.title) && isBlank(step.body))
        && state.links.every(link => isBlank(link.url) && isBlank(link.label));
}

export function deleteWizardDraft(userId: string, storage: WizardDraftStorage | null = browserStorage()): void {
    if (!userId || !storage) return;
    try {
        storage.removeItem(wizardDraftKey(userId));
    } catch {
        // Nothing more can be done; a later read discards what it cannot use.
    }
}

/** Writes the draft of the user; an empty state removes it instead. A failed write (quota, unavailable) is ignored. */
export function saveWizardDraft(
    userId: string, state: WizardState, stage: WizardStage, now: Date, storage: WizardDraftStorage | null = browserStorage()
): void {
    if (!userId || !storage) return;
    if (isWizardStateEmpty(state)) {
        deleteWizardDraft(userId, storage);
        return;
    }
    const { hasPhoto, ...values } = state;
    void hasPhoto;
    try {
        storage.setItem(wizardDraftKey(userId), JSON.stringify({
            version: WIZARD_DRAFT_VERSION, stage, savedAt: now.toISOString(), state: values
        }));
    } catch {
        // The draft then lasts only while the wizard is open.
    }
}

/** The user's non-empty draft, or null; an unusable entry is removed. The restored state has no photo. */
export function loadWizardDraft(userId: string, storage: WizardDraftStorage | null = browserStorage()): WizardDraft | null {
    if (!userId || !storage) return null;
    let raw: string | null;
    try {
        raw = storage.getItem(wizardDraftKey(userId));
    } catch {
        return null;
    }
    if (raw === null) return null;
    let parsed: unknown = null;
    try {
        parsed = JSON.parse(raw);
    } catch {
        // Corrupt JSON is handled as a wrong shape below.
    }
    const result = draftSchema.safeParse(parsed);
    if (!result.success) {
        deleteWizardDraft(userId, storage);
        return null;
    }
    const state: WizardState = { ...result.data.state, hasPhoto: false };
    if (isWizardStateEmpty(state)) {
        deleteWizardDraft(userId, storage);
        return null;
    }
    return { state, stage: result.data.stage, savedAt: new Date(result.data.savedAt) };
}

const pad = (value: number) => String(value).padStart(2, '0');

/** «ЧЧ:ММ» for a time on the same local day as `now`, else «ДД.ММ.ГГГГ ЧЧ:ММ» (UI-063). */
export function formatDraftTime(savedAt: Date, now: Date): string {
    const time = `${pad(savedAt.getHours())}:${pad(savedAt.getMinutes())}`;
    const sameDay = savedAt.getFullYear() === now.getFullYear() && savedAt.getMonth() === now.getMonth()
        && savedAt.getDate() === now.getDate();
    return sameDay ? time : `${pad(savedAt.getDate())}.${pad(savedAt.getMonth() + 1)}.${savedAt.getFullYear()} ${time}`;
}
