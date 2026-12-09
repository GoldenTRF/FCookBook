import { useEffect, useEffectEvent, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toastCardClass, toastEnterClass, toastRegionClass } from '@/components/common/toast-surface';

export interface SuccessNotice { id: number; message: string }

const visibleMs = 3000;
// Matches `duration-200` of the exit animation; the timer also covers reduced motion and missing `animationend`.
const exitMs = 200;
const exitClass = 'animate-out slide-out-to-top-[calc(100%+1rem)] duration-200 ease-in fill-mode-forwards';

/**
 * Success confirmation at the top center (issue #53). A new notice id replaces the shown toast and restarts its timer.
 * `onDismiss(id)` runs once the exit has finished; the owner clears that notice only if it is still the current one.
 * The status region is always rendered so that screen readers announce text added to it. Its explicit `aria-live`
 * also keeps it outside Radix modal `hideOthers` (aria-hidden skips `[aria-live]`), so it is never aria-hidden.
 */
export function SuccessToast({ notice, onDismiss }: { notice: SuccessNotice | null; onDismiss: (id: number) => void }) {
    return <div role="status" aria-live="polite" aria-atomic="true" className={cn(toastRegionClass, 'pointer-events-none')}>
        {notice && <ToastCard key={notice.id} message={notice.message} onDismiss={() => onDismiss(notice.id)} />}
    </div>;
}
function ToastCard({ message, onDismiss }: { message: string; onDismiss: () => void }) {
    const [phase, setPhase] = useState<'shown' | 'leaving' | 'done'>('shown');
    // An Effect Event keeps the timers independent of the owner's re-renders (a new `onDismiss` must not restart them).
    const dismissed = useEffectEvent(onDismiss);
    useEffect(() => {
        if (phase === 'done') { dismissed(); return; }
        const timer = setTimeout(() => setPhase(phase === 'shown' ? 'leaving' : 'done'), phase === 'shown' ? visibleMs : exitMs);
        return () => clearTimeout(timer);
    }, [phase]);
    return <div data-slot="success-toast" onClick={() => setPhase(current => current === 'shown' ? 'leaving' : current)}
        onAnimationEnd={event => { if (event.target === event.currentTarget) setPhase(current => current === 'leaving' ? 'done' : current); }}
        className={cn(toastCardClass, 'pointer-events-auto cursor-pointer flex-col text-center sm:flex-row', phase === 'shown' ? toastEnterClass : exitClass)}>
        <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <span className="min-w-0">{message}</span>
    </div>;
}
