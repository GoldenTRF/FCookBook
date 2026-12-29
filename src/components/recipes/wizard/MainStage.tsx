import { Folder, Utensils } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useViewport } from '@/hooks/useViewport';
import { RECIPE_GROUP_RECIPE_LIMIT, isRecipeGroupFull } from '@/lib/recipe-group-rules';
import { RECIPE_TITLE_MAX_LENGTH } from '@/lib/recipe-rules';
import { capitalizeFirstLetter } from '@/lib/recipe-wizard-validation';
import { FieldGroup, WizardFieldMessage, WizardLabel, wizardInputClass } from './wizard-field';
import { fieldErrorMessage } from './wizard-focus';
import { WizardDescriptionField } from './WizardDescriptionField';
import { WizardDifficulty } from './WizardDifficulty';
import { WizardMultiSelect } from './WizardMultiSelect';
import { WizardPhotoField } from './WizardPhotoField';
import { WizardServingsStepper } from './WizardServingsStepper';
import { WizardTimeSelect } from './WizardTimeSelect';
import type { WizardStageProps } from './wizard-stage-props';
import { keptStoredPhoto } from './wizard-stored-photo';

const titleId = 'wizard-title';
const titleErrorId = 'wizard-title-error';
/** Focus target of the `categories` error (phase 4). */
const categoriesId = 'wizard-categories';
// recipe-groups UI-057: the group search shows only from this many groups (UI-046).
const GROUP_SEARCH_FROM = 8;

/**
 * Stage «Основное» (create-recipe-wizard UI-035…UI-051): four Field Group blocks. A new recipe always shows the groups field
 * (the creator is the viewer); in edit mode only the creator sees it (create-recipe-wizard-edit UI-008).
 */
export function MainStage({ state, onStateChange, errors, photo, onPhotoChange, photoRejected = false, lists, edit }: WizardStageProps) {
    const desktop = useViewport() === 'desktop';
    const showGroups = edit?.isCreator ?? true;
    const titleError = fieldErrorMessage(errors, 'title');
    return <>
        <FieldGroup>
            <div className="flex flex-col gap-2">
                <WizardLabel htmlFor={titleId} required>Название</WizardLabel>
                {/* UI-038, UI-039: at most 50 characters (typed or pasted) and a capital first letter. */}
                <Input id={titleId} required value={state.title} maxLength={RECIPE_TITLE_MAX_LENGTH}
                    placeholder="Например, Творожная запеканка" autoCapitalize={desktop ? undefined : 'sentences'}
                    aria-invalid={titleError ? true : undefined} aria-describedby={titleError ? titleErrorId : undefined}
                    className={wizardInputClass}
                    onChange={event => {
                        const title = capitalizeFirstLetter(event.target.value.slice(0, RECIPE_TITLE_MAX_LENGTH));
                        onStateChange(current => ({ ...current, title }));
                    }} />
                {titleError && <WizardFieldMessage id={titleErrorId}>{titleError}</WizardFieldMessage>}
            </div>
            <WizardPhotoField photo={photo} onPhotoChange={onPhotoChange} desktop={desktop} rejectedBySave={photoRejected}
                storedPhoto={keptStoredPhoto(state.hasPhoto, edit)} />
        </FieldGroup>
        <FieldGroup>
            <WizardMultiSelect id={categoriesId} label="Тип блюда" required icon={Utensils} placeholder="Выберите тип блюда" read={lists.categories}
                selectedIds={state.categoryIds} onChange={categoryIds => onStateChange(current => ({ ...current, categoryIds }))}
                error={fieldErrorMessage(errors, 'categories')} desktop={desktop} searchFrom={0} loadingText="Загрузка типов блюд…" />
            {showGroups && <WizardMultiSelect id="wizard-groups" label="Положить в группу" icon={Folder} placeholder="Без группы" read={lists.groups}
                selectedIds={state.groupIds} onChange={groupIds => onStateChange(current => ({ ...current, groupIds }))}
                desktop={desktop} searchFrom={GROUP_SEARCH_FROM} loadingText="Загрузка групп…" emptyText="Групп пока нет"
                counterOf={group => `${group.recipe_count}/${RECIPE_GROUP_RECIPE_LIMIT}`} isDisabled={group => isRecipeGroupFull(group.recipe_count, false)} />}
        </FieldGroup>
        <FieldGroup>
            <WizardTimeSelect value={state.cookingTime} onChange={cookingTime => onStateChange(current => ({ ...current, cookingTime }))} desktop={desktop}
                stored={edit?.storedCookingTime ?? null} />
            <WizardServingsStepper value={state.servings} onChange={servings => onStateChange(current => ({ ...current, servings }))} />
            <WizardDifficulty value={state.difficulty} onChange={difficulty => onStateChange(current => ({ ...current, difficulty }))} />
        </FieldGroup>
        <FieldGroup>
            <WizardDescriptionField value={state.description} error={fieldErrorMessage(errors, 'description')}
                onChange={description => onStateChange(current => ({ ...current, description }))} />
        </FieldGroup>
    </>;
}
