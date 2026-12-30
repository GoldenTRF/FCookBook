import { useEffect, useRef, useState } from 'react';
import { deleteWizardDraft, formatDraftTime, loadWizardDraft, saveWizardDraft } from '@/lib/recipe-wizard-draft';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardDraft, WizardDraftEdit, WizardDraftStorage, WizardStage, WizardState } from '@/types/recipe-wizard';

/** UI-062: the draft is written at most about this long after typing stops. */
export const WIZARD_DRAFT_DELAY_MS = 500;

export interface WizardDraftOptions {
    userId: string;
    /** Omitted: the browser's localStorage; null: no draft is kept. */
    storage?: WizardDraftStorage | null;
    now(): Date;
    /** Edit mode (#197, edit UI-018): the draft of this recipe only, removed while the state equals the opened recipe. */
    edit?: WizardDraftEdit;
}

interface Snapshot { state: WizardState; stage: WizardStage }

/**
 * The local draft of the open wizard (UI-062, UI-063): the draft offered on open with its «Черновик от» time, a write
 * after each change (debounced; the offer itself and a restore are not changes), and immediate write or delete for the
 * leave dialog and the save.
 */
export function useWizardDraft(state: WizardState, stage: WizardStage, { userId, storage, now, edit }: WizardDraftOptions) {
    const recipeId = edit?.recipeId;
    const [offer, setOffer] = useState<{ draft: WizardDraft; time: string } | null>(() => {
        const draft = loadWizardDraft(userId, storage, recipeId);
        return draft && { draft, time: formatDraftTime(draft.savedAt, now()) };
    });
    const [restored, setRestored] = useState(false);
    // The values the stored draft already reflects (or the opening values); only a difference is written.
    const written = useRef<Snapshot | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    // The write of the latest change while its timer runs; an unmount does it at once, `flush` and `remove` drop it.
    const pending = useRef<(() => void) | null>(null);

    function stopTimer() {
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = null;
    }

    function cancelWrite() {
        stopTimer();
        pending.current = null;
    }

    // UI-062: closing the wizard (any unmount) keeps the last change even within the debounce delay.
    useEffect(() => () => pending.current?.(), []);

    useEffect(() => {
        if (offer) return;
        const last = written.current;
        if (last === null) {
            written.current = { state, stage };
            return;
        }
        if (last.state === state && last.stage === stage) return;
        const write = () => {
            if (timer.current !== null) clearTimeout(timer.current);
            timer.current = null;
            pending.current = null;
            written.current = { state, stage };
            saveWizardDraft(userId, state, stage, now(), storage, edit);
        };
        pending.current = write;
        timer.current = setTimeout(write, WIZARD_DRAFT_DELAY_MS);
        // A newer change replaces the pending write; an unmount still finds it.
        return stopTimer;
    }, [offer, state, stage, userId, storage, now, edit]);

    return {
        offer,
        /** UI-064: a restored wizard counts as changed. */
        restored,
        /** «Продолжить»: the caller applies the returned values; they are not written again. */
        resume(): WizardDraft | null {
            if (!offer) return null;
            written.current = { state: offer.draft.state, stage: offer.draft.stage };
            setOffer(null);
            setRestored(true);
            return offer.draft;
        },
        /** «Начать заново» (create) or «Открыть сохранённый» (edit). */
        startOver() {
            deleteWizardDraft(userId, storage, recipeId);
            setOffer(null);
        },
        /** Writes a pending change now (leaving with «Закрыть», a save that starts). */
        flush() {
            pending.current?.();
        },
        /** «Удалить черновик». */
        remove() {
            cancelWrite();
            written.current = { state, stage };
            deleteWizardDraft(userId, storage, recipeId);
        }
    };
}

// Generated ids (rows, steps, links) are not values the user entered.
function withoutIds(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(withoutIds);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'id').sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, withoutIds(item)]));
}

const isBlank = (value: string) => value.trim() === '';

/**
 * UI-064: any value differs from the opening values, the photo included, or the wizard was restored from a draft.
 * Steps count as unchanged while every step is blank, whatever their number (owner decision 2026-12-29).
 */
export function hasWizardChanges(state: WizardState, restored: boolean): boolean {
    if (restored) return true;
    const initial = createInitialWizardState();
    const steps = state.steps.every(step => isBlank(step.title) && isBlank(step.body)) ? initial.steps : state.steps;
    return JSON.stringify(withoutIds({ ...state, steps })) !== JSON.stringify(withoutIds(initial));
}
