import { useRecipeRead, displayableLinks, recipeViewerRole } from './recipe-state';
import { useEffect, useId, useRef, useState } from 'react';
import type { MouseEvent, ReactNode, RefObject } from 'react';
import { ArrowLeft, CircleAlert, Folder } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { recipeService } from '@/services/recipes';
import { getThumbUrl } from '@/services/recipe-images';
import type { ToastMessage } from '@/components/common/useToasts';
import type { Recipe, RecipeGroup, RecipeReaction, RecipeReactionSummary } from '@/types/recipes';
import { RecipeLinks, TagGroup } from './recipe-ui';
import { CheckableRecipeMarkdown } from './CheckableRecipeMarkdown';
import { RecipeEditHost } from './RecipeEditHost';
import { recipeScopes } from './recipe-scope';
import type { RecipeListPlace } from './recipe-scope';
import { recipeEntryState } from './recipe-history';
import { PhotoPlaceholder, RecipeFactsLine } from './recipe-card-parts';
import { RecipeAuthorRow } from './RecipeAuthorRow';
import { RecipeIngredients } from './RecipeIngredients';
import { RecipeSteps } from './RecipeSteps';
import { SectionHeading } from './recipe-page-parts';
import { RecipeLoadError, RecipeLoadingState, RecipeNotFound } from './RecipePageStates';
import { RecipeSectionBar } from './RecipeSectionBar';
import { ScrollTopButton } from './ScrollTopButton';
import { useFitsViewport } from './useFitsViewport';
import { PageReactions } from './RecipeReactions';
import { hasReactions } from './recipe-reactions';
import type { RecipeReactions } from './useRecipeReactions';
import type { FavouriteView } from './useRecipeFavourites';
import { RecipeActionMenu } from './RecipeActionMenu';

interface RecipeDetailProps {
    id: string;
    /** Shows the edit wizard instead of the page (<path>/:id/edit, recipe-page-v2 UI-019) once the recipe is loaded. */
    editing: boolean;
    /** The back link and «К списку рецептов»: back to the same-scope list (recipe-page-v2 UI-017). */
    onBack: () => void;
    /** ×, «← К рецепту» or the no-permission close of the edit wizard: back to the recipe page (recipe-page-v2 UI-019). */
    onCloseEditor: () => void;
    onDeleted: () => void;
    /** A save was stored (also when the form was closed meanwhile). */
    onPersisted: () => void;
    /** A save succeeded while the edit wizard was open; `notice` is its toast (create-recipe-wizard-edit UI-022). */
    onSaved: (notice: ToastMessage) => void;
    /** A publication change succeeded while the page was shown; `published` is the stored status (recipe-context-menu-v2 UI-024). */
    onPublished: (published: boolean) => void;
    /** The shown reactions for the read summary and the way to change them; owned by the list, so the card shows changes too. */
    reactionsOf: (read: RecipeReactionSummary) => RecipeReactions;
    /** The shown ♥ for the read state and its toggle; owned by the list, so the card shows changes too (favourites-page UI-025). */
    favouriteOf: (read: boolean) => FavouriteView;
    /** The list the page belongs to (back link, edit path); All Recipes by default. */
    list?: RecipeListPlace;
    /** The «Группы рецепта» dialog stored the recipe's groups; the list applies them too (recipe-groups-dialog UI-035, UI-036). */
    onGroupsSaved?: (groups: RecipeGroup[]) => void;
}

/**
 * Recipe page at /recipes/:id, /my-recipes/:id, /groups/:groupId/:id or /favourites/:id (docs/ui-specs/recipe-page-0-5-0.md; history behaviour per
 * recipe-page-v2). The recipe is read once; the edit dialog is prefilled from it and the page shows the recipe the save
 * returned.
 */
export function RecipeDetail({ id, editing, onBack, onCloseEditor, onDeleted, onPersisted, onSaved, onPublished, reactionsOf, favouriteOf, list = recipeScopes.all,
    onGroupsSaved }: RecipeDetailProps) {
    const data = useRecipeRead(() => recipeService.getRecipe(id), id);
    // The recipe returned by the last save replaces the read one (owner, 2026-12-10: no re-read after saving).
    const [saved, setSaved] = useState<Recipe | null>(null);
    const publication = useRecipePublication(id, onPersisted, onPublished);
    const held = saved ?? data.value;
    // Groups the «Группы рецепта» dialog stored replace the held ones until the next read or save (recipe-groups-dialog UI-035),
    // so the chips and the edit form show them without a re-read.
    const [savedGroups, setSavedGroups] = useState<{ source: Recipe; groups: RecipeGroup[] } | null>(null);
    const grouped = held && savedGroups?.source === held ? { ...held, groups: savedGroups.groups } : held;
    // The status a publication request stored replaces the held one, again without a re-read (ADR 0016 "Client").
    const recipe = grouped && publication.stored !== null ? { ...grouped, is_published: publication.stored } : grouped;
    const groupsSaved = (groups: RecipeGroup[]) => {
        if (held) setSavedGroups({ source: held, groups });
        onGroupsSaved?.(groups);
    };
    const heading = useRef<HTMLHeadingElement>(null);
    // Edit and delete live in the ⋯ menu; its trigger gets focus back after their dialogs (recipe-context-menu UI-014).
    const actionsTrigger = useRef<HTMLButtonElement>(null);
    const titleId = useId();
    // The title is the page h1 and receives focus when the page opens (recipe-page UI-012); the component is keyed by recipe id.
    useEffect(() => { heading.current?.focus(); }, []);
    // Each state has its own h1 (UI-068..UI-070). When the state changes, the new h1 takes the focus the replaced content
    // dropped; focus the user or a dialog has placed elsewhere stays where it is.
    const phase = recipe ? 'recipe' : data.loading ? 'loading' : data.error ? 'error' : 'missing';
    useEffect(() => {
        if (document.activeElement === null || document.activeElement === document.body) heading.current?.focus();
    }, [phase]);
    const photo = useRecipePhoto(recipe?.image_full_path ?? null, recipe?.title ?? '');
    const reactions = recipe ? reactionsOf(recipe.reactions) : null;
    // Runs for every stored save, also one that completes after the dialog was closed (e.g. by history Back), so the
    // page never keeps showing the recipe from before that save (recipe-page-v2 UI-019).
    function persisted(stored?: Recipe) {
        setSaved(stored ?? null);
        // A publication result is kept over the save's status: the save cannot change it, and its read may predate the result.
        // Stored, but the service could not read it back: read it once more to show the current data.
        if (!stored) data.retry();
        onPersisted();
    }
    const stateProps = { headingRef: heading, headingId: titleId };
    return <RecipeEditHost editing={editing} recipe={recipe ?? null} storedPhotoUrl={photo?.url ?? null} onClose={onCloseEditor}
        onPersisted={persisted} onSaved={onSaved} returnFocus={actionsTrigger} fallbackFocus={heading}>
    <article aria-labelledby={titleId} className={`mx-auto w-full max-w-[720px] xl:max-w-[1040px] ${recipe ? pagePaddingClass : ''}`}>
        <div id="about" className="flex flex-col">
            <BackLink to={list.path} label={list.title} onBack={onBack} />
            {publication.failure && <PublicationNotice>{publicationFailureText[publication.failure]}</PublicationNotice>}
            {phase === 'recipe' && recipe ? <>
                <RecipePhoto photo={photo} />
                <h1 id={titleId} ref={heading} tabIndex={-1}
                    className="mt-4 text-center font-serif text-2xl/8 font-semibold text-foreground outline-none wrap-anywhere lg:mx-auto lg:max-w-[720px] lg:text-3xl/[37.5px] lg:tracking-[-0.75px]">{recipe.title}</h1>
                <div className="mt-4"><RecipeFactsLine facts={recipe} /></div>
                {/* recipe-reactions UI-013: 16px after the facts line and before the author row, only with reactions. */}
                {reactions && hasReactions(reactions.summary) && <div className="mt-4">
                    <PageReactions summary={reactions.summary} pending={reactions.pending} onChoose={reactions.choose} fallbackFocus={actionsTrigger} />
                </div>}
                <div className="mt-4">
                    <RecipeAuthorRow username={recipe.author_username} published={recipe.is_published} favourite={favouriteOf(recipe.is_favorite)}
                        actions={<RecipeActions recipe={recipe} listPath={list.path} onDeleted={onDeleted} triggerRef={actionsTrigger}
                            publishing={publication.pending} onPublish={publication.setPublished} onGroupsSaved={groupsSaved}
                            ownReaction={reactions?.summary.own ?? null} onReact={reaction => { reactions?.choose(reaction); }} />} />
                </div>
                {recipe.description.trim() && <div className="mt-8 lg:mt-10">
                    <CheckableRecipeMarkdown key={recipe.description} recipeId={recipe.id} description={recipe.description}
                        className="text-base/[26px] lg:text-sm/[22.75px]" />
                </div>}
            </> : phase === 'loading' ? <RecipeLoadingState {...stateProps} />
                : phase === 'error' ? <RecipeLoadError {...stateProps} onRetry={data.retry} />
                : <RecipeNotFound {...stateProps} onBack={onBack} />}
        </div>
        {recipe && <RecipeSections recipe={recipe} />}
    </article>
    {recipe && <><RecipeSectionBar links={displayableLinks(recipe.links).length > 0} /><ScrollTopButton /></>}
    </RecipeEditHost>;
}
// Below 1280px the content ends above the fixed «Разделы рецепта» bar (56px and the safe area, UI-058); from 1280px it
// ends 64px below the last content together with the `main` padding (UI-006).
const pagePaddingClass = 'pb-[calc(56px+env(safe-area-inset-bottom))] xl:pb-8';

/** «← Мои рецепты» / «← Все рецепты» (UI-008, UI-009): a link to the list that leaves like recipe-page-v2 UI-017. */
function BackLink({ to, label, onBack }: { to: string; label: string; onBack: () => void }) {
    function click(event: MouseEvent<HTMLAnchorElement>) {
        // A modified click opens the list elsewhere as a plain link would.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onBack();
    }
    return <Link to={to} onClick={click}
        className="inline-flex h-11 items-center gap-2 self-start rounded-(--radius-control) px-2 text-sm text-muted-foreground outline-none hover:bg-sidebar-hover active:bg-accent-pressed focus-visible:ring-2 focus-visible:ring-ring lg:h-9">
        <ArrowLeft aria-hidden="true" className="size-4" />{label}
    </Link>;
}

/** The publish or hide failure between the back link and the photo (UI-055). */
function PublicationNotice({ children }: { children: ReactNode }) {
    return <div role="alert" className="mt-4 flex items-start gap-3 rounded-[12px] bg-destructive-soft p-4">
        <CircleAlert aria-hidden="true" className="size-5 shrink-0 text-destructive" />
        <p className="text-sm font-semibold text-foreground">{children}</p>
    </div>;
}

/** The ingredients, steps (with dish types and groups) and links blocks: one column, two from 1280px (UI-002, UI-006). */
function RecipeSections({ recipe }: { recipe: Recipe }) {
    const { profile } = useAuth();
    const linksHeadingId = useId();
    // Groups are personal: shown only to the recipe's creator, administrators included (recipe-groups UI-051, ADR 0014).
    const own = recipe.created_by !== null && recipe.created_by === profile?.id;
    const links = displayableLinks(recipe.links);
    // UI-007: from 1280px the column sticks 24px below the viewport top while it fits, else it scrolls with the page.
    const column = useFitsViewport(24);
    return <div className="mt-8 flex flex-col gap-8 lg:mt-10 xl:grid xl:grid-cols-[400px_minmax(0,1fr)] xl:items-start xl:gap-12">
        <RecipeIngredients recipeId={recipe.id} ingredients={recipe.ingredients} groups={recipe.ingredient_groups} servings={recipe.servings}
            panelRef={column.ref} className={column.fits ? 'xl:sticky xl:top-6' : undefined} />
        <div className="flex min-w-0 flex-col gap-8 xl:gap-12">
            <RecipeSteps recipeId={recipe.id} steps={recipe.steps} className="xl:pt-6">
                {recipe.categories.length > 0 && <div className="mt-8 xl:mt-12"><TagGroup label="Тип блюда" items={recipe.categories} /></div>}
                {own && recipe.groups.length > 0 && <div className="mt-4"><TagGroup label="Группы · видны только вам" items={recipe.groups} icon={Folder} /></div>}
            </RecipeSteps>
            {links.length > 0 && <section id="links" aria-labelledby={linksHeadingId} className="flex flex-col gap-4">
                <SectionHeading id={linksHeadingId}>Ссылки</SectionHeading>
                <RecipeLinks links={links} />
            </section>}
        </div>
    </div>;
}
type PublicationFailure = 'publish' | 'withdraw';
const publicationFailureText: Record<PublicationFailure, string> = {
    publish: 'Не удалось опубликовать рецепт. Попробуйте ещё раз.',
    withdraw: 'Не удалось скрыть рецепт. Попробуйте ещё раз.'
};
/**
 * Publish or withdraw from the recipe page (recipe-context-menu-v2 UI-022..UI-026, ADR 0016 "Client"). One request at a
 * time; `stored` is the status the last successful request returned. A stored change always reports `onPersisted` (the
 * list revision); a result after the page is gone changes nothing else. A failure lasts until the next attempt starts.
 */
function useRecipePublication(recipeId: string, onPersisted: () => void, onPublished: (published: boolean) => void) {
    const [stored, setStored] = useState<boolean | null>(null);
    const [pending, setPending] = useState(false);
    const [failure, setFailure] = useState<PublicationFailure | null>(null);
    const running = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    async function setPublished(published: boolean) {
        if (running.current) return;
        running.current = true; setPending(true); setFailure(null);
        try {
            const value = await recipeService.setRecipePublished(recipeId, published);
            onPersisted();
            if (active.current) { setStored(value); onPublished(value); }
        } catch { if (active.current) setFailure(published ? 'publish' : 'withdraw'); }
        finally { running.current = false; if (active.current) setPending(false); }
    }
    return { stored, pending, failure, setPublished: (published: boolean) => void setPublished(published) };
}
interface Photo {
    url: string;
    alt: string;
    onError: (url: string) => void;
}
/**
 * The signed URL of the recipe's full photo (ADR 0015; owner, 2026-12-10), signed once per path. The first load error
 * signs the path again once, as RecipeCard does; a second error, no URL or the same URL leaves the page without a photo.
 * A result for another path or URL arrives late and is ignored. Null without a photo.
 */
function useRecipePhoto(path: string | null, title: string): Photo | null {
    const [signed, setSigned] = useState<{ path: string; url: string | null; retried: boolean } | null>(null);
    // One failure of a URL starts at most one attempt.
    const failedUrl = useRef<string | null>(null);
    useEffect(() => {
        if (!path) return;
        let active = true;
        void getThumbUrl(path).then(url => { if (active) setSigned({ path, url, retried: false }); });
        return () => { active = false; };
    }, [path]);
    const current = signed && signed.path === path ? signed : null;
    if (!current?.url) return null;
    const { path: signedPath, url, retried } = current;
    function onError(failed: string) {
        if (failed !== url || failedUrl.current === failed) return;
        failedUrl.current = failed;
        if (retried) { setSigned(previous => previous?.url === failed ? { ...previous, url: null } : previous); return; }
        setSigned(previous => previous?.url === failed ? { ...previous, retried: true } : previous);
        void getThumbUrl(signedPath, { refresh: true }).then(fresh => {
            setSigned(previous => previous?.path !== signedPath || previous.url !== failed ? previous
                : { ...previous, url: fresh && fresh !== failed ? fresh : null });
        });
    }
    return { url, alt: title, onError };
}
// The 4:3 frame of the photo and its placeholder (UI-010, UI-011): 720px wide and centred from 1024px, the column width
// below. The whole image stays visible (owner, 2026-12-10), letterboxed on --muted. Not lazy: above the fold.
const photoFrameClass = 'mx-auto mt-4 aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted lg:w-[720px]';
function RecipePhoto({ photo }: { photo: Photo | null }) {
    if (!photo) return <div data-slot="recipe-photo-placeholder" className={photoFrameClass}><PhotoPlaceholder /></div>;
    return <div className={photoFrameClass}>
        <img src={photo.url} alt={photo.alt} decoding="async" className="block size-full object-contain" onError={() => photo.onError(photo.url)} />
    </div>;
}
interface RecipeActionsProps {
    recipe: Recipe;
    listPath: string;
    onDeleted: () => void;
    triggerRef: RefObject<HTMLButtonElement | null>;
    /** A publication request runs: its item stays visible but disabled (recipe-context-menu-v2 UI-023). */
    publishing: boolean;
    onPublish: (published: boolean) => void;
    /** The viewer's reaction, checked in the picker, and their choice there (recipe-reactions UI-024, UI-029). */
    ownReaction: RecipeReaction | null;
    onReact: (reaction: RecipeReaction | null) => void;
    onGroupsSaved: (groups: RecipeGroup[]) => void;
}
/**
 * The ⋯ of the author row (recipe-page-0-5-0 UI-016) with the one recipe menu (docs/ui-specs/recipe-action-menu.md): the
 * publication item acts at once (recipe-page-0-5-0 UI-054, UI-055); «Изменить» opens the edit form over the page.
 */
function RecipeActions({ recipe, listPath, onDeleted, triggerRef, publishing, onPublish, ownReaction, onReact, onGroupsSaved }: RecipeActionsProps) {
    const { profile } = useAuth();
    const navigate = useNavigate();
    return <RecipeActionMenu variant="page" label="Действия с рецептом" recipe={recipe} role={recipeViewerRole(profile, recipe.created_by)}
        triggerRef={triggerRef} ownReaction={ownReaction} onReact={onReact}
        onEdit={() => void navigate(`${listPath}/${recipe.id}/edit`, { state: recipeEntryState('page') })}
        publishing={publishing} onPublication={() => onPublish(!recipe.is_published)} onDeleted={onDeleted} onGroupsSaved={onGroupsSaved} />;
}
