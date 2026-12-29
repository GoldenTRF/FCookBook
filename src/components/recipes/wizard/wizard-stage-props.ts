import type { Dispatch, SetStateAction } from 'react';
import type { Category, RecipeGroupSummary } from '@/types/recipes';
import type { WizardFieldError, WizardState } from '@/types/recipe-wizard';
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
    /** The held option reads; opening a list issues no request. */
    lists: WizardLists;
}
