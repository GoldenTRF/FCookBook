import { useViewport } from '@/hooks/useViewport';
import type { WizardState } from '@/types/recipe-wizard';
import { RecipeCardPreview } from '../RecipeCardPreview';
import { WizardLinks } from './WizardLinks';
import { WizardVisibility } from './WizardVisibility';
import type { WizardLists, WizardStageProps } from './wizard-stage-props';

const PREVIEW_NOTE = 'Фото, название, время, порции, число ингредиентов, сложность и типы блюда — из введённых данных. Пустые поля в превью не показываются.';

/**
 * Stage «Готово» (create-recipe-wizard UI-056…UI-061): Видимость, Ссылки and the card preview; below lg one column in
 * that order, on desktop Видимость and Ссылки on the left and the preview on the right.
 */
export function DoneStage({ state, onStateChange, errors, photo, lists }: WizardStageProps) {
    const desktop = useViewport() === 'desktop';
    const form = <>
        <WizardVisibility value={state.visibility} onChange={visibility => onStateChange(current => ({ ...current, visibility }))} />
        <WizardLinks links={state.links} errors={errors} desktop={desktop}
            onChange={update => onStateChange(current => ({ ...current, links: update(current.links) }))} />
    </>;
    const preview = <CardPreview state={state} photoUrl={photo?.previewUrl ?? null} categories={lists.categories} />;
    if (desktop) return <div data-slot="done-columns" className="grid grid-cols-2 items-start gap-6">
        <div className="flex min-w-0 flex-col gap-6">{form}</div>
        {preview}
    </div>;
    return <div className="flex flex-col gap-6">{form}{preview}</div>;
}

// UI-060: the card from the current values; rows without a name are not counted as ingredients.
function CardPreview({ state, photoUrl, categories }: { state: WizardState; photoUrl: string | null; categories: WizardLists['categories'] }) {
    const { ingredients } = state;
    const rows = ingredients.kind === 'grouped' ? ingredients.groups.flatMap(group => group.rows) : ingredients.rows;
    const facts = {
        cooking_time_minutes: state.cookingTime, servings: state.servings, difficulty: state.difficulty,
        ingredient_count: rows.filter(row => row.name.trim() !== '').length
    };
    const chosen = (categories.value ?? []).filter(category => state.categoryIds.includes(category.id));
    return <div className="flex min-w-0 flex-col gap-2">
        <p className="text-sm font-medium text-foreground">Так будет выглядеть карточка</p>
        <RecipeCardPreview photoUrl={photoUrl} title={state.title.trim()} facts={facts} categories={chosen} />
        <p className="text-xs text-muted-foreground">{PREVIEW_NOTE}</p>
    </div>;
}
