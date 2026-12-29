import { Carrot, Clock, EyeOff, Flame, Heart, Users, Utensils } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Category, RecipeDifficulty, RecipeListItem } from '@/types/recipes';
import { formatCookingTime, formatIngredientCount, formatServings } from './recipe-card-format';
import type { FavouriteView } from './useRecipeFavourites';

// Parts of the 0.5.0 recipe card (docs/ui-specs/recipe-card-0-5-0.md). Each renders one piece; RecipeCard composes them.

/** The no-photo area (UI-005). */
export function PhotoPlaceholder() {
    return <div data-slot="recipe-card-placeholder" className="grid aspect-[4/3] place-items-center bg-muted">
        <Utensils aria-hidden="true" className="size-8 text-icon" />
    </div>;
}

/** The card body and title looks, shared by RecipeCard and RecipeCardPreview. */
export const cardBodyClass = 'flex flex-col gap-2 pt-3 px-4 pb-4';
export const cardTitleClass = 'line-clamp-2 text-lg font-semibold leading-6 text-card-foreground wrap-anywhere';

/** The 4:3 photo, or the placeholder without one (UI-005). */
export function CardPhoto({ url, onError }: { url: string | null; onError?: () => void }) {
    return url ? <div className="aspect-[4/3] bg-muted">
        <img src={url} alt="" loading="lazy" decoding="async" className="size-full object-cover" onError={onError} />
    </div> : <PhotoPlaceholder />;
}

const hiddenBadgePlacement = {
    // Over the card photo (UI-006).
    card: 'absolute top-2 left-2 bg-popover text-popover-foreground',
    // In the recipe page author row (recipe-page-0-5-0 UI-017).
    page: 'shrink-0 bg-muted text-muted-foreground'
};
/** «Скрыт» of an unpublished recipe; the text is the accessible content. */
export function HiddenBadge({ placement = 'card', className }: { placement?: keyof typeof hiddenBadgePlacement; className?: string }) {
    return <span data-slot="recipe-card-hidden-badge"
        className={cn('inline-flex h-5 items-center gap-1 rounded-(--radius-control) px-1.5 text-xs font-medium', hiddenBadgePlacement[placement], className)}>
        <EyeOff aria-hidden="true" className="size-3.5 text-icon" />Скрыт
    </span>;
}

const metaIconClass = { card: 'size-3.5 shrink-0 text-icon', page: 'size-4 shrink-0 text-icon' };
type MetaSize = keyof typeof metaIconClass;
function MetaItem({ icon: Icon, children, className, slot, size = 'card' }: { icon: LucideIcon; children: ReactNode; className?: string; slot?: string; size?: MetaSize }) {
    return <span data-slot={slot} className={cn('inline-flex items-center gap-1', className)}>
        <Icon aria-hidden="true" className={metaIconClass[size]} />{children}
    </span>;
}

const difficultyLevels: Record<RecipeDifficulty, { word: string; filled: number; colour: string }> = {
    easy: { word: 'легко', filled: 1, colour: 'bg-primary' },
    medium: { word: 'средне', filled: 2, colour: 'bg-warning' },
    hard: { word: 'сложно', filled: 3, colour: 'bg-destructive' }
};
/** The three difficulty dots, 1–3 filled; decorative, the caller names the level. Also the wizard's «Сложность» (UI-050). */
export function DifficultyDots({ value }: { value: RecipeDifficulty }) {
    const { filled, colour } = difficultyLevels[value];
    return <span data-slot="recipe-card-difficulty-dots" aria-hidden="true" className="flex gap-[3px]">
        {[0, 1, 2].map(index => <span key={index} className={cn('size-1.5 rounded-full', index < filled ? colour : 'bg-accent-pressed')} />)}
    </span>;
}
/**
 * Flame and three dots; the dots are read as «Сложность: …» (v2 UI-039). On the recipe page the word is visible after the
 * dots (recipe-page-0-5-0 UI-013).
 */
function Difficulty({ value, size = 'card' }: { value: RecipeDifficulty; size?: MetaSize }) {
    const { word } = difficultyLevels[value];
    return <MetaItem icon={Flame} size={size}>
        <DifficultyDots value={value} />
        {size === 'card' ? <span className="sr-only">Сложность: {word}</span>
            : <><span className="sr-only">Сложность: </span><span className="ml-1">{word.charAt(0).toUpperCase() + word.slice(1)}</span></>}
    </MetaItem>;
}
function CookingTime({ minutes, size }: { minutes: number | null; size?: MetaSize }) {
    return <MetaItem icon={Clock} size={size}>{minutes === null
        ? <><span aria-hidden="true">--:--</span><span className="sr-only">Время приготовления не указано</span></>
        : formatCookingTime(minutes)}</MetaItem>;
}

type CardFacts = Pick<RecipeListItem, 'cooking_time_minutes' | 'servings' | 'ingredient_count' | 'difficulty'>;
/**
 * «time · servings» on the left, «ingredients · difficulty» on the right; always rendered (recipe-card-0-5-0-v2.md
 * UI-035..UI-039). An empty time shows «--:--» to the eye and is read as «Время приготовления не указано» (UI-037).
 */
export function CardMeta({ facts, hideEmptyTime = false }: { facts: CardFacts; hideEmptyTime?: boolean }) {
    const { cooking_time_minutes: time, servings, ingredient_count: ingredients, difficulty } = facts;
    return <div data-slot="recipe-card-meta" className="flex justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex gap-3">
            {/* The wizard preview leaves an empty time out (create-recipe-wizard UI-060). */}
            {(time !== null || !hideEmptyTime) && <CookingTime minutes={time} />}
            <MetaItem icon={Users}>{formatServings(servings)}</MetaItem>
        </div>
        <div className="flex gap-3">
            {/* The count leaves cards narrower than 320px (UI-012); the card is the query container. */}
            {ingredients > 0 && <MetaItem icon={Carrot} slot="recipe-card-ingredients" className="@max-[320px]:hidden">
                <span aria-hidden="true">{ingredients} ингр.</span><span className="sr-only">{formatIngredientCount(ingredients)}</span>
            </MetaItem>}
            <Difficulty value={difficulty} />
        </div>
    </div>;
}

/**
 * The recipe page facts line under the title: time, the recipe's servings and difficulty with its word, always all three,
 * centred and wrapping (recipe-page-0-5-0 UI-013).
 */
export function RecipeFactsLine({ facts }: { facts: Pick<RecipeListItem, 'cooking_time_minutes' | 'servings' | 'difficulty'> }) {
    return <div data-slot="recipe-facts" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <CookingTime minutes={facts.cooking_time_minutes} size="page" />
        <MetaItem icon={Users} size="page">{formatServings(facts.servings)}</MetaItem>
        <Difficulty value={facts.difficulty} size="page" />
    </div>;
}

const shownCategories = 2;
/**
 * The first two categories as chips and «+N» for the rest (UI-014). The list names every category for the link's
 * description: the rest stay in it visually hidden, while «+N» is hidden from assistive technology.
 */
export function CardCategories({ id, categories }: { id?: string; categories: Category[] }) {
    const hidden = categories.length - shownCategories;
    return <ul id={id} role="list" className="flex flex-wrap gap-1">
        {categories.map((category, index) => <li key={category.id} className={index < shownCategories
            ? 'max-w-full rounded-(--radius-control) bg-muted px-2 py-0.5 text-xs font-medium wrap-anywhere text-muted-foreground' : 'sr-only'}>{category.name}</li>)}
        {hidden > 0 && <li aria-hidden="true" className="px-1 py-0.5 text-xs font-medium text-muted-foreground">+{hidden}</li>}
    </ul>;
}

/**
 * The card's favourite toggle (UI-015..UI-018; behaviour favourites-page UI-025..UI-030): shows and changes the state the
 * list holds (`favourite`). On hover devices an off ♥ shows only while the card is hovered or holds focus; `menuOpen` hides
 * it there while the card's ⋯ menu is open.
 */
export function FavouriteButton({ id, title, menuOpen, favourite: { on, toggle } }: { id?: string; title: string; menuOpen: boolean; favourite: FavouriteView }) {
    const visibility = menuOpen ? '[@media(hover:hover)]:opacity-0'
        : on ? undefined
        : '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/card:opacity-100 [@media(hover:hover)]:group-focus-within/card:opacity-100';
    return <Button id={id} type="button" variant="ghost" aria-pressed={on} aria-label={on ? `Убрать из избранного: ${title}` : `В избранное: ${title}`}
        onClick={toggle}
        className={cn('absolute top-2 right-2 size-8 rounded-(--radius-control) border-0 bg-card p-0 text-secondary-foreground',
            'hover:bg-accent hover:text-secondary-foreground active:bg-accent-pressed active:translate-y-0 dark:hover:bg-accent',
            // The touch area grows to 44px without changing the visible 32px box (UI-015).
            "[@media(hover:none)]:after:absolute [@media(hover:none)]:after:-inset-1.5 [@media(hover:none)]:after:content-['']",
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card', visibility)}>
        <Heart aria-hidden="true" className={cn('size-4', on && 'fill-destructive text-destructive')} />
    </Button>;
}
