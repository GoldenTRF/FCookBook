import { canModifyRecipe } from './recipe-state';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { RECIPE_DESCRIPTION_MAX_LENGTH, RECIPE_TITLE_MAX_LENGTH } from '@/lib/recipe-rules';
import { RecipeImageValidationError } from '@/lib/recipe-image-processing';
import { RecipeGroupFullError, RecipeGroupUnavailableError, recipeService, RecipePhotoSaveError, RecipeSavedReadError } from '@/services/recipes';
import { isRecipeGroupFull } from '@/lib/recipe-group-rules';
import type { ToastMessage } from '@/components/common/useToasts';
import type { Category, Recipe, RecipeDraft, RecipeGroup, RecipePhotoChange } from '@/types/recipes';
import { describedBy, initialRecipeFormValues, isSameRecipeDraft, noErrors, toggleById, validateRecipeForm } from './recipe-form-model';
import type { RecipeFormErrors } from './recipe-form-model';
import { actionButtonClass, CancelButton, DiscardButton, EditorActions, EditorBody, PublishButton } from './recipe-editor-layout';
import { CharacterCounter, FieldError, FieldHeading, FieldLabel, textFieldClass } from './recipe-field';
import { MarkdownField } from './MarkdownField';
import type { MarkdownFieldTab } from './MarkdownField';
import { CategorySelect, GroupSelect } from './RecipePickers';
import { RecipeIngredientFields } from './RecipeIngredientFields';
import { RecipeLinkFields } from './RecipeLinkFields';
import { RecipePhotoField } from './RecipePhotoField';

// Issue #112: the Markdown helper under the description links to this cheat sheet.
const MARKDOWN_GUIDE_URL = 'https://www.markdownguide.org/cheat-sheet/';
/** Info notice when the recipe was saved but its photo change was not (ADR 0015 "Flows", toasts.md UI-026). */
const photoNotSavedNotice: ToastMessage = { message: 'Рецепт сохранён, но фото не загружено', tone: 'info' };

/** Create Dish V2 form body and action bar (docs/ui-specs/create-dish-v2.md); rendered inside RecipeEditor. */
export function RecipeForm({ recipe, onPersisted, onSaved, onCancel, onSavingChange }: {
    recipe?: Recipe; onPersisted: (saved?: Recipe) => void; onSaved: (recipeId: string, notice?: ToastMessage) => void; onCancel: () => void; onSavingChange: (saving: boolean) => void;
}) {
    const { profile } = useAuth();
    const [initial] = useState(() => initialRecipeFormValues(recipe));
    const [title, setTitle] = useState(initial.title);
    const [description, setDescription] = useState(initial.description);
    const [categories, setCategories] = useState(initial.categories);
    const [groups, setGroups] = useState(initial.groups ?? []);
    const [ingredients, setIngredients] = useState(initial.ingredients);
    const [links, setLinks] = useState(initial.links);
    const [errors, setErrors] = useState<RecipeFormErrors>(noErrors);
    const [photo, setPhoto] = useState<RecipePhotoChange>({ kind: 'keep' });
    const [photoError, setPhotoError] = useState('');
    const [saveError, setSaveError] = useState('');
    const [saving, setSaving] = useState(false);
    // The field whose counter is shown (create-dish-v2-v3 UI-040).
    const [focused, setFocused] = useState<'title' | 'description' | null>(null);
    const [descriptionTab, setDescriptionTab] = useState<MarkdownFieldTab>('text');
    const savingRef = useRef(false);
    const formRef = useRef<HTMLFormElement>(null);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    const allowed = profile?.status === 'approved' && (!recipe || canModifyRecipe(profile, recipe.created_by));
    // Groups are personal: only a new recipe or the viewer's own one shows them, never an administrator's foreign recipe
    // (recipe-groups UI-051, ADR 0014). The database enforces it; this only shapes the form.
    const showGroups = !recipe || (recipe.created_by !== null && recipe.created_by === profile?.id);
    // The groups the stored recipe is in: those stay selectable when full (recipe-groups-dialog UI-042).
    const storedGroupIds = (initial.groups ?? []).map(group => group.id);

    function setPending(value: boolean) {
        savingRef.current = value; setSaving(value); onSavingChange(value);
    }
    // Implicit submission (Enter) and «Создать» save unpublished; only the globe publishes (create-dish-v2-v4 UI-058, UI-059).
    function submit(event: FormEvent) {
        event.preventDefault();
        void save(false);
    }
    async function save(publish: boolean) {
        if (savingRef.current || !allowed) return;
        setSaveError(''); setPhotoError('');
        const result = validateRecipeForm({ title, description, categories, ingredients, links, groups: showGroups ? groups : null });
        if ('errors' in result) {
            // A description error shows the textarea again so that it can take focus (issue #55, M-07).
            flushSync(() => { setErrors(result.errors); if (result.errors.description) setDescriptionTab('text'); });
            formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
            return;
        }
        setErrors(noErrors);
        if (recipe && photo.kind === 'keep' && isUnchanged(result.draft)) { onCancel(); return; }
        setPending(true);
        try {
            // Keeping the photo omits the change, as before photos existed.
            const photoArgs = photo.kind === 'keep' ? [] as const : [photo] as const;
            const saved = recipe ? await recipeService.updateRecipe(recipe.id, result.draft, ...photoArgs)
                : publish ? await recipeService.createRecipe(result.draft, photoArgs[0], { publish: true })
                : await recipeService.createRecipe(result.draft, ...photoArgs);
            // The recipe is stored even if the form was closed meanwhile: report it (with the stored recipe, so the owner
            // can show it), but navigate only while open.
            onPersisted(saved);
            if (active.current) onSaved(saved.id);
        } catch (error) {
            // Both mean the recipe is stored: never keep the form open, a re-submit would save it again (a duplicate on create).
            if (error instanceof RecipeSavedReadError || error instanceof RecipePhotoSaveError) onPersisted();
            if (!active.current) return;
            if (error instanceof RecipeSavedReadError) onSaved(error.recipeId);
            else if (error instanceof RecipePhotoSaveError) onSaved(error.recipeId, photoNotSavedNotice);
            // The photo was rejected before anything was saved.
            else if (error instanceof RecipeImageValidationError) setPhotoError(error.message);
            // A selected group was deleted meanwhile, e.g. in another tab (GM-11); nothing was saved.
            else if (error instanceof RecipeGroupUnavailableError) {
                setSaveError('Одна из выбранных групп удалена. Выберите группы заново.');
                await keepExistingGroups();
            }
            // A selected group reached its recipe limit meanwhile (issue #165); nothing was saved (recipe-groups-dialog UI-043).
            else if (error instanceof RecipeGroupFullError) {
                setSaveError('Одна из выбранных групп уже заполнена. Выберите группы заново.');
                await dropFullGroups();
            }
            else setSaveError(typeof error === 'object' && error !== null && 'code' in error && error.code === '23503'
                ? 'Ингредиент больше недоступен. Удалите или замените его и сохраните рецепт снова.'
                : 'Не удалось сохранить рецепт. Попробуйте ещё раз.');
        } finally { if (active.current) setPending(false); else savingRef.current = false; }
    }
    // Issue #57: an edit that stores nothing new closes like «Отмена». Stored values that no longer validate (legacy data)
    // count as changed, so the normal save runs.
    function isUnchanged(draft: RecipeDraft) {
        const stored = validateRecipeForm({ ...initial, groups: showGroups ? initial.groups : null });
        return 'draft' in stored && isSameRecipeDraft(stored.draft, draft);
    }
    // GM-11: the deleted group is no longer listed, so it could not be unselected; keep only the groups that still exist
    // (with their current names), or none when the list cannot be read. The form stays pending meanwhile.
    async function keepExistingGroups() {
        const existing = await recipeService.listGroups().catch(() => []);
        if (!active.current) return;
        setGroups(current => current.flatMap(group => existing.find(item => item.id === group.id) ?? []));
    }
    // UI-043: drop the selected groups that are now full and do not hold the stored recipe; on a failed read keep the
    // selection, so the next save is refused again rather than losing choices. The form stays pending meanwhile.
    async function dropFullGroups() {
        const current = await recipeService.listGroupSummaries().catch(() => null);
        if (!active.current || !current) return;
        setGroups(selected => selected.filter(group => {
            const summary = current.find(item => item.id === group.id);
            return !summary || !isRecipeGroupFull(summary.recipe_count, storedGroupIds.includes(group.id));
        }));
    }
    function toggleGroup(group: RecipeGroup) {
        setGroups(current => toggleById(current, group));
    }
    function toggleCategory(category: Category) {
        setCategories(current => toggleById(current, category));
        setErrors(current => ({ ...current, categories: undefined }));
    }
    return <form ref={formRef} onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <EditorBody><fieldset disabled={saving || !allowed} className="flex min-w-0 flex-col gap-4">
            <RecipePhotoField stored={Boolean(recipe?.image_thumb_path)} storedUrl={recipe?.thumb_url ?? null} change={photo} error={photoError}
                onChange={change => { setPhoto(change); setPhotoError(''); }} />
            <div className="flex flex-col gap-2">
                <FieldLabel htmlFor="recipe-title" required
                    aside={<CharacterCounter id="recipe-title-counter" value={title} limit={RECIPE_TITLE_MAX_LENGTH} shown={focused === 'title'} />}>Название блюда</FieldLabel>
                <Input id="recipe-title" value={title} placeholder="Например, паста с томатами" aria-required="true"
                    maxLength={RECIPE_TITLE_MAX_LENGTH} onFocus={() => setFocused('title')} onBlur={() => setFocused(null)}
                    onChange={event => { setTitle(event.target.value); setErrors(current => ({ ...current, title: undefined })); }}
                    aria-invalid={Boolean(errors.title)} className={textFieldClass}
                    aria-describedby={describedBy(errors.title && 'recipe-title-error', focused === 'title' && 'recipe-title-counter')} />
                {errors.title && <FieldError id="recipe-title-error">{errors.title}</FieldError>}
            </div>
            <div className="flex flex-col gap-2">
                <FieldLabel htmlFor="recipe-description" aside={<CharacterCounter id="recipe-description-counter" value={description}
                    limit={RECIPE_DESCRIPTION_MAX_LENGTH} shown={focused === 'description'} />}>Описание</FieldLabel>
                <MarkdownField id="recipe-description" value={description} placeholder="Расскажите о блюде и как его готовить" tab={descriptionTab} onTabChange={setDescriptionTab}
                    maxLength={RECIPE_DESCRIPTION_MAX_LENGTH} onFocus={() => setFocused('description')} onBlur={() => setFocused(null)}
                    onValueChange={value => { setDescription(value); setErrors(current => ({ ...current, description: undefined })); }}
                    aria-invalid={Boolean(errors.description)} aria-describedby={describedBy(
                        errors.description && 'recipe-description-error', 'recipe-description-hint', focused === 'description' && 'recipe-description-counter')} />
                <p id="recipe-description-hint" className="text-xs text-muted-foreground">
                    <a href={MARKDOWN_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2 hover:no-underline">
                        <CircleHelp aria-hidden="true" className="size-2.5 shrink-0" />Поддерживается Markdown
                    </a>
                </p>
                {errors.description && <FieldError id="recipe-description-error">{errors.description}</FieldError>}
            </div>
            {showGroups && <div role="group" aria-labelledby="recipe-groups-label" className="flex flex-col gap-2">
                <FieldHeading id="recipe-groups-label">Положить в группу</FieldHeading>
                <GroupSelect selected={groups} storedIds={storedGroupIds} onToggle={toggleGroup} />
            </div>}
            <div role="group" aria-labelledby="recipe-categories-label" className="flex flex-col gap-2">
                <FieldHeading id="recipe-categories-label" required>Выберите тип блюда</FieldHeading>
                {errors.categories && <FieldError id="recipe-categories-error">{errors.categories}</FieldError>}
                <CategorySelect selected={categories} onToggle={toggleCategory} error={errors.categories} errorId="recipe-categories-error" />
            </div>
            <RecipeIngredientFields rows={ingredients} onRowsChange={setIngredients} error={errors.ingredients} rowErrors={errors.rows}
                onRowEdited={key => setErrors(current => ({ ...current, ingredients: undefined, rows: omit(current.rows, key) }))} />
            <RecipeLinkFields links={links} onLinksChange={setLinks} errors={errors.links}
                onLinkError={(key, patch) => setErrors(current => ({ ...current, links: { ...current.links, [key]: { ...current.links[key], ...patch } } }))} />
        </fieldset></EditorBody>
        <EditorActions error={saveError}>
            {recipe ? <CancelButton onClick={onCancel} disabled={saving} /> : <DiscardButton onClick={onCancel} disabled={saving} />}
            <div className="flex items-center gap-3">
                {!recipe && <PublishButton onClick={() => void save(true)} disabled={!allowed} busy={saving} />}
                <Button type="submit" disabled={!allowed} aria-disabled={saving || undefined} className={actionButtonClass}>
                    {saving ? 'Сохранение…' : recipe ? 'Сохранить' : 'Создать'}
                </Button>
            </div>
            {saving && <p role="status" className="sr-only">Сохранение…</p>}
        </EditorActions>
    </form>;
}
function omit<T>(record: Record<number, T>, key: number) {
    const rest = { ...record };
    delete rest[key];
    return rest;
}
