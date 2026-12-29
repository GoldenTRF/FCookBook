import type { WizardEditContext } from './wizard-stage-props';

/** A stored photo kept in edit mode; `url` is null while its image cannot be shown (not signed yet or signing failed). */
export interface WizardStoredPhoto {
    url: string | null;
}

/** The stored photo of a recipe opened for editing while it is kept (create-recipe-wizard-edit UI-009); null otherwise. */
export function keptStoredPhoto(hasPhoto: boolean, edit: WizardEditContext | undefined): WizardStoredPhoto | null {
    return hasPhoto && edit ? { url: edit.storedPhotoUrl } : null;
}
