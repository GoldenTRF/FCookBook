import { startTransition, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { recipeCardActionsId } from '@/components/recipes/recipe-card-ids';
import type { RecipeCardActionHandlers } from '@/components/recipes/RecipeCardActions';
import { isOpenedFrom, recipeEntryState, useLeaveRecipeEntry } from '@/components/recipes/recipe-history';
import type { RecipeListPlace } from '@/components/recipes/recipe-scope';
import { useRecipeFavourites } from '@/components/recipes/useRecipeFavourites';
import { useRecipeReactions } from '@/components/recipes/useRecipeReactions';
import { useToasts, type ToastMessage, type ToastTone } from '@/components/common/useToasts';
import type { RecipeGroup, RecipeListItem, RecipeReactionSummary } from '@/types/recipes';

interface RecipeListRoutesOptions<T extends RecipeListItem> {
    list: RecipeListPlace;
    /** The recipe of `<path>/:id`, or undefined on the list itself. */
    id: string | undefined;
    editor: boolean;
    /** The value of the current list read; publication patches belong to it. */
    items: T[] | undefined;
    /** A list (re-)read is pending: focus returns to a card only once it settled. */
    loading: boolean;
    /** A recipe was stored, deleted or (un)published from its page, or deleted from a card: the caller re-reads the list once. */
    onListChanged: () => void;
    /**
     * A group page: true when a recipe with these groups no longer belongs to the list, so a saved «Группы рецепта» dialog
     * removes its card without a re-read (recipe-groups-dialog UI-034, UI-035).
     */
    leavesList?: (groupIds: readonly string[]) => boolean;
    /** The «Группы рецепта» dialog stored a recipe's groups, from a card or the recipe page (recipe-groups-dialog UI-036). */
    onGroupsSaved?: (groups: RecipeGroup[]) => void;
}

/**
 * The list, recipe page and edit form of one list (`<path>`, `<path>/:id`, `<path>/:id/edit`; All Recipes, My Recipes and a
 * group page, issue #48 and #173): history-aware ways out, success notices, card focus on return and card publication
 * patches, the viewer's reaction changes (recipe-reactions UI-029..UI-033) and the list's toast stack (toasts.md). The component that uses it renders all three routes, so its state survives the navigation that follows a success.
 */
export function useRecipeListRoutes<T extends RecipeListItem>({ list, id, editor, items, loading, onListChanged, leavesList, onGroupsSaved }: RecipeListRoutesOptions<T>) {
    const navigate = useNavigate();
    const location = useLocation();
        // A publication change from a card patches its status here, without a re-read (recipe-card-0-5-0 UI-032); the patches
    // belong to one list read, so the next read drops them.
    const [published, setPublished] = useState<{ list: T[] | undefined; byId: Record<string, boolean> }>({ list: undefined, byId: {} });
    const patches = published.list === items ? published.byId : {};
    // Groups saved in the «Группы рецепта» dialog, by recipe, for the same list read (recipe-groups-dialog UI-034 … UI-036): a
    // card that left a group page is dropped, a «Мои рецепты» item gets the new group ids; the next read replaces both.
    const [grouped, setGrouped] = useState<{ list: T[] | undefined; byId: Record<string, string[]> }>({ list: undefined, byId: {} });
    const groupPatches = grouped.list === items ? grouped.byId : {};
    const recipes = (items ?? []).flatMap(recipe => {
        const groupIds = recipe.id in groupPatches ? groupPatches[recipe.id] : undefined;
        if (groupIds && leavesList?.(groupIds)) return [];
        const shown = recipe.id in patches ? { ...recipe, is_published: patches[recipe.id] } : recipe;
        return groupIds && 'group_ids' in shown ? [{ ...shown, group_ids: groupIds }] : [shown];
    });
    // To the list after create and delete, to the recipe page after an edit (recipe-page UI-010, UI-011; recipe-page-v2 UI-018, UI-019; issue #53 T-12).
    // One toast stack per list (toasts.md UI-010): its successes, reaction failures here and the caller's own failures
    // through `fail`; a toast disappears with the list.
    const { show, toasts } = useToasts();
    const notify = (message: string, tone: ToastTone = 'success') => show(message, tone);
    const fail = (message: string) => show(message, 'error');
    // Reaction changes from the recipe page (and the picker) live here, so the card shows them too (recipe-reactions UI-030..UI-033).
    const reactionsOf = useRecipeReactions(items, () => fail('Не удалось сохранить реакцию'));
    // ♥ changes from the cards and the recipe page live here too, so both show them (favourites-page UI-025..UI-028). Every
    // successful save names the state it stored (favourites-page-v2 UI-001..UI-003).
    const favourites = useRecipeFavourites(() => fail('Не удалось обновить «Избранное»'));
    const favouriteOf = (recipeId: string, read: boolean) => favourites(recipeId, read,
        stored => notify(stored ? 'Рецепт добавлен в «Избранное»' : 'Рецепт убран из «Избранного»'));
    // A success leaves its entry by going back or by a replace (recipe-page-v2 UI-017..UI-019). The notice waits for
    // the location to change and is set while rendering that change, so its text reaches the live region in the same
    // commit that removes the modal dialog, not earlier while assistive technology still treats the page as hidden.
    // A browser reports Back as a later popstate, so a notice set together with the navigate call would come too early.
    const [leaving, setLeaving] = useState<{ from: string; notice: ToastMessage } | null>(null);
    if (leaving && leaving.from !== location.key) {
        setLeaving(null);
        notify(leaving.notice.message, leaving.notice.tone);
    }
    // Shared by the page's own ways out, so a second one before the first lands is ignored (recipe-history.ts).
    const leave = useLeaveRecipeEntry();
    const succeed = (notice: ToastMessage, origin: 'list' | 'page', path: string) => startTransition(() => {
        if (leave(origin, path)) setLeaving({ from: location.key, notice });
    });
    const container = useRef<HTMLDivElement | null>(null);
    const heading = useRef<HTMLHeadingElement | null>(null);
    // The card that opened the recipe page (its link) or the edit form (its ⋯), and whether that page was shown
    // (recipe-page UI-012, recipe-card-0-5-0 UI-027).
    const openedFrom = useRef<{ id: string; target: 'link' | 'actions' } | null>(null);
    const pageShown = useRef(false);
    useEffect(() => {
        if (id || editor) { pageShown.current = Boolean(id); return; }
        // A list re-read (after a save or delete) is awaited, so the card it shows can take focus.
        if (!pageShown.current || loading) return;
        pageShown.current = false;
        // Back on the list: focus the originating card link or ⋯, or the list h1 when that card is not rendered.
        const origin = openedFrom.current;
        const selector = origin && (origin.target === 'actions' ? `[id="${recipeCardActionsId(origin.id)}"]` : `a[href="${list.path}/${origin.id}"]`);
        const card = selector ? container.current?.querySelector<HTMLElement>(selector) : null;
        openedFrom.current = null;
        (card ?? heading.current)?.focus();
    }, [id, editor, list.path, loading]);
    // After a delete from a card the list re-reads once; once that read settled, focus goes to the ⋯ of the card that followed
    // the deleted one, else the one before it, else the list h1 (recipe-action-menu UI-020).
    const deletedFrom = useRef<{ read: T[] | undefined; candidates: string[] } | null>(null);
    useEffect(() => {
        const pending = deletedFrom.current;
        if (!pending || loading || items === pending.read) return;
        deletedFrom.current = null;
        const card = pending.candidates.map(candidate => container.current?.querySelector<HTMLElement>(`[id="${recipeCardActionsId(candidate)}"]`))
            .find(element => element);
        (card ?? heading.current)?.focus();
    }, [items, loading]);
    // A card that left the group page (UI-034): focus the ⋯ of the card that followed it, else the one before it, else the h1.
    const leftFrom = useRef<string[] | null>(null);
    useEffect(() => {
        const candidates = leftFrom.current;
        if (!candidates) return;
        leftFrom.current = null;
        const card = candidates.map(candidate => container.current?.querySelector<HTMLElement>(`[id="${recipeCardActionsId(candidate)}"]`))
            .find(element => element);
        (card ?? heading.current)?.focus();
    }, [grouped]);
    // The edit dialog sizes itself to the list block (recipe-dialog.ts).
    useEffect(() => {
        const element = container.current;
        if (!element) return;
        const measure = () => {
            const width = element.getBoundingClientRect().width;
            if (width > 0) element.style.setProperty('--recipe-content-width', `${width}px`);
        };
        measure();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        observer?.observe(element);
        window.addEventListener('resize', measure);
        return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
    }, []);
    // The edit form opened from a card returns to the list, otherwise to the recipe page (recipe-card-0-5-0 UI-027).
    const editorOrigin = isOpenedFrom(location.state, 'list') ? 'list' : 'page';
    const editorExit = (recipeId: string) => editorOrigin === 'list' ? list.path : `${list.path}/${recipeId}`;
    // Shared by the card and the recipe page, so a change on either one shows on the card (UI-032).
    const patchPublished = (recipeId: string, value: boolean) =>
        setPublished(current => ({ list: items, byId: { ...(current.list === items ? current.byId : {}), [recipeId]: value } }));
    const publishedNotice = (value: boolean) => notify(value ? 'Рецепт опубликован' : 'Рецепт скрыт');
    const patchGroups = (recipeId: string, groups: RecipeGroup[]) => {
        setGrouped(current => ({ list: items, byId: { ...(current.list === items ? current.byId : {}), [recipeId]: groups.map(group => group.id) } }));
        onGroupsSaved?.(groups);
    };
    const neighbours = (recipeId: string, shown: readonly RecipeListItem[]) => {
        const index = shown.findIndex(({ id: shownId }) => shownId === recipeId);
        return [shown[index + 1], shown[index - 1]].flatMap(card => card ? [card.id] : []);
    };
    // recipe-action-menu UI-015: ⋯ on every card; its items follow the viewer's role (RecipeActionMenu). `shown` is the
    // order the cards are shown in, for the focus after a delete (UI-020).
    const cardActions = (recipe: RecipeListItem, shown: readonly RecipeListItem[]): RecipeCardActionHandlers => ({
        onEdit: () => {
            openedFrom.current = { id: recipe.id, target: 'actions' };
            void navigate(`${list.path}/${recipe.id}/edit`, { state: recipeEntryState('list') });
        },
        onPublished: value => { patchPublished(recipe.id, value); publishedNotice(value); },
        // recipe-reactions UI-029: the card picker saves through the same list-level reactions as the recipe page.
        onReact: reaction => { reactionsOf(recipe.id, recipe.reactions).choose(reaction); },
        // The user stays on the list (UI-020): the notice, one re-read, then the focus above.
        onDeleted: () => {
            deletedFrom.current = { read: items, candidates: neighbours(recipe.id, shown) };
            notify('Успешно удалено');
            onListChanged();
        },
        onGroupsSaved: groups => {
            if (leavesList?.(groups.map(group => group.id))) leftFrom.current = neighbours(recipe.id, shown);
            patchGroups(recipe.id, groups);
        }
    });
    const cardProps = (recipe: RecipeListItem, shown: readonly RecipeListItem[]) => ({
        listPath: list.path,
        actions: cardActions(recipe, shown),
        reactions: reactionsOf(recipe.id, recipe.reactions),
        favourite: favouriteOf(recipe.id, recipe.is_favorite),
        onClick: () => { openedFrom.current = { id: recipe.id, target: 'link' }; }
    });
    const detailProps = (recipeId: string) => ({
        list, editing: editor,
        reactionsOf: (read: RecipeReactionSummary) => reactionsOf(recipeId, read),
        favouriteOf: (read: boolean) => favouriteOf(recipeId, read),
        onBack: () => { leave('list', list.path); },
        onCloseEditor: () => { leave(editorOrigin, editorExit(recipeId)); },
        onPersisted: onListChanged,
        onSaved: (notice?: ToastMessage) => succeed(notice ?? { message: 'Успешно сохранено', tone: 'success' }, editorOrigin, editorExit(recipeId)),
        // The page stays where it is: only the notice, no navigation (recipe-context-menu-v2 UI-024).
        onPublished: (value: boolean) => { patchPublished(recipeId, value); publishedNotice(value); },
        // UI-035: the page stays; the list it returns to shows the change.
        onGroupsSaved: (groups: RecipeGroup[]) => patchGroups(recipeId, groups),
        onDeleted: () => startTransition(() => {
            // The list re-reads once; the page reads by recipe id only, so the deleted recipe is never re-read.
            onListChanged();
            succeed({ message: 'Успешно удалено', tone: 'success' }, 'list', list.path);
        })
    });
    return { recipes, container, heading, notify, fail, toasts, cardProps, detailProps, favouriteOf };
}
