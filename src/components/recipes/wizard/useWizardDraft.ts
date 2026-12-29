import { useEffect, useRef, useState } from 'react';
import { deleteWizardDraft, formatDraftTime, loadWizardDraft, saveWizardDraft } from '@/lib/recipe-wizard-draft';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardDraft, WizardDraftStorage, WizardStage, WizardState } from '@/types/recipe-wizard';

/** UI-062: the draft is written at most about this long after typing stops. */
export const WIZARD_DRAFT_DELAY_MS = 500;

export interface WizardDraftOptions {
    userId: string;
    /** Omitted: the browser's localStorage; null: no draft is kept. */
    storage?: WizardDraftStorage | null;
    now(): Date;
}

interface Snapshot { state: WizardState; stage: WizardStage }

/**
 * The local draft of the open wizard (UI-062, UI-063): the draft offered on open with its «Черновик от» time, a write
 * after each change (debounced; the offer itself and a restore are not changes), and immediate write or delete for the
 * leave dialog and the save.
 */
export function useWizardDraft(state: WizardState, stage: WizardStage, { userId, storage, now }: WizardDraftOptions) {
    const [offer, setOffer] = useState<{ draft: WizardDraft; time: string } | null>(() => {
        const draft = loadWizardDraft(userId, storage);
        return draft && { draft, time: formatDraftTime(draft.savedAt, now()) };
    });
    const [restored, setRestored] = useState(false);
    // The values the stored draft already reflects (or the opening values); only a difference is written.
    const written = useRef<Snapshot | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    function cancelWrite() {
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = null;
    }

    useEffect(() => {
        if (offer) return;
        const last = written.current;
        if (last === null) {
            written.current = { state, stage };
            return;
        }
        if (last.state === state && last.stage === stage) return;
        timer.current = setTimeout(() => {
            timer.current = null;
            written.current = { state, stage };
            saveWizardDraft(userId, state, stage, now(), storage);
        }, WIZARD_DRAFT_DELAY_MS);
        return cancelWrite;
    }, [offer, state, stage, userId, storage, now]);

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
        /** «Начать заново». */
        startOver() {
            deleteWizardDraft(userId, storage);
            setOffer(null);
        },
        /** Writes a pending change now (leaving with «Закрыть», a save that starts). */
        flush() {
            if (timer.current === null) return;
            cancelWrite();
            written.current = { state, stage };
            saveWizardDraft(userId, state, stage, now(), storage);
        },
        /** «Удалить черновик». */
        remove() {
            cancelWrite();
            written.current = { state, stage };
            deleteWizardDraft(userId, storage);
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

/** UI-064: any value differs from the opening values, the photo included, or the wizard was restored from a draft. */
export function hasWizardChanges(state: WizardState, restored: boolean): boolean {
    return restored || JSON.stringify(withoutIds(state)) !== JSON.stringify(withoutIds(createInitialWizardState()));
}
