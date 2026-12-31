import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { GroupDeleteDialog } from '@/components/groups/GroupDeleteDialog';
import { GroupGhostCard } from '@/components/groups/GroupGhostCard';
import { groupNoticeState, groupPath, isGroupRenameRequest } from '@/components/groups/group-navigation';
import { GroupLoadError, GroupStateBlock, groupStateTitleClass } from '@/components/groups/GroupStateBlock';
import { GroupTitle, type GroupRenameOutcome } from '@/components/groups/GroupTitle';
import { Skeleton } from '@/components/common/Skeleton';
import { samePath } from '@/components/recipes/create-recipe-navigation';
import { formatRecipeCount } from '@/components/recipes/formatRecipeCount';
import { RecipeCard } from '@/components/recipes/RecipeCard';
import { recipeCardFirstControl } from '@/components/recipes/recipe-card-ids';
import { RecipeCardGrid, RecipeCardGridSkeleton } from '@/components/recipes/RecipeCardGrid';
import { RecipeListFilters } from '@/components/recipes/filters';
import { RecipeDetail } from '@/components/recipes/RecipeDetail';
import { RecipeListNoResults } from '@/components/recipes/RecipeListStates';
import { recipeAccessKey, useRecipeRead } from '@/components/recipes/recipe-state';
import { Toasts } from '@/components/common/Toasts';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { filterBySelectedIds } from '@/lib/recipe-list-filter-rules';
import { recipeService, RecipeGroupNameTakenError } from '@/services/recipes';
import { categoryFilterSection } from '@/pages/recipes/listFilterSections';
import { useListFilter } from '@/pages/recipes/useListFilter';
import { useCardFactFilters } from '@/pages/recipes/useCardFactFilters';
import { useGhostRemoval } from '@/pages/recipes/useGhostRemoval';
import { useRecipeListRoutes } from '@/pages/recipes/useRecipeListRoutes';
import type { AvailableGroupRecipe, GroupRecipeEntry } from '@/types/recipes';

const failures = {
    rename: 'Не удалось переименовать группу. Попробуйте ещё раз.',
    delete: 'Не удалось удалить группу. Попробуйте ещё раз.',
    removeGhost: 'Не удалось убрать рецепт из группы. Попробуйте ещё раз.'
} as const;

/**
 * The group page `/groups/:groupId` (docs/ui-specs/groups-page.md UI-039..UI-058, groups-page-v2.md UI-071, recipe-list-states.md,
 * with the ghosts of group-ghost-card.md) and,
 * by owner decision of 2026-12-27, its recipes at `/groups/:groupId/:id` and `/groups/:groupId/:id/edit`. Keyed by group
 * and account, so no state crosses either.
 */
export function GroupPage({ editor = false }: { editor?: boolean }) {
    const { profile, session } = useAuth();
    const { groupId = '' } = useParams();
    return <GroupView key={`${groupId}:${recipeAccessKey(session?.user.id, profile)}`} groupId={groupId} editor={editor} />;
}

function GroupView({ groupId, editor }: { groupId: string; editor: boolean }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { profile } = useAuth();
    const group = useRecipeRead(() => recipeService.getGroup(groupId));
    const [revision, setRevision] = useState(0);
    const recipesRead = useRecipeRead(() => recipeService.listGroupEntries(groupId), revision);
    // One array per read: the list routes keep their card patches per read identity.
    const readable = useMemo(() => recipesRead.value?.filter((entry): entry is AvailableGroupRecipe => !entry.is_unavailable), [recipesRead.value]);
    // Owner decision 2 (2026-12-27): the selection is not stored, each visit starts unfiltered.
    const categoryFilter = useListFilter(recipeService.listCategories, null, profile?.id ?? '');
    const factFilters = useCardFactFilters(null, profile?.id ?? '');
    // A successful rename replaces the read name until the group is read again.
    const [renamed, setRenamed] = useState<{ source: typeof group.value; name: string } | null>(null);
    const name = group.value && renamed?.source === group.value ? renamed.name : group.value?.name;
    const list = { path: groupPath(groupId), title: name ?? 'Группа' };
    const { recipes, container, heading, notify, fail, toasts, cardProps, detailProps } = useRecipeListRoutes({
        list, id, editor, items: readable, loading: group.loading || recipesRead.loading, onListChanged: () => setRevision(value => value + 1),
        leavesList: groupIds => !groupIds.includes(groupId)
    });

    // Folder menu «Переименовать» (groups-page-v2 UI-019): the title opens in edit mode once; the history state is cleared so
    // that reload, Back and Forward do not repeat it, and opening a recipe drops the request.
    const [renameOnOpen, setRenameOnOpen] = useState(() => isGroupRenameRequest(location.state));
    if (renameOnOpen && id) setRenameOnOpen(false);
    const renameRequested = isGroupRenameRequest(location.state);
    useEffect(() => {
        if (renameRequested) void navigate(samePath(location), { replace: true, state: null });
    }, [renameRequested, location, navigate]);

    async function rename(next: string): Promise<GroupRenameOutcome> {
        const source = group.value;
        try {
            await recipeService.renameGroup(groupId, next);
            setRenamed({ source, name: next });
            return 'saved';
        } catch (error) {
            if (error instanceof RecipeGroupNameTakenError) return 'taken';
            fail(failures.rename);
            return 'failed';
        }
    }

    const [deleteOpen, setDeleteOpen] = useState(false);
    const menuTrigger = useRef<HTMLButtonElement | null>(null);
    async function confirmDelete() {
        const deleted = name ?? '';
        try {
            await recipeService.deleteGroup(groupId);
            // UI-033: the list shows the toast; the deleted group's entry is replaced, so Back does not reach «Группа не найдена».
            void navigate('/groups', { replace: true, state: groupNoticeState(`Группа «${deleted}» удалена`) });
        } catch { fail(failures.delete); }
    }

    // group-ghost-card UI-011, UI-012: a ghost leaves at once and returns after a failed save.
    const ghosts = useGhostRemoval({
        save: recipeId => recipeService.removeUnavailableGroupRecipe(groupId, recipeId),
        onRemoved: () => notify(`Рецепт убран из группы «${name ?? ''}»`), onFailed: () => fail(failures.removeGhost)
    });
    const retry = () => { group.retry(); recipesRead.retry(); };
    // Ghost UI-001, UI-002: the read gives the order of readable cards (as the list routes patch them) and ghosts.
    const readableById = new Map(recipes.map(recipe => [recipe.id, recipe]));
    const entries = (recipesRead.value ?? []).flatMap((entry): GroupRecipeEntry[] => {
        if (entry.is_unavailable) return ghosts.isRemoved(entry.id) ? [] : [entry];
        const recipe = readableById.get(entry.id);
        return recipe ? [recipe] : [];
    });
    // Ghost UI-005, recipe-filters-difficulty-time UI-006: a ghost matches by the dish types, difficulty and time of its snapshot.
    const shown = filterBySelectedIds(factFilters.apply(entries), categoryFilter.selectedIds, entry => entry.categories.map(({ id: categoryId }) => categoryId));
    const shownReadable = shown.filter((entry): entry is AvailableGroupRecipe => !entry.is_unavailable);

    // Ghost UI-013: after a ghost's removal, the first control of the card that followed it, else of the one before it, else
    // the h1 (also when the empty group state replaces the list).
    const focusAfterRemoval = useRef<string[] | null>(null);
    useEffect(() => {
        const candidates = focusAfterRemoval.current;
        if (!candidates) return;
        focusAfterRemoval.current = null;
        (candidates.map(recipeCardFirstControl).find(element => element) ?? heading.current)?.focus();
    });
    function removeGhost(recipeId: string) {
        const index = shown.findIndex(({ id: shownId }) => shownId === recipeId);
        focusAfterRemoval.current = [shown[index + 1], shown[index - 1]].flatMap(card => card ? [card.id] : []);
        ghosts.remove(recipeId);
    }

    // A recipe of the group (owner decision 2026-12-27) opens only once the group is known; until then, and when the group
    // is missing or its read failed, the group's own state shows. The recipe page does not wait for the group recipes.
    const listShown = !id;
    // recipe-filters-panel UI-003, recipe-filters-difficulty-time UI-001: «Тип блюда», «Сложность», «Время приготовления»; shown
    // while the group loads and with entries (groups-page UI-051).
    const resetFilters = () => { categoryFilter.clear(); factFilters.clear(); };
    const filters = <RecipeListFilters sections={[categoryFilterSection(categoryFilter), ...factFilters.sections]} resultCount={shownReadable.length}
        onReset={resetFilters} />;
    let content: ReactNode;
    if (group.loading || (listShown && group.value && recipesRead.loading)) {
        content = <GroupSection><BackLink /><HeaderSkeleton />{filters}<RecipeCardGridSkeleton /></GroupSection>;
    } else if (group.error || (listShown && recipesRead.error)) {
        content = <GroupSection><BackLink /><GroupLoadError heading="h1" title="Не удалось загрузить группу" onRetry={retry} /></GroupSection>;
    } else if (!group.value || name === undefined) content = <NotFound />;
    else if (id) content = <RecipeDetail key={id} id={id} {...detailProps(id)} />;
    else {
        let body: ReactNode;
        // Ghost UI-004: the empty state only without cards and ghosts.
        if (entries.length === 0) body = <EmptyGroup />;
        // recipe-list-states UI-006: the shared No results block.
        else if (shown.length === 0) body = <RecipeListNoResults onReset={resetFilters} />;
        else {
            // Favourites ghost UI-009: a ghost is taller by its button; the cards of a row keep their own height.
            body = <RecipeCardGrid className="items-start">
                {shown.map(entry => entry.is_unavailable
                    ? <GroupGhostCard key={entry.id} recipe={entry} groupName={name} onRemove={() => removeGhost(entry.id)} />
                    : <RecipeCard key={entry.id} recipe={entry} {...cardProps(entry, shownReadable)} />)}
            </RecipeCardGrid>;
        }
        content = <GroupSection>
            <BackLink />
            <header className="flex flex-col gap-1 lg:gap-2">
                <GroupTitle name={name} color={group.value.color} initialEditing={renameOnOpen} onRename={rename}
                    onDelete={() => setDeleteOpen(true)} headingRef={heading} menuTriggerRef={menuTrigger} />
                {/* UI-043: the count of the recipes listed below, so both follow each re-read together; ghosts never count (ghost UI-003). */}
                <p className="text-sm text-muted-foreground">{formatRecipeCount(recipes.length)}</p>
            </header>
            {entries.length > 0 && filters}
            {body}
        </GroupSection>;
    }

    return <>
        <div ref={container}>{content}</div>
        <GroupDeleteDialog open={deleteOpen} name={name ?? ''} onConfirm={confirmDelete} onClose={() => setDeleteOpen(false)}
            returnFocus={() => menuTrigger.current} />
        <Toasts {...toasts} />
    </>;
}

function GroupSection({ children }: { children: ReactNode }) {
    return <section className="flex flex-col gap-4 lg:gap-6">{children}</section>;
}

// UI-039: 24px high from 1024px, a 44px target below.
function BackLink() {
    return <Link to="/groups" className="inline-flex h-11 items-center gap-2 self-start rounded-(--radius-control) text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring lg:h-6">
        <ArrowLeft aria-hidden="true" className="size-4" />Группы
    </Link>;
}

// UI-053: the title row and the description as --muted bars.
function HeaderSkeleton() {
    return <div role="status" aria-busy="true" className="flex flex-col gap-1 lg:gap-2">
        <span className="sr-only">Загрузка группы…</span>
        <div aria-hidden="true" className="flex min-h-11 items-center gap-2 lg:min-h-10">
            <Skeleton className="size-3 rounded-full" />
            <Skeleton className="h-8 w-48 lg:h-9" />
        </div>
        <Skeleton className="h-5 w-24" />
    </div>;
}

// UI-054: the empty group points to «Мои рецепты», where recipes are added to groups.
function EmptyGroup() {
    return <GroupStateBlock>
        <BookOpen aria-hidden="true" className="size-8 text-icon" />
        <h2 className={groupStateTitleClass}>В группе пока нет рецептов</h2>
        <p className="text-sm text-muted-foreground">Откройте рецепт, нажмите ⋯ и выберите «Группы…», чтобы добавить его сюда.</p>
        <Button asChild className="mt-2 h-11 gap-2 rounded-(--radius-control) px-4 md:h-10">
            <Link to="/my-recipes">Перейти в Мои рецепты<ArrowRight aria-hidden="true" className="size-4" /></Link>
        </Button>
    </GroupStateBlock>;
}

// UI-056: no back link and no header; «Группы» stays current in the navigation (UI-003).
function NotFound() {
    return <GroupStateBlock>
        <h1 className={groupStateTitleClass}>Группа не найдена</h1>
        <p className="text-sm text-muted-foreground">Возможно, её удалили или ссылка устарела.</p>
        <Button asChild variant="outline" className="mt-2 h-11 md:h-10"><Link to="/groups">Ко всем группам</Link></Button>
    </GroupStateBlock>;
}
