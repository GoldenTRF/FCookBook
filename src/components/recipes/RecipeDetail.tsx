import { useRecipeRead, canModifyRecipe } from './recipe-state';
import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';
import { AlertDialog } from 'radix-ui';
import { ChevronLeft, Globe, GlobeOff, Pencil, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { ActionMenu, ActionMenuItem } from '@/components/common/ActionMenu';
import { recipeService } from '@/services/recipes';
import { getThumbUrl } from '@/services/recipe-images';
import type { Recipe } from '@/types/recipes';
import { IngredientRows, NamePills, ReadError, RecipeLinks } from './recipe-ui';
import { CheckableRecipeMarkdown } from './CheckableRecipeMarkdown';
import { RecipeEditor } from './RecipeEditor';
import { recipeDialogSidePadding } from './recipe-dialog';
import { recipeScopes } from './recipe-scope';
import type { RecipeScope } from './recipe-scope';
import { recipeEntryState } from './recipe-history';

const sidePadding = recipeDialogSidePadding;
const sectionHeading = 'text-sm/5 font-medium text-muted-foreground';
// Page block in the content area (recipe-page UI-001..UI-003): edge to edge below `sm`, cancelling the `main` padding
// (`p-4`, app-shell-margins UI-005) and filling the viewport under the app top bar (56px, mobile-top-bar-sheet UI-003, UI-020); from
// `sm` a bordered, rounded, shadowless block at the container width that hugs its content. Depends on the top bar
// height (src/components/common/MobileTopBar.tsx) and the `main` padding (AppShell.tsx); keep them in sync. `overflow-clip` keeps the
// content inside the rounded corners without creating a scroll container (UI-007).
const pageBlockClass = '-m-4 flex min-h-[calc(100svh-56px)] flex-col overflow-clip bg-card text-card-foreground sm:m-0 sm:min-h-0 sm:rounded-3xl sm:border';

interface RecipeDetailProps {
    id: string;
    /** Shows the edit dialog over the page (<path>/:id/edit, recipe-page-v2 UI-019) once the recipe is loaded. */
    editing: boolean;
    /** "Назад": back to the same-scope list (recipe-page-v2 UI-017). */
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
    scope?: RecipeScope;
}

/**
 * Recipe page at /recipes/:id or /my-recipes/:id (docs/ui-specs/recipe-page.md; card content per dish-detail-v2).
 * The recipe is read once; the edit dialog is prefilled from it and the page shows the recipe the save returned.
 */
export function RecipeDetail({ id, editing, onBack, onCloseEditor, onDeleted, onPersisted, onSaved, onPublished, scope = 'all' }: RecipeDetailProps) {
    const data = useRecipeRead(() => recipeService.getRecipe(id), id);
    // The recipe returned by the last save replaces the read one (owner, 2026-12-10: no re-read after saving).
    const [saved, setSaved] = useState<Recipe | null>(null);
    const publication = useRecipePublication(id, onPersisted, onPublished);
    const held = saved ?? data.value;
    // The status a publication request stored replaces the held one, again without a re-read (ADR 0016 "Client").
    const recipe = held && publication.stored !== null ? { ...held, is_published: publication.stored } : held;
    const heading = useRef<HTMLHeadingElement>(null);
    // Edit and delete live in the header menu (recipe-context-menu); its trigger gets focus back after their dialogs (UI-014).
    const actionsTrigger = useRef<HTMLButtonElement>(null);
    const listPath = recipeScopes[scope].path;
    const titleId = useId();
    // The title is the page h1 and receives focus when the page opens (UI-012); the component is keyed by recipe id.
    useEffect(() => { heading.current?.focus(); }, []);
    const photo = useRecipePhoto(recipe?.image_full_path ?? null, recipe?.title ?? '');
    const title = recipe?.title ?? (data.loading ? 'Загрузка рецепта' : data.error ? 'Ошибка загрузки рецепта' : 'Просмотр рецепта');
    // Runs for every stored save, also one that completes after the dialog was closed (e.g. by history Back), so the
    // page never keeps showing the recipe from before that save (recipe-page-v2 UI-019).
    function persisted(stored?: Recipe) {
        setSaved(stored ?? null);
        // A publication result is kept over the save's status: the save cannot change it, and its read may predate the result.
        // Stored, but the service could not read it back: read it once more to show the current data.
        if (!stored) data.retry();
        onPersisted();
    }
    return <><article aria-labelledby={titleId} className={pageBlockClass}>
        <div className={`${sidePadding} py-4`}>
            <div className="flex items-center justify-between gap-3">
                <Button variant="ghost" onClick={onBack} className="-ml-2 gap-2 px-2 text-[13px]/[22px]"><ChevronLeft aria-hidden="true" />Назад</Button>
                {recipe && <RecipeActions recipe={recipe} listPath={listPath} onDeleted={onDeleted} triggerRef={actionsTrigger}
                    publishing={publication.pending} onPublish={publication.setPublished} />}
            </div>
            {publication.failure && <p role="alert" className="mt-2 text-sm text-destructive">{publicationFailureText[publication.failure]}</p>}
            {photo && <RecipePhoto photo={photo} />}
            <h1 id={titleId} ref={heading} tabIndex={-1} className="mt-2 outline-none break-words text-center font-serif text-[28px]/9 font-bold">{title}</h1>
        </div>
        {recipe ? <RecipeContent recipe={recipe} />
            : data.loading ? <Body><p role="status">Загрузка рецепта…</p></Body>
            : data.error ? <Body><ReadError retry={data.retry} /></Body>
            : <Body><p>Рецепт не найден</p></Body>}
    </article>
    {/* Loading, error and not-found stay on the page without a dialog. */}
    {editing && recipe && <RecipeEditor recipe={recipe} onClose={onCloseEditor} returnFocus={actionsTrigger} fallbackFocus={heading}
        onPersisted={persisted} onSaved={(_id, notice) => onSaved(notice)} />}</>;
}
type PublicationFailure = 'publish' | 'withdraw';
const publicationFailureText: Record<PublicationFailure, string> = {
    publish: 'Не удалось опубликовать рецепт. Попробуйте ещё раз.',
    withdraw: 'Не удалось отозвать рецепт. Попробуйте ещё раз.'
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
    return { url, alt: `Фото: ${title}`, onError };
}
// The photo's frame: the image's own proportions, limited to 3:4 (tall) .. 2:1 (wide); 4:3 until the image is loaded.
const photoRatio = { min: 3 / 4, max: 2, initial: 4 / 3 };
const photoFrameClass = 'mx-auto mt-2 mb-[18px] aspect-(--recipe-photo-ratio) overflow-hidden rounded-[5px] bg-muted '
    // Height limit per breakpoint; a frame that would be taller narrows instead and stays centred.
    + '[--recipe-photo-max-h:min(60svh,480px)] sm:[--recipe-photo-max-h:min(70svh,560px)] '
    + 'w-[min(100%,calc(var(--recipe-photo-max-h)*var(--recipe-photo-ratio)))]';
// A card inside the page block on every width, between the top row and the title; mb-[18px] plus the title's mt-2
// make a 26 px gap before the centred title (owner, 2026-12-10). The whole image
// is shown, never cropped: inside the ratio limits it fills the frame exactly, beyond them it is letterboxed on the
// muted background. Not lazy: above the fold.
function RecipePhoto({ photo }: { photo: Photo }) {
    const [ratio, setRatio] = useState(photoRatio.initial);
    function loaded(image: HTMLImageElement) {
        if (image.naturalWidth > 0 && image.naturalHeight > 0)
            setRatio(Math.min(photoRatio.max, Math.max(photoRatio.min, image.naturalWidth / image.naturalHeight)));
    }
    return <div className={photoFrameClass} style={{ '--recipe-photo-ratio': ratio } as CSSProperties}>
        <img src={photo.url} alt={photo.alt} decoding="async" className="block size-full object-contain"
            onLoad={event => loaded(event.currentTarget)} onError={() => photo.onError(photo.url)} />
    </div>;
}
function Body({ children }: { children: ReactNode }) {
    return <div className={`flex-1 ${sidePadding} pb-6`}>{children}</div>;
}
function RecipeContent({ recipe }: { recipe: Recipe }) {
    const { profile } = useAuth();
    // Groups are personal: shown only to the recipe's creator, administrators included (recipe-groups UI-051, ADR 0014).
    const own = recipe.created_by !== null && recipe.created_by === profile?.id;
    return <Body><div className="flex flex-col gap-5">
        <section aria-label="Описание" className="flex flex-col gap-1"><h2 className={sectionHeading}>Описание</h2>{recipe.description.trim() ? <CheckableRecipeMarkdown key={recipe.description} recipeId={recipe.id} description={recipe.description} /> : <p className="text-sm/[22.75px]">Описание не добавлено</p>}</section>
        {own && <section aria-label="Группы" className="flex flex-col gap-2"><h2 className={sectionHeading}>Группы</h2>{recipe.groups.length > 0
            ? <NamePills items={recipe.groups} /> : <p className="text-xs font-medium text-muted-foreground">Группы не выбраны</p>}</section>}
        <section aria-label="Тип блюда" className="flex flex-col gap-2"><h2 className={sectionHeading}>Тип блюда</h2><NamePills items={recipe.categories} /></section>
        <section aria-label="Ингредиенты" className="flex flex-col gap-2"><h2 className={sectionHeading}>Ингредиенты</h2><IngredientRows ingredients={recipe.ingredients} /></section>
        <section aria-label="Ссылки" className="flex flex-col gap-2"><h2 className={sectionHeading}>Ссылки</h2><RecipeLinks links={recipe.links} />{recipe.links.length === 0 && <p className="text-sm text-muted-foreground">Ссылки не добавлены</p>}</section>
    </div></Body>;
}
interface RecipeActionsProps {
    recipe: Recipe;
    listPath: string;
    onDeleted: () => void;
    triggerRef: RefObject<HTMLButtonElement | null>;
    /** A publication request runs: its item stays visible but disabled (recipe-context-menu-v2 UI-023). */
    publishing: boolean;
    onPublish: (published: boolean) => void;
}
/**
 * The header "⋯" menu (recipe-context-menu UI-004, UI-008, UI-011, UI-012; v2 UI-019..UI-022). Each item has its own
 * right; without any item there is no trigger. The delete confirmation lives outside the menu content, which unmounts
 * when the menu closes.
 */
function RecipeActions({ recipe, listPath, onDeleted, triggerRef, publishing, onPublish }: RecipeActionsProps) {
    const { profile } = useAuth();
    const navigate = useNavigate();
    const [deleting, setDeleting] = useState(false);
    const canEdit = canModifyRecipe(profile, recipe.created_by);
    const canDelete = canModifyRecipe(profile, recipe.created_by);
    if (!canEdit && !canDelete) return null;
    return <>
        <ActionMenu label="Действия с рецептом" triggerRef={triggerRef}>
            {canEdit && <ActionMenuItem icon={Pencil} onSelect={() => navigate(`${listPath}/${recipe.id}/edit`, { state: recipeEntryState('page') })}>Изменить</ActionMenuItem>}
            {/* Publishing needs the edit right (ADR 0016 decision 3); the item names the opposite of the current status. */}
            {canEdit && <ActionMenuItem icon={recipe.is_published ? GlobeOff : Globe} disabled={publishing}
                onSelect={() => onPublish(!recipe.is_published)}>{recipe.is_published ? 'Отозвать' : 'Опубликовать'}</ActionMenuItem>}
            {canDelete && <ActionMenuItem type="destructive" icon={Trash2} onSelect={() => setDeleting(true)}>Удалить</ActionMenuItem>}
        </ActionMenu>
        {canDelete && <DeleteRecipe recipe={recipe} open={deleting} onOpenChange={setDeleting} onDeleted={onDeleted} returnFocus={triggerRef} />}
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
        <AlertDialog.Portal><AlertDialog.Overlay className="fixed inset-0 z-50 bg-foreground/40" />
            {/* Opened from the menu, which has already unmounted: focus goes back to its trigger (UI-014). */}
            <AlertDialog.Content onCloseAutoFocus={event => { event.preventDefault(); returnFocus.current?.focus(); }} className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-y-auto rounded-3xl border bg-card p-6 text-card-foreground shadow-xl">
                <AlertDialog.Title className="break-words text-xl font-semibold">Удалить «{recipe.title}»?</AlertDialog.Title>
                <AlertDialog.Description className="text-sm text-muted-foreground">Рецепт будет удалён, вы уверены?</AlertDialog.Description>
                {error && <p role="alert" className="text-sm text-destructive">Не удалось удалить рецепт. Попробуйте ещё раз.</p>}
                <div className="flex justify-between gap-3"><AlertDialog.Cancel asChild><Button variant="outline" disabled={busy}>Отмена</Button></AlertDialog.Cancel><Button variant="destructive" disabled={busy} onClick={() => void remove()}>Удалить</Button></div>
                {busy && <p role="status">Удаление…</p>}
            </AlertDialog.Content>
        </AlertDialog.Portal>
    </AlertDialog.Root>;
}
