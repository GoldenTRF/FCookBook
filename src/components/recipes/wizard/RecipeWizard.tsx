import { useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DesktopSidebar } from '@/components/common/DesktopSidebar';
import { scrollBehavior } from '@/components/common/page-scroll';
import { useViewport } from '@/hooks/useViewport';
import { buildErrorSummary, checkWizard, checkWizardStage, createInitialWizardState } from '@/lib/recipe-wizard-validation';
import { isRecipeGroupFull } from '@/lib/recipe-group-rules';
import { isSameWizardState } from '@/lib/recipe-wizard-edit';
import { cn } from '@/lib/utils';
import { recipeService } from '@/services/recipes';
import { WIZARD_STAGES, type WizardDraftStorage, type WizardFieldError, type WizardFieldId, type WizardStage, type WizardState } from '@/types/recipe-wizard';
import { useRecipeRead } from '../recipe-state';
import { ErrorSummary, SaveErrorNotice, type ErrorSummaryItem } from './ErrorSummary';
import { StageTabs, type WizardLayout } from './StageTabs';
import { useOnScreenKeyboard } from './useOnScreenKeyboard';
import { useRecentUnits } from './useRecentUnits';
import { hasWizardChanges, useWizardDraft } from './useWizardDraft';
import { WizardAlertDialog } from './WizardAlertDialog';
import { WizardBottomBar } from './WizardBottomBar';
import type { WizardEditContext, WizardLists, WizardPhoto, WizardStageProps } from './wizard-stage-props';
import { stageStatuses, type StageStatus } from './wizard-stage-status';
import { ERROR_SUMMARY_ID, wizardFieldElementId, wizardFocusTarget } from './wizard-focus';
import { wizardStages } from './wizard-stages';

export interface RecipeWizardProps {
    /**
     * The signed-in account; the local draft belongs to it (UI-062). It is read when the wizard mounts: on an account
     * change the opener must remount the wizard (`key={userId}`), or the old account's draft stays in use.
     */
    userId: string;
    /** × in the Wizard Header (UI-003), after the leave rule of UI-064. */
    onClose(): void;
    /** The desktop back link after the leave rule of UI-064: «← Мои рецепты» (UI-009), in edit mode «← К рецепту» (edit UI-004). */
    onOpenMyRecipes(): void;
    /**
     * A full save that passed its check (UI-030): header «Сохранить» or «Сохранить рецепт». `photo` is the original chosen
     * file (UI-041). The wizard is in its saving state (UI-052) until the promise settles. It resolves to nothing when the
     * recipe is stored (the opener then closes the wizard, UI-054), or to the reason nothing was stored (UI-055).
     */
    onSave(state: WizardState, photo: File | null): Promise<RecipeWizardSaveFailure | undefined>;
    /**
     * Sidebar items and the logo on desktop (owner 2026-12-29): after the leave rule of UI-064 the opener navigates to
     * `to`, so it can keep its history entries right. Omitted: the link navigates itself.
     */
    onNavigate?(to: string): void;
    /** Forces the saving state (UI-052): «Сохранение…», and the fields, ×, «Назад», «Сохранить», tabs and «← Мои рецепты» are inactive. */
    saving?: boolean;
    /** Where the draft is kept (UI-062); omitted: localStorage, null: nowhere. For tests. */
    draftStorage?: WizardDraftStorage | null;
    /** The clock of the draft time (UI-062, UI-063). For tests. */
    now?: () => Date;
    ref?: Ref<RecipeWizardHandle>;
    /**
     * Edit mode (docs/ui-specs/create-recipe-wizard-edit.md); omitted: create mode. Read when the wizard mounts: for another
     * recipe the opener remounts the wizard (`key={recipeId}`). The opener derives the photo change on save from `photo`
     * (a new file), `baseline.hasPhoto` and `state.hasPhoto` (false: the stored photo is removed).
     */
    edit?: RecipeWizardEdit;
}

/** The opened recipe of edit mode (#197); its context goes to every stage (`WizardStageProps.edit`). */
export interface RecipeWizardEdit extends Omit<WizardEditContext, 'storedCookingTime'> {
    recipeId: string;
    /** The opened recipe as a wizard state (`recipeToWizardState`): the initial values and the measure of «changes». */
    baseline: WizardState;
}

/**
 * For the opener (#195), which owns the history entry. The browser or system Back gesture (UI-064) calls
 * `requestLeave(leave, stay)`: without changes `leave` runs at once; with changes «Закрыть создание рецепта?» opens and
 * `leave` runs on «Закрыть» or «Удалить черновик», `stay` on «Остаться»; while saving `stay` runs at once (UI-052).
 */
export interface RecipeWizardHandle {
    requestLeave(leave: () => void, stay?: () => void): void;
}

/**
 * Why a save stored nothing (UI-055); values and draft stay. `notice`: the Inline Notice text at the top of the current
 * stage, with `refreshGroups` when a selected group was deleted or filled up meanwhile: the groups are read again and the
 * selected groups that are gone or full are dropped. `photo-rejected`: the photo is removed and shows the UI-042 Error.
 */
export type RecipeWizardSaveFailure = { kind: 'notice'; message: string; refreshGroups?: boolean } | { kind: 'photo-rejected' };

const currentTime = () => new Date();

const REQUIRED_NOTE = 'Поля, отмеченные *, обязательны';

/** Copy that differs in edit mode (edit UI-002…UI-004, UI-017, UI-019, UI-021). */
const COPY = {
    create: { header: 'Новый рецепт', title: 'Новый рецепт', close: 'Закрыть создание рецепта', back: 'Мои рецепты', saveLast: 'Сохранить рецепт',
        leave: 'Закрыть создание рецепта?', startOver: 'Начать заново', draftText: (time: string) => `Черновик от ${time} сохранён на этом устройстве.` },
    edit: { header: 'Редактирование', title: 'Редактирование рецепта', close: 'Закрыть редактирование рецепта', back: 'К рецепту', saveLast: 'Сохранить изменения',
        leave: 'Закрыть редактирование рецепта?', startOver: 'Открыть сохранённый',
        draftText: (time: string) => `Несохранённые изменения этого рецепта от ${time} остались на этом устройстве.` }
} as const;

type WizardCopy = (typeof COPY)[keyof typeof COPY];

// Edit UI-007: on open every tab shows Done until its own check runs.
const ALL_DONE: Partial<Record<WizardStage, StageStatus>> = Object.fromEntries(WIZARD_STAGES.map(stage => [stage, 'done']));

/**
 * The create-recipe wizard (docs/ui-specs/create-recipe-wizard.md): a full-screen view without a route (UI-001, UI-020).
 * Below lg the Wizard Header and a 640 column from md (UI-002…UI-007); on desktop the sidebar and an 800 column (UI-008…UI-011).
 */
export function RecipeWizard({ userId, onClose, onOpenMyRecipes, onSave, onNavigate, saving: savingProp = false, draftStorage, now = currentTime, ref, edit }: RecipeWizardProps) {
    // Edit mode is fixed for the opening, like the account.
    const [opened] = useState(() => edit && { recipeId: edit.recipeId, baseline: edit.baseline });
    const copy: WizardCopy = edit ? COPY.edit : COPY.create;
    const editContext = edit && opened && { storedPhotoUrl: edit.storedPhotoUrl, wasPublished: edit.wasPublished, isCreator: edit.isCreator,
        storedCookingTime: opened.baseline.cookingTime };
    // UI-052: a running save; the ref also stops a second save within the same event loop turn.
    const [pending, setPending] = useState(false);
    const pendingRef = useRef(false);
    const saving = savingProp || pending;
    // UI-055: the notice of the last failed save, until the next attempt.
    const [saveNotice, setSaveNotice] = useState<string | null>(null);
    const [photoRejected, setPhotoRejected] = useState(false);
    // Owner 2026-12-29: a deliberate groups re-read after a group was deleted or filled up, then the selection is cleaned.
    const [groupsRevision, setGroupsRevision] = useState(0);
    const [dropUnusableGroups, setDropUnusableGroups] = useState(false);
    const layout: WizardLayout = useViewport() === 'desktop' ? 'desktop' : 'mobile';
    const [state, setState] = useState(() => opened?.baseline ?? createInitialWizardState());
    const [stage, setStage] = useState<WizardStage>('main');
    // UI-015: the stages whose check has run («Далее» or the full save).
    const [checkedStages, setCheckedStages] = useState<readonly WizardStage[]>([]);
    // UI-029, UI-034: the fields that have shown an error; their errors are recomputed from the values on every render.
    const [shownFields, setShownFields] = useState<ReadonlySet<WizardFieldId>>(() => new Set());
    // UI-031, UI-034: the stage that holds the error summary of the last failed full save.
    const [summaryStage, setSummaryStage] = useState<WizardStage | null>(null);
    const keyboardOpen = useOnScreenKeyboard(layout === 'mobile');
    const [announcement, setAnnouncement] = useState('');
    const tabsRef = useRef<HTMLElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    // The focus target of the next render: a stage change (tabs scrolled up) or the summary that is about to appear.
    const pendingFocus = useRef<{ scrollTabs: boolean; target: string | null } | null>(null);
    const [photo, setPhoto] = useState<WizardPhoto | null>(null);
    const { recentUnits, rememberUnit } = useRecentUnits();
    // UI-003: kept across stage changes (each stage body remounts), like the unit history.
    const [hintGroupId, setHintGroupId] = useState<string | null>(null);
    // #95: dish types and groups are read once per opening and held; the lists only show them.
    const lists: WizardLists = { categories: useRecipeRead(recipeService.listCategories), groups: useRecipeRead(recipeService.listGroupSummaries, groupsRevision) };
    // Adjusted during render once the re-read arrives: keep the selected groups that still exist and can take the recipe;
    // a failed read keeps the selection, so the next save is refused again rather than losing choices.
    if (dropUnusableGroups && !lists.groups.loading) {
        setDropUnusableGroups(false);
        const groups = lists.groups.value;
        if (groups) setState(current => ({ ...current, groupIds: current.groupIds.filter(id =>
            groups.some(group => group.id === id && !isRecipeGroupFull(group.recipe_count, false))) }));
    }
    // The preview URL of the chosen photo, revoked on replace, remove and unmount (UI-041).
    const previewUrl = useRef<string | null>(null);
    useEffect(() => () => { if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); }, []);
    const draft = useWizardDraft(state, stage, { userId, storage: draftStorage, now, edit: opened });
    // Edit UI-020: any value differs from the opened recipe, a new photo, or a restored draft.
    const changed = opened
        ? draft.restored || photo !== null || !isSameWizardState(state, opened.baseline)
        : hasWizardChanges(state, draft.restored);
    // UI-065: the last way out asked for and the control that asked; kept after closing for the focus return.
    const [leave, setLeave] = useState<{ go(): void; stay?: () => void; opener: HTMLElement | null; open: boolean } | null>(null);
    const closeLeave = () => setLeave(current => current && { ...current, open: false });
    const stayInWizard = () => { closeLeave(); leave?.stay?.(); };
    const navigate = useNavigate();

    // UI-064: every way out; nothing starts while saving (UI-052).
    function requestLeave(go: () => void, opener: Element | null = document.activeElement, stay?: () => void) {
        if (saving) stay?.();
        else if (!changed) go();
        else setLeave({ go, stay, opener: opener instanceof HTMLElement ? opener : null, open: true });
    }
    useImperativeHandle(ref, () => ({ requestLeave: (go, stay) => requestLeave(go, document.activeElement, stay) }));

    // UI-064 (owner, #194): a sidebar item leaves through the same rule; without changes its link navigates itself.
    function holdNavItem(event: MouseEvent<HTMLAnchorElement>, to: string) {
        if (!onNavigate && !saving && !changed) return;
        event.preventDefault();
        requestLeave(() => { if (onNavigate) onNavigate(to); else void navigate(to); }, event.currentTarget);
    }

    function resumeDraft() {
        const restored = draft.resume();
        if (!restored) return;
        // A draft keeps no photo: in edit the opened recipe's photo stays (edit UI-019).
        setState(opened ? { ...restored.state, hasPhoto: opened.baseline.hasPhoto } : restored.state);
        setStage(restored.stage);
    }

    function changePhoto(file: File | null) {
        if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
        const next = file ? { file, previewUrl: URL.createObjectURL(file) } : null;
        previewUrl.current = next?.previewUrl ?? null;
        setPhoto(next);
        setPhotoRejected(false);
        setState(current => ({ ...current, hasPhoto: next !== null }));
    }

    // UI-018: after a stage change the tabs scroll to the top and focus moves to the new h2, or to a field or the
    // summary when one is the target (UI-031, UI-033).
    useEffect(() => {
        const pending = pendingFocus.current;
        if (!pending) return;
        pendingFocus.current = null;
        if (pending.scrollTabs) tabsRef.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
        const target = pending.target ? wizardFocusTarget(pending.target) : null;
        if (target) target.focus();
        else headingRef.current?.focus({ preventScroll: true });
    });

    function openStage(next: WizardStage, focusTarget: string | null = null) {
        if (next === stage) return;
        pendingFocus.current = { scrollTabs: true, target: focusTarget };
        setStage(next);
        setAnnouncement(`Этап ${WIZARD_STAGES.indexOf(next) + 1} из ${WIZARD_STAGES.length}: ${wizardStages[next].tab}`);
    }

    const errors = checkWizard(state).errors;
    const shownErrors = errors.filter(error => shownFields.has(error.field));
    const summary = summaryStage === stage ? buildErrorSummary(shownErrors) : null;
    const showErrors = (found: readonly WizardFieldError[]) => setShownFields(current => new Set([...current, ...found.map(error => error.field)]));
    // create-recipe-ingredients UI-056: a field that loses focus with an error starts showing it.
    const showFieldError = (field: WizardFieldId) => showErrors(errors.filter(error => error.field === field));

    // UI-027, UI-028: «Далее» checks the current stage only; errors stay on it and focus the first invalid field.
    function next() {
        const found = checkWizardStage(state, stage);
        setCheckedStages(current => current.includes(stage) ? current : [...current, stage]);
        if (found.length === 0) {
            openStage(WIZARD_STAGES[WIZARD_STAGES.indexOf(stage) + 1]);
            return;
        }
        showErrors(found);
        wizardFocusTarget(wizardFieldElementId(found[0].field))?.focus();
    }

    // UI-030, UI-031: the full save checks all four stages; with errors the first invalid stage opens with the summary.
    async function save() {
        // UI-052: a second save cannot start.
        if (saving || pendingRef.current) return;
        setSaveNotice(null);
        const result = checkWizard(state);
        if (result.firstInvalidStage === null) {
            draft.flush();
            pendingRef.current = true;
            setPending(true);
            let failure: RecipeWizardSaveFailure | undefined;
            try {
                failure = await onSave(state, photo?.file ?? null);
            } finally {
                pendingRef.current = false;
                setPending(false);
            }
            if (failure?.kind === 'photo-rejected') {
                changePhoto(null);
                // Edit: the tile falls back to the stored photo, so the next save does not remove it.
                if (opened) setState(current => ({ ...current, hasPhoto: opened.baseline.hasPhoto }));
                setPhotoRejected(true);
                openStage('main');
            } else if (failure) {
                setSaveNotice(failure.message);
                if (failure.refreshGroups) {
                    setGroupsRevision(value => value + 1);
                    setDropUnusableGroups(true);
                }
            }
            return;
        }
        setCheckedStages(WIZARD_STAGES);
        showErrors(result.errors);
        setSummaryStage(result.firstInvalidStage);
        if (result.firstInvalidStage === stage) pendingFocus.current = { scrollTabs: false, target: ERROR_SUMMARY_ID };
        else openStage(result.firstInvalidStage, ERROR_SUMMARY_ID);
    }

    const startSave = () => { void save(); };

    // UI-033: a summary link opens the field's stage and focuses the field.
    function selectSummaryItem(item: ErrorSummaryItem) {
        const id = wizardFieldElementId(item.field);
        if (item.stage === stage) wizardFocusTarget(id)?.focus();
        else openStage(item.stage, id);
    }
    const tabs = <nav ref={tabsRef} aria-label="Этапы" className="scroll-mt-14 lg:scroll-mt-0">
        <StageTabs current={stage} statuses={opened ? { ...ALL_DONE, ...stageStatuses(state, checkedStages) } : stageStatuses(state, checkedStages)} layout={layout} onSelect={openStage} disabled={saving} />
    </nav>;
    const body = <StageBody key={stage} stage={stage} state={state} onStateChange={setState} errors={shownErrors} photo={photo} onPhotoChange={changePhoto} photoRejected={photoRejected} lists={lists} onFieldBlur={showFieldError} recentUnits={recentUnits} onUnitUsed={rememberUnit} hintGroupId={hintGroupId} onHintGroupChange={setHintGroupId} headingRef={headingRef} animate={announcement !== ''} edit={editContext}
        enterMovesFocus={layout === 'mobile'} disabled={saving} notice={saveNotice ? <SaveErrorNotice message={saveNotice} /> : summary && <ErrorSummary summary={summary} onSelect={selectSummaryItem} />} />;
    const bar = !keyboardOpen && <WizardBottomBar stage={stage} layout={layout} saving={saving} onNext={next} onSave={startSave} saveLabel={copy.saveLast}
        onBack={() => openStage(WIZARD_STAGES[WIZARD_STAGES.indexOf(stage) - 1])} />;
    // UI-019: a polite announcement of the new stage.
    const status = <p role="status" className="sr-only">{announcement}</p>;
    const dialogs = <>
        {/* UI-063: Esc and the initial focus mean «Продолжить». */}
        <WizardAlertDialog open={draft.offer !== null} title="Продолжить черновик?"
            description={copy.draftText(draft.offer?.time ?? '')} actions={[
                { label: copy.startOver, variant: 'outline', onSelect: draft.startOver },
                { label: 'Продолжить', variant: 'default', onSelect: resumeDraft, dismiss: true }
            ]} />
        {/* UI-065: Esc and the initial focus mean «Остаться». */}
        <WizardAlertDialog open={leave?.open ?? false} title={copy.leave} description="Черновик останется на этом устройстве."
            returnFocus={leave?.opener} actions={[
                { label: 'Остаться', variant: 'outline', onSelect: stayInWizard, dismiss: true },
                { label: 'Удалить черновик', variant: 'destructive-outline', onSelect: () => { draft.remove(); closeLeave(); leave?.go(); } },
                { label: 'Закрыть', variant: 'default', onSelect: () => { draft.flush(); closeLeave(); leave?.go(); } }
            ]} />
    </>;

    if (layout === 'desktop') return <div className="min-h-svh bg-background text-foreground lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <aside className="sticky top-0 h-svh"><DesktopSidebar admin={false} onAddRecipe={() => {}} showActiveItem={false} onNavItemClick={holdNavItem} /></aside>
        <main className="flex min-w-0 flex-col px-8">
            <div data-slot="wizard-column" className="mx-auto flex w-full max-w-200 flex-1 flex-col gap-6 py-8">
                <header className="flex flex-col gap-2">
                    <button type="button" onClick={event => requestLeave(onOpenMyRecipes, event.currentTarget)} disabled={saving}
                        className="flex h-6 w-fit items-center gap-1 rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50">
                        <ArrowLeft aria-hidden="true" className="size-4" />{copy.back}
                    </button>
                    <div className="flex items-center gap-4">
                        <h1 className="min-w-0 flex-1 font-serif text-[30px]/[37.5px] font-semibold tracking-[-0.75px] text-foreground wrap-anywhere">{copy.title}</h1>
                        <SaveButton className="h-10" onClick={startSave} disabled={saving} />
                    </div>
                    <p className="text-sm text-muted-foreground">{REQUIRED_NOTE}</p>
                </header>
                {tabs}
                {body}
            </div>
            {bar}
        </main>
        {status}
        {dialogs}
    </div>;

    return <div className="flex min-h-svh flex-col bg-background text-foreground">
        <WizardHeader copy={copy} onClose={event => requestLeave(onClose, event.currentTarget)} onSave={startSave} disabled={saving} />
        <main data-slot="wizard-column" className="mx-auto w-full flex-1 px-4 md:max-w-160 md:px-0">
            {tabs}
            <div className="flex flex-col gap-4 pt-4 pb-6">
                <p className="text-xs text-muted-foreground">{REQUIRED_NOTE}</p>
                {body}
            </div>
        </main>
        {bar}
        {status}
        {dialogs}
    </div>;
}

function subscribeToScroll(onChange: () => void) {
    window.addEventListener('scroll', onChange, { passive: true });
    return () => window.removeEventListener('scroll', onChange);
}

const isPageScrolled = () => window.scrollY > 0;

// UI-002…UI-006: × · title · «Сохранить»; the bar shadow only when the page is scrolled.
function WizardHeader({ copy, onClose, onSave, disabled }: {
    copy: WizardCopy; onClose(event: MouseEvent<HTMLButtonElement>): void; onSave(): void; disabled: boolean;
}) {
    const scrolled = useSyncExternalStore(subscribeToScroll, isPageScrolled);
    return <header className={cn('sticky top-0 z-10 flex h-14 w-full items-center gap-1 bg-background pr-4 pl-1', scrolled && 'shadow-(--shadow-bar)')}>
        <Button variant="ghost" size="icon" aria-label={copy.close} onClick={onClose} disabled={disabled}><X aria-hidden="true" className="size-5" /></Button>
        <h1 className="min-w-0 flex-1 truncate text-[17px]/6 font-semibold text-foreground">{copy.header}</h1>
        <SaveButton onClick={onSave} disabled={disabled} />
    </header>;
}

// UI-005, UI-010: a text button without fill or border.
function SaveButton({ className, onClick, disabled }: { className?: string; onClick(): void; disabled: boolean }) {
    return <Button variant="ghost" onClick={onClick} disabled={disabled} className={cn('h-11 px-4 text-base text-primary hover:bg-secondary hover:text-primary', className)}>Сохранить</Button>;
}

// UI-017, UI-018: the stage's h2 (focus target) and content; it slides in after a stage change unless motion is reduced.
// UI-031: the error summary sits between the h2 row and the first block. UI-026: below lg, Enter in a single-line field
// moves focus to the next field of the stage.
// UI-052: while saving, a disabled fieldset makes every field of the stage inoperable.
function StageBody({ stage, headingRef, animate, notice, enterMovesFocus, disabled, ...stageProps }: WizardStageProps & {
    stage: WizardStage; headingRef: RefObject<HTMLHeadingElement | null>; animate: boolean; notice: ReactNode; enterMovesFocus: boolean; disabled: boolean;
}) {
    const { heading, icon: Icon, Content } = wizardStages[stage];
    return <section data-slot="wizard-stage" aria-labelledby={`wizard-stage-${stage}`} onKeyDown={enterMovesFocus ? focusNextField : undefined}
        className={cn('flex min-w-0 flex-col gap-4', animate && 'motion-safe:animate-in motion-safe:slide-in-from-right-8 motion-safe:duration-250')}>
        <h2 id={`wizard-stage-${stage}`} ref={headingRef} tabIndex={-1} className="flex items-center gap-2 text-base font-semibold text-foreground outline-none">
            <Icon aria-hidden="true" className="size-5 shrink-0 text-icon" />{heading}
        </h2>
        {notice}
        <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-4">
            <Content {...stageProps} />
        </fieldset>
    </section>;
}

const SINGLE_LINE_INPUTS = new Set(['text', 'number', 'email', 'url', 'tel', 'password']);
const FOCUSABLE = 'input, select, textarea, button, a[href], [tabindex]';

// UI-026: list search fields (type="search") and fields in portals (lists, dialogs) keep their own Enter.
function focusNextField(event: KeyboardEvent<HTMLElement>) {
    const field = event.target;
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || !(field instanceof HTMLInputElement)
        || !SINGLE_LINE_INPUTS.has(field.type) || !event.currentTarget.contains(field)) return;
    event.preventDefault();
    const fields = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE))
        .filter(element => element.tabIndex >= 0 && !element.hasAttribute('disabled'));
    fields[fields.indexOf(field) + 1]?.focus();
}
