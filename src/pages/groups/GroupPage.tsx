import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { GroupDeleteDialog } from '@/components/groups/GroupDeleteDialog';
import { groupNoticeState, groupPath, isGroupRenameRequest } from '@/components/groups/group-navigation';
import { GroupLoadError, GroupStateBlock, groupStateTitleClass } from '@/components/groups/GroupStateBlock';
import { GroupTitle, type GroupRenameOutcome } from '@/components/groups/GroupTitle';
import { Skeleton } from '@/components/common/Skeleton';
import { samePath } from '@/components/recipes/create-recipe-navigation';
import { formatRecipeCount } from '@/components/recipes/formatRecipeCount';
import { RecipeCard } from '@/components/recipes/RecipeCard';
import { RecipeCardGrid } from '@/components/recipes/RecipeCardGrid';
import { RecipeDetail } from '@/components/recipes/RecipeDetail';
import { CategoryFilterSelect } from '@/components/recipes/RecipePickers';
import { recipeAccessKey, useRecipeRead } from '@/components/recipes/recipe-state';
import { ErrorToast, SuccessToast } from '@/components/recipes/SuccessToast';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { filterBySelectedIds } from '@/lib/recipe-list-filter-rules';
import { recipeService, RecipeGroupNameTakenError } from '@/services/recipes';
import { useListFilter } from '@/pages/recipes/useListFilter';
import { useRecipeListRoutes } from '@/pages/recipes/useRecipeListRoutes';
import type { Category } from '@/types/recipes';

const failures = {
    rename: 'Не удалось переименовать группу. Попробуйте ещё раз.',
    delete: 'Не удалось удалить группу. Попробуйте ещё раз.'
} as const;

/**
 * The group page `/groups/:groupId` (docs/ui-specs/groups-page.md UI-039..UI-058, groups-page-v2.md UI-055, UI-071) and,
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
    const recipesRead = useRecipeRead(() => recipeService.listGroupRecipes(groupId), revision);
    // Owner decision 2 (2026-12-27): the selection is not stored, each visit starts unfiltered.
    const categoryFilter = useListFilter(recipeService.listCategories, null, profile?.id ?? '');
    // A successful rename replaces the read name until the group is read again.
    const [renamed, setRenamed] = useState<{ source: typeof group.value; name: string } | null>(null);
    const name = group.value && renamed?.source === group.value ? renamed.name : group.value?.name;
    const list = { path: groupPath(groupId), title: name ?? 'Группа' };
    const { recipes, container, heading, fail, toast, errorToast, cardProps, detailProps } = useRecipeListRoutes({
        list, id, editor, items: recipesRead.value, loading: group.loading || recipesRead.loading, onListChanged: () => setRevision(value => value + 1)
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

    const retry = () => { group.retry(); recipesRead.retry(); };
    const shown = filterBySelectedIds(recipes, categoryFilter.selectedIds, recipe => recipe.categories.map(({ id: categoryId }) => categoryId));

    // A recipe of the group (owner decision 2026-12-27) opens only once the group is known; until then, and when the group
    // is missing or its read failed, the group's own state shows. The recipe page does not wait for the group recipes.
    const listShown = !id;
    let content: ReactNode;
    if (group.loading || (listShown && group.value && recipesRead.loading)) {
        content = <GroupSection><BackLink /><HeaderSkeleton /><Toolbar filter={categoryFilter} /><CardsSkeleton /></GroupSection>;
    } else if (group.error || (listShown && recipesRead.error)) {
        content = <GroupSection><BackLink /><GroupLoadError heading="h1" title="Не удалось загрузить группу" onRetry={retry} /></GroupSection>;
    } else if (!group.value || name === undefined) content = <NotFound />;
    else if (id) content = <RecipeDetail key={id} id={id} {...detailProps(id)} />;
    else {
        let body: ReactNode;
        if (recipes.length === 0) body = <EmptyGroup />;
        else if (shown.length === 0) {
            // v2 UI-055: only the filters exist until the search arrives (#71, #109).
            body = <div className="flex flex-col items-start gap-4">
                <p className="text-muted-foreground">В группе «{name}» нет рецептов по выбранным фильтрам.</p>
                <Button variant="outline" onClick={categoryFilter.clear} className="h-11 md:h-10">Сбросить фильтры</Button>
            </div>;
        } else {
            body = <RecipeCardGrid>
                {shown.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} {...cardProps(recipe, shown)} />)}
            </RecipeCardGrid>;
        }
        content = <GroupSection>
            <BackLink />
            <header className="flex flex-col gap-1 lg:gap-2">
                <GroupTitle name={name} color={group.value.color} initialEditing={renameOnOpen} onRename={rename}
                    onDelete={() => setDeleteOpen(true)} headingRef={heading} menuTriggerRef={menuTrigger} />
                {/* UI-043: the count of the recipes listed below, so both follow each re-read together. */}
                <p className="text-sm text-muted-foreground">{formatRecipeCount(recipes.length)}</p>
            </header>
            {recipes.length > 0 && <Toolbar filter={categoryFilter} />}
            {body}
        </GroupSection>;
    }

    return <>
        <div ref={container}>{content}</div>
        <GroupDeleteDialog open={deleteOpen} name={name ?? ''} onConfirm={confirmDelete} onClose={() => setDeleteOpen(false)}
            returnFocus={() => menuTrigger.current} />
        <SuccessToast {...toast} />
        <ErrorToast {...errorToast} />
    </>;
}

function GroupSection({ children }: { children: ReactNode }) {
    return <section className="flex flex-col gap-6">{children}</section>;
}

// UI-039: 24px high from 1024px, a 44px target below.
function BackLink() {
    return <Link to="/groups" className="inline-flex h-11 items-center gap-2 self-start rounded-(--radius-control) text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring lg:h-6">
        <ArrowLeft aria-hidden="true" className="size-4" />Группы
    </Link>;
}

// UI-051: the «Мои рецепты» toolbar without the «Группы» filter: «Тип блюда» full width below 640px, a quarter from 640px.
function Toolbar({ filter }: { filter: ReturnType<typeof useListFilter<Category>> }) {
    return <div className="flex flex-col gap-4 sm:flex-row">
        <div className="w-full sm:w-1/4">
            <CategoryFilterSelect categories={filter.options} selected={filter.selected} onToggle={filter.toggle} />
        </div>
    </div>;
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

// UI-053: recipe card skeletons in the card grid (UI-052).
function CardsSkeleton() {
    return <div aria-hidden="true">
        <RecipeCardGrid>
            {Array.from({ length: 3 }, (_, index) => <div key={index} className="overflow-hidden rounded-[8px]">
                <Skeleton className="aspect-[4/3] w-full rounded-none" />
                <div className="flex flex-col gap-2 px-4 pt-3 pb-4"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-1/2" /></div>
            </div>)}
        </RecipeCardGrid>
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
