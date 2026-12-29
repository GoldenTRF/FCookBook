import type { Dispatch, SetStateAction } from 'react';
import type { Category, RecipeGroupSummary } from '@/types/recipes';
import type { WizardUnit } from '@/lib/recipe-wizard-parse';
import type { WizardFieldError, WizardFieldId, WizardState } from '@/types/recipe-wizard';
import type { RecipeRead } from '../recipe-state';

/** The chosen photo (UI-041): the original file (the save service processes it again) and its preview object URL. */
export interface WizardPhoto {
    file: File;
    previewUrl: string;
}

/** Option lists the wizard reads once per opening (#95): dish types and the viewer's groups with their recipe counts. */
export interface WizardLists {
    categories: RecipeRead<Category[]>;
    groups: RecipeRead<RecipeGroupSummary[]>;
}

/** Edit mode (docs/ui-specs/create-recipe-wizard-edit.md): what the stages need to know about the opened recipe. */
export interface WizardEditContext {
    /** The opened recipe's stored photo, shown while `state.hasPhoto` is true and no new file is chosen (UI-009); null when it has none. */
    storedPhotoUrl: string | null;
    /** Whether the opened recipe is published (UI-014, UI-015, UI-016). */
    wasPublished: boolean;
    /** Whether the signed-in user created the recipe; «Положить в группу» shows only then (UI-008). */
    isCreator: boolean;
    /** The opened recipe's cooking time: one outside the presets stays offered until the wizard closes (UI-010). */
    storedCookingTime: number | null;
}

/** Props of every stage content component in `wizard-stages.tsx`. */
export interface WizardStageProps {
    state: WizardState;
    onStateChange: Dispatch<SetStateAction<WizardState>>;
    /** Field errors of the last check (UI-040); each stage shows its own. */
    errors: readonly WizardFieldError[];
    /** The chosen photo, kept outside `WizardState`; `state.hasPhoto` follows it. */
    photo: WizardPhoto | null;
    /** Chooses (a prepared file) or removes (null) the photo. */
    onPhotoChange(file: File | null): void;
    /** The save rejected the chosen photo (UI-055 → UI-042 Error) until another file is chosen. */
    photoRejected?: boolean;
    /** The held option reads; opening a list issues no request. */
    lists: WizardLists;
    /** A field lost focus: its error, if it has one now, shows from then on (create-recipe-ingredients UI-056). */
    onFieldBlur(field: WizardFieldId): void;
    /** The two units set most recently in this opening, newest first (create-recipe-ingredients UI-037). */
    recentUnits: readonly WizardUnit[];
    /** A unit was set on an ingredient row from the list or a chip (UI-037). */
    onUnitUsed(unit: WizardUnit): void;
    /** UI-003: the group that received the earlier ungrouped rows; its hint shows until it has a name. Held for the opening, not in the draft. */
    hintGroupId: string | null;
    onHintGroupChange(groupId: string | null): void;
    /** Present only in edit mode. */
    edit?: WizardEditContext;
}
