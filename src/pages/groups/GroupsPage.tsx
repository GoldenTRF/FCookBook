import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Folder, Plus } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { FolderTile } from '@/components/groups/FolderTile';
import { GroupCreateDialog, type GroupCreateOutcome } from '@/components/groups/GroupCreateDialog';
import { GroupDeleteDialog } from '@/components/groups/GroupDeleteDialog';
import { GroupLoadError, GroupStateBlock, groupStateTitleClass } from '@/components/groups/GroupStateBlock';
import { groupNotice, groupPath, groupRenameState } from '@/components/groups/group-navigation';
import { samePath } from '@/components/recipes/create-recipe-navigation';
import { recipeAccessKey, useRecipeRead } from '@/components/recipes/recipe-state';
import { ErrorToast, SuccessToast, type SuccessNotice } from '@/components/recipes/SuccessToast';
import { Skeleton } from '@/components/common/Skeleton';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { RECIPE_GROUP_LIMIT } from '@/lib/recipe-group-rules';
import { recipeService, RecipeGroupLimitError, RecipeGroupNameTakenError } from '@/services/recipes';
import type { RecipeGroupColor, RecipeGroupSummary } from '@/types/recipes';

const failures = {
    create: 'Не удалось создать группу. Попробуйте ещё раз.',
    delete: 'Не удалось удалить группу. Попробуйте ещё раз.',
    color: 'Не удалось изменить цвет. Попробуйте ещё раз.'
} as const;
// UI-009: two equal columns 12px apart below 768px; from 768px 136px tiles in wrapping rows 24px apart.
const gridClass = 'grid grid-cols-2 gap-3 md:flex md:flex-wrap md:gap-6';
const newGroupButtonClass = 'h-11 shrink-0 gap-2 rounded-(--radius-control) px-4 md:h-10';
const actionsId = (groupId: string) => `group-actions-${groupId}`;

/** The «Группы» list (docs/ui-specs/groups-page.md, groups-page-v2.md); keyed by account so no state crosses accounts. */
export function GroupsPage() {
    const { profile, session } = useAuth();
    return <GroupsList key={recipeAccessKey(session?.user.id, profile)} />;
}

function GroupsList() {
    const navigate = useNavigate();
    const location = useLocation();
    // One read; successful changes edit the loaded list locally and a new read replaces those edits.
    const read = useRecipeRead(recipeService.listGroupSummaries);
    const [local, setLocal] = useState<{ source: RecipeGroupSummary[]; groups: RecipeGroupSummary[] }>();
    const groups = read.value && local?.source === read.value ? local.groups : read.value;
    const edit = (source: RecipeGroupSummary[] | undefined, change: (list: RecipeGroupSummary[]) => RecipeGroupSummary[]) => {
        if (!source) return;
        setLocal(current => ({ source, groups: change(current?.source === source ? current.groups : source) }));
    };

    const [notice, setNotice] = useState<SuccessNotice | null>(null);
    const [failure, setFailure] = useState<SuccessNotice | null>(null);
    const notify = (message: string) => setNotice(current => ({ id: (current?.id ?? 0) + 1, message }));
    const fail = (message: string) => setFailure(current => ({ id: (current?.id ?? 0) + 1, message }));

    // UI-033: a notice passed by the group page after a delete, consumed once like the created-recipe notice.
    const passed = groupNotice(location.state);
    const [passedOn, setPassedOn] = useState<string | null>(null);
    if (passed !== undefined && passedOn !== location.key) {
        setPassedOn(location.key);
        notify(passed);
    }
    useEffect(() => {
        if (passed !== undefined) void navigate(samePath(location), { replace: true, state: null });
    }, [passed, location, navigate]);

    const active = useRef(true);
    useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
    const heading = useRef<HTMLHeadingElement | null>(null);
    const headerButton = useRef<HTMLButtonElement | null>(null);

    // The create request belongs to the page: it outlives the dialog, and a later opening is a different dialog (UI-070).
    const [createOpen, setCreateOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const creatingRef = useRef(false);
    const opening = useRef<{ id: number } | null>(null);
    const openings = useRef(0);
    // The element that opened the dialog last; focus returns to it on close while it still exists (UI-067).
    const lastOpener = useRef<HTMLElement | null>(null);
    const openCreate = (opener: HTMLElement) => {
        openings.current += 1;
        opening.current = { id: openings.current };
        lastOpener.current = opener;
        setCreateOpen(true);
    };
    const closeCreate = () => { opening.current = null; setCreateOpen(false); };
    async function create(name: string, color: RecipeGroupColor): Promise<GroupCreateOutcome | null> {
        if (creatingRef.current) return null;
        creatingRef.current = true; setCreating(true);
        const from = opening.current?.id;
        const source = read.value;
        // The dialog that sent the request is still open: it shows the field errors itself.
        const sameDialogOpen = () => from !== undefined && opening.current?.id === from;
        try {
            const created = await recipeService.createGroup(name, color);
            if (!active.current) return 'created';
            edit(source, list => [...list, created]);
            notify(`Группа «${created.name}» создана`);
            if (sameDialogOpen()) closeCreate();
            return 'created';
        } catch (error) {
            const outcome: GroupCreateOutcome = error instanceof RecipeGroupNameTakenError ? 'taken' : error instanceof RecipeGroupLimitError ? 'limit' : 'failed';
            if (active.current && (outcome === 'failed' || !sameDialogOpen())) fail(failures.create);
            return outcome;
        } finally {
            creatingRef.current = false;
            if (active.current) setCreating(false);
        }
    }

    // The menu item that opened the delete dialog is gone; focus returns to the tile ⋯, or the h1 once the tile is deleted.
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleting, setDeleting] = useState<RecipeGroupSummary | null>(null);
    async function confirmDelete() {
        if (!deleting) return;
        const group = deleting;
        const source = read.value;
        try {
            await recipeService.deleteGroup(group.id);
            edit(source, list => list.filter(item => item.id !== group.id));
            notify(`Группа «${group.name}» удалена`);
        } catch { fail(failures.delete); }
    }

    // UI-018: the tile shows the colour chosen last while its request runs, and only the latest request of a group decides.
    // An earlier success that arrives while the latest still runs becomes the confirmed colour a failure falls back to.
    const [chosen, setChosen] = useState<Record<string, RecipeGroupColor>>({});
    const latestColor = useRef(new Map<string, number>());
    const colorRequests = useRef(0);
    async function changeColor(group: RecipeGroupSummary, color: RecipeGroupColor) {
        const source = read.value;
        const request = ++colorRequests.current;
        latestColor.current.set(group.id, request);
        setChosen(current => ({ ...current, [group.id]: color }));
        const store = () => edit(source, list => list.map(item => item.id === group.id ? { ...item, color } : item));
        const settleLatest = () => {
            latestColor.current.delete(group.id);
            setChosen(current => {
                const rest = { ...current };
                delete rest[group.id];
                return rest;
            });
        };
        try {
            await recipeService.setGroupColor(group.id, color);
            const latest = latestColor.current.get(group.id);
            if (latest === undefined) return; // a later request already settled
            store();
            if (latest === request) settleLatest();
        } catch {
            if (latestColor.current.get(group.id) !== request) return;
            settleLatest();
            fail(failures.color);
        }
    }

    const empty = groups?.length === 0;
    let body: ReactNode;
    if (read.loading) body = <GridSkeleton />;
    else if (read.error || !groups) body = <GroupLoadError title="Не удалось загрузить группы" onRetry={read.retry} />; // UI-037
    else if (empty) body = <EmptyState onCreate={openCreate} />;
    else {
        body = <ul aria-label="Группы" className={gridClass}>
            {groups.map(group => <FolderTile key={group.id} group={group.id in chosen ? { ...group, color: chosen[group.id] } : group} actionsId={actionsId(group.id)}
                onRename={() => void navigate(groupPath(group.id), { state: groupRenameState })}
                onDelete={() => { setDeleting(group); setDeleteOpen(true); }}
                onColor={color => void changeColor(group, color)} />)}
        </ul>;
    }

    return <>
        <section className="space-y-6">
            <header className="flex flex-col gap-1 md:gap-2">
                <div className="flex items-center justify-between gap-4">
                    {/* UI-007: Lora semibold 24/32 on phones, 30/37.5 with −0.75px from 768px. */}
                    <h1 ref={heading} tabIndex={-1} className="font-serif text-2xl leading-8 font-semibold text-foreground outline-none md:text-[30px] md:leading-[37.5px] md:tracking-[-0.75px]">Группы</h1>
                    {/* UI-008: disabled while loading and after a load error; in the empty state the button is in the body. */}
                    {!empty && <Button ref={headerButton} aria-haspopup="dialog" disabled={read.loading || read.error} className={newGroupButtonClass}
                        onClick={event => openCreate(event.currentTarget)}>
                        <Plus aria-hidden="true" className="size-4" />Новая группа
                    </Button>}
                </div>
                {read.loading ? <Skeleton className="h-5 w-28" />
                    : groups && <p className="text-sm text-muted-foreground">{groups.length} из {RECIPE_GROUP_LIMIT} групп</p>}
            </header>
            {body}
        </section>
        <GroupCreateDialog open={createOpen} groups={groups ?? []} pending={creating} onCreate={create} onClose={closeCreate}
            returnFocus={() => {
                const opener = lastOpener.current;
                return opener?.isConnected ? opener : headerButton.current ?? heading.current;
            }} />
        <GroupDeleteDialog open={deleteOpen} name={deleting?.name ?? ''} onConfirm={confirmDelete} onClose={() => setDeleteOpen(false)}
            returnFocus={() => (deleting && document.getElementById(actionsId(deleting.id))) ?? heading.current} />
        <SuccessToast notice={notice} onDismiss={id => setNotice(current => current?.id === id ? null : current)} />
        <ErrorToast notice={failure} onDismiss={id => setFailure(current => current?.id === id ? null : current)} />
    </>;
}

// UI-035: skeleton tiles (a glyph block and two text bars) in the grid of UI-009.
function GridSkeleton() {
    return <div role="status" aria-busy="true">
        <span className="sr-only">Загрузка групп…</span>
        <ul aria-hidden="true" className={gridClass}>
            {Array.from({ length: 6 }, (_, index) => <li key={index} className="flex flex-col items-center gap-2 px-2 py-3 md:w-[136px]">
                <Skeleton className="h-[58px] w-[76px] md:h-11 md:w-14" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-3 w-14" />
            </li>)}
        </ul>
    </div>;
}

// UI-036: the empty block with the only «Новая группа».
function EmptyState({ onCreate }: { onCreate: (opener: HTMLElement) => void }) {
    return <GroupStateBlock>
        <Folder aria-hidden="true" className="size-8 text-icon" />
        <h2 className={groupStateTitleClass}>Групп пока нет</h2>
        <p className="text-sm text-muted-foreground">Создайте группу, чтобы собирать рецепты по поводам: к празднику, на дачу, для детей.</p>
        <Button aria-haspopup="dialog" className={`mt-2 ${newGroupButtonClass}`} onClick={event => onCreate(event.currentTarget)}>
            <Plus aria-hidden="true" className="size-4" />Новая группа
        </Button>
    </GroupStateBlock>;
}
