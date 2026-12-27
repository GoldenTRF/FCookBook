import { useRecipeRead, canModifyRecipe, displayableLinks } from './recipe-state';
import { useEffect, useId, useRef, useState } from 'react';
import type { MouseEvent, ReactNode, RefObject } from 'react';
import { AlertDialog } from 'radix-ui';
import { ArrowLeft, CircleAlert, Eye, EyeOff, Folder, Link as LinkIcon, Pencil, SmilePlus, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { ActionMenu, ActionMenuItem, ActionMenuSeparator } from '@/components/common/ActionMenu';
import { recipeService } from '@/services/recipes';
import { getThumbUrl } from '@/services/recipe-images';
import type { Recipe, RecipeReaction, RecipeReactionSummary } from '@/types/recipes';
import { RecipeLinks, TagGroup } from './recipe-ui';
import { CheckableRecipeMarkdown } from './CheckableRecipeMarkdown';
import { RecipeEditor } from './RecipeEditor';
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
import { ReactionPicker } from './ReactionPicker';

interface RecipeDetailProps {
    id: string;
    /** Shows the edit dialog over the page (<path>/:id/edit, recipe-page-v2 UI-019) once the recipe is loaded. */
    editing: boolean;
    /** The back link and «К списку рецептов»: back to the same-scope list (recipe-page-v2 UI-017). */
    onBack: () => void;
    /** Отмена, Escape or the no-permission close of the edit dialog: back to the recipe page (recipe-page-v2 UI-019). */
    onCloseEditor: () => void;
    onDeleted: () => void;
    /** A save was stored (also when the form was closed meanwhile). */
    onPersisted: () => void;
    /** A save succeeded while the dialog was open; `notice` replaces the usual success text (photo not saved). */
    onSaved: (notice?: string) => void;
    /** A publication change succeeded while the page was shown; `published` is the stored status (recipe-context-menu-v2 UI-024). */
    onPublished: (published: boolean) => void;
    /** The shown reactions for the read summary and the way to change them; owned by the list, so the card shows changes too. */
    reactionsOf: (read: RecipeReactionSummary) => RecipeReactions;
    /** The list the page belongs to (back link, edit path); All Recipes by default. */
    list?: RecipeListPlace;
}

/**
 * Recipe page at /recipes/:id, /my-recipes/:id or /groups/:groupId/:id (docs/ui-specs/recipe-page-0-5-0.md; history behaviour per
 * recipe-page-v2). The recipe is read once; the edit dialog is prefilled from it and the page shows the recipe the save
 * returned.
 */
export function RecipeDetail({ id, editing, onBack, onCloseEditor, onDeleted, onPersisted, onSaved, onPublished, reactionsOf, list = recipeScopes.all }: RecipeDetailProps) {
    const data = useRecipeRead(() => recipeService.getRecipe(id), id);
    // The recipe returned by the last save replaces the read one (owner, 2026-12-10: no re-read after saving).
    const [saved, setSaved] = useState<Recipe | null>(null);
    const publication = useRecipePublication(id, onPersisted, onPublished);
    const held = saved ?? data.value;
    // The status a publication request stored replaces the held one, again without a re-read (ADR 0016 "Client").
    const recipe = held && publication.stored !== null ? { ...held, is_published: publication.stored } : held;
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
    return <><article aria-labelledby={titleId} className={`mx-auto w-full max-w-[720px] xl:max-w-[1040px] ${recipe ? pagePaddingClass : ''}`}>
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
                    <RecipeAuthorRow username={recipe.author_username} published={recipe.is_published}
                        actions={<RecipeActions recipe={recipe} listPath={list.path} onDeleted={onDeleted} triggerRef={actionsTrigger}
                            publishing={publication.pending} onPublish={publication.setPublished}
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
    {editing && recipe && <RecipeEditor recipe={recipe} onClose={onCloseEditor} returnFocus={actionsTrigger} fallbackFocus={heading}
        onPersisted={persisted} onSaved={(_id, notice) => onSaved(notice)} />}</>;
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
}
/**
 * The ⋯ menu of the author row (recipe-page-0-5-0 UI-047..UI-054 with the order of recipe-reactions UI-019): «Поделиться»
 * (disabled for now) and «Поставить реакцию» for everyone; «Изменить», the publication item and «Удалить» with the edit
 * right (presentation only). The delete confirmation and the reaction picker live outside the menu content, which
 * unmounts when the menu closes.
 */
function RecipeActions({ recipe, listPath, onDeleted, triggerRef, publishing, onPublish, ownReaction, onReact }: RecipeActionsProps) {
    const { profile } = useAuth();
    const navigate = useNavigate();
    const [deleting, setDeleting] = useState(false);
    const [picking, setPicking] = useState(false);
    const canModify = canModifyRecipe(profile, recipe.created_by);
    return <>
        <ActionMenu label="Действия с рецептом" triggerRef={triggerRef}>
            {/* Disabled like the card's item (recipe-card-0-5-0 UI-025) until issue #154 (owner, 2026-12-24); the
                behaviour is ready in recipe-share.ts. */}
            <ActionMenuItem icon={LinkIcon} disabled
                description={recipe.is_published ? undefined : 'Рецепт скрыт — ссылка откроется только у вас'}>Поделиться</ActionMenuItem>
            <ActionMenuItem icon={SmilePlus} onSelect={() => setPicking(true)}>Поставить реакцию</ActionMenuItem>
            {canModify && <>
                <ActionMenuItem icon={Pencil} onSelect={() => navigate(`${listPath}/${recipe.id}/edit`, { state: recipeEntryState('page') })}>Изменить</ActionMenuItem>
                {/* Publishing needs the edit right (ADR 0016 decision 3); the item names the opposite of the current status. */}
                <ActionMenuItem icon={recipe.is_published ? EyeOff : Eye} disabled={publishing}
                    onSelect={() => onPublish(!recipe.is_published)}>{recipe.is_published ? 'Скрыть' : 'Опубликовать'}</ActionMenuItem>
                <ActionMenuSeparator />
                <ActionMenuItem type="destructive" icon={Trash2} onSelect={() => setDeleting(true)}>Удалить</ActionMenuItem>
            </>}
        </ActionMenu>
        {canModify && <DeleteRecipe recipe={recipe} open={deleting} onOpenChange={setDeleting} onDeleted={onDeleted} returnFocus={triggerRef} />}
        <ReactionPicker open={picking} onClose={() => setPicking(false)} anchor={triggerRef} title={recipe.title} own={ownReaction} onChoose={onReact} />
    </>;
}
interface DeleteRecipeProps {
    recipe: Recipe;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onDeleted: () => void;
    returnFocus: RefObject<HTMLElement | null>;
}
function DeleteRecipe({ recipe, open, onOpenChange, onDeleted, returnFocus }: DeleteRecipeProps) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const pending = useRef(false);
    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    async function remove() {
        if (pending.current) return;
        pending.current = true; setBusy(true); setError(false);
        try { await recipeService.deleteRecipe(recipe.id, recipe); if (active.current) { onOpenChange(false); onDeleted(); } }
        catch { if (active.current) setError(true); }
        finally { pending.current = false; if (active.current) setBusy(false); }
    }
    return <AlertDialog.Root open={open} onOpenChange={next => { if (!busy) { onOpenChange(next); setError(false); } }}>
        <AlertDialog.Portal><AlertDialog.Overlay data-slot="recipe-delete-overlay" className="fixed inset-0 z-50 bg-overlay" />
            {/* Opened from the menu, which has already unmounted: focus goes back to its trigger (recipe-context-menu UI-014). */}
            <AlertDialog.Content onCloseAutoFocus={event => { event.preventDefault(); returnFocus.current?.focus(); }}
                className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-popover p-6 text-popover-foreground shadow-(--shadow-menu) md:w-[440px]">
                <AlertDialog.Title className="text-lg font-semibold break-words text-popover-foreground">Удалить «{recipe.title}»?</AlertDialog.Title>
                <AlertDialog.Description className="mt-2 text-sm text-muted-foreground">Рецепт будет удалён, вы уверены?</AlertDialog.Description>
                {error && <p role="alert" className="mt-4 text-sm text-destructive">Не удалось удалить рецепт. Попробуйте ещё раз.</p>}
                {/* UI-056: «Удалить» above «Отмена» below 768px, «Отмена» then «Удалить» at the right from 768px. */}
                <div className="mt-6 flex flex-col-reverse gap-2 md:flex-row md:justify-end">
                    <AlertDialog.Cancel asChild><Button variant="outline" disabled={busy} className="w-full md:w-auto">Отмена</Button></AlertDialog.Cancel>
                    <Button disabled={busy} onClick={() => void remove()}
                        className="w-full bg-destructive text-primary-foreground hover:bg-destructive-hover md:w-auto">Удалить</Button>
                </div>
                {busy && <p role="status" className="mt-4 text-sm">Удаление…</p>}
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
