import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type Ref } from 'react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BarIconButton } from './BarIconButton';
import { toastRegionClass } from './toast-surface';
import type { ToastItem, ToastsProps } from './useToasts';

// toasts.md UI-001, UI-014, UI-018: the tone's icon, slot and lifetime.
const tones = {
    success: { icon: CircleCheck, colour: 'text-primary', slot: 'success-toast', lifetime: 4000 },
    info: { icon: Info, colour: 'text-icon', slot: 'info-toast', lifetime: 4000 },
    error: { icon: CircleAlert, colour: 'text-destructive', slot: 'error-toast', lifetime: 6000 }
} as const;
// Matches `duration-200` of the exit animation; the timer also covers reduced motion and a missing `animationend`.
const exitMs = 200;
const swipeCloseDistance = 32;
// A touch that moved at least this far is a drag, not a tap (UI-018); a slightly moving tap still closes the toast.
const dragDistance = 8;

const regionClass = cn(toastRegionClass, 'pointer-events-none flex-col items-center gap-2');
const cardClass = 'pointer-events-auto flex w-full max-w-105 cursor-pointer touch-none items-start gap-3 rounded-(--radius-control) bg-popover pt-2 pr-2 pb-2 pl-4 text-popover-foreground shadow-(--shadow-menu) lg:w-auto';
const enterClass = 'animate-in fade-in slide-in-from-top-[calc(100%+1rem)] duration-300 ease-out motion-reduce:slide-in-from-top-0';
const exitClass = 'animate-out fade-out slide-out-to-top-[calc(100%+1rem)] duration-200 ease-in fill-mode-forwards motion-reduce:slide-out-to-top-0';
const messageClass = 'min-w-0 flex-1 py-3 text-left text-sm font-normal wrap-anywhere lg:flex-initial';

const prefersReducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The toast stack of one owner at the top centre, newest on top (docs/ui-specs/toasts.md). The status region is always
 * rendered, so screen readers announce Success and Info toasts added to it; an Error card is itself `role="alert"`. The
 * region's explicit `aria-live` also keeps it outside Radix modal `hideOthers` (aria-hidden skips `[aria-live]`), so it is
 * never aria-hidden while a dialog or menu is open or closing.
 */
export function Toasts({ items, onClose, onRemoved }: ToastsProps) {
    const nodes = useRef(new Map<number, HTMLDivElement>());
    const tops = useRef(new Map<number, number>());
    // UI-012, UI-019, UI-021: toasts that changed their slot glide from the old one in 200ms; instant under reduced motion.
    useLayoutEffect(() => {
        const reduce = prefersReducedMotion();
        const next = new Map<number, number>();
        for (const [id, node] of nodes.current) {
            const top = node.offsetTop;
            next.set(id, top);
            const before = tops.current.get(id);
            if (before === undefined || before === top || reduce || typeof node.animate !== 'function') continue;
            node.animate([{ translate: `0 ${before - top}px` }, { translate: '0 0' }], { duration: 200, easing: 'ease-out' });
        }
        tops.current = next;
    });
    // UI-024: focus goes to the × of the toast below, else of the one above.
    const closeFromKeyboard = (id: number) => {
        const shown = items.filter(item => !item.closing);
        const index = shown.findIndex(item => item.id === id);
        const next = shown[index + 1] ?? shown[index - 1];
        if (next) nodes.current.get(next.id)?.querySelector('button')?.focus();
        onClose(id);
    };
    return <div role="status" aria-live="polite" className={regionClass}>
        {items.map(item => <ToastCard key={item.id} item={item}
            ref={node => { if (node) nodes.current.set(item.id, node); return () => { nodes.current.delete(item.id); }; }}
            onClose={() => onClose(item.id)} onKeyboardClose={() => closeFromKeyboard(item.id)} onRemoved={() => onRemoved(item.id)} />)}
    </div>;
}

function ToastCard({ item, ref, onClose, onKeyboardClose, onRemoved }: {
    item: ToastItem; ref: Ref<HTMLDivElement>; onClose: () => void; onKeyboardClose: () => void; onRemoved: () => void;
}) {
    const tone = tones[item.tone];
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const paused = hovered || focused;
    // UI-015: the time left; a pause keeps it, the countdown continues from it.
    const remaining = useRef<number>(tone.lifetime);
    // Effect Events keep the timers independent of the owner's re-renders (a new callback must not restart them).
    const close = useEffectEvent(onClose);
    const removed = useEffectEvent(onRemoved);
    useEffect(() => {
        if (item.closing) {
            const timer = setTimeout(() => removed(), exitMs);
            return () => clearTimeout(timer);
        }
        if (paused) return;
        const started = Date.now();
        const timer = setTimeout(() => close(), remaining.current);
        return () => { clearTimeout(timer); remaining.current -= Date.now() - started; };
    }, [item.closing, paused]);

    const swipe = useSwipeUp(onClose, item.closing);
    // UI-017: a tap on the body closes the toast, unless it ended a drag.
    const click = () => { if (swipe.endedDrag()) return; onClose(); };
    // UI-016, UI-024: Enter and Space click with `detail` 0; focus then moves on to the next toast.
    const closeClick = (event: MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        if (event.detail === 0 && event.currentTarget === document.activeElement) onKeyboardClose();
        else onClose();
    };
    const Icon = tone.icon;
    return <div ref={ref} data-slot={tone.slot} role={item.tone === 'error' ? 'alert' : undefined}
        style={swipe.style}
        className={cn(cardClass, item.closing ? exitClass : enterClass)}
        onClick={click} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
        {...swipe.handlers}
        onAnimationEnd={event => { if (event.target === event.currentTarget && item.closing) onRemoved(); }}>
        <span className="flex shrink-0 pt-3"><Icon aria-hidden="true" className={cn('size-5', tone.colour)} /></span>
        <span className={messageClass}>{item.message}</span>
        <BarIconButton icon={X} aria-label="Закрыть уведомление" onClick={closeClick} />
    </div>;
}

/** UI-018: the toast follows an upward touch drag; a release after 32px or more closes it, less returns it. */
function useSwipeUp(onClose: () => void, closing: boolean) {
    const drag = useRef<{ pointerId: number; startY: number } | null>(null);
    const dragged = useRef(false);
    const [offset, setOffset] = useState(0);
    const [dragging, setDragging] = useState(false);
    const current = (event: PointerEvent) => drag.current?.pointerId === event.pointerId ? drag.current : null;
    const upward = (event: PointerEvent, startY: number) => Math.min(0, event.clientY - startY);
    const handlers = {
        onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
            if (event.pointerType === 'mouse' || closing) return;
            drag.current = { pointerId: event.pointerId, startY: event.clientY };
            dragged.current = false;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            setDragging(true);
        },
        onPointerMove: (event: PointerEvent) => {
            const start = current(event);
            if (!start) return;
            if (Math.abs(event.clientY - start.startY) >= dragDistance) dragged.current = true;
            setOffset(upward(event, start.startY));
        },
        onPointerUp: (event: PointerEvent) => {
            const start = current(event);
            if (!start) return;
            drag.current = null;
            setDragging(false);
            // A closing toast leaves from where it was released.
            if (-upward(event, start.startY) >= swipeCloseDistance) onClose();
            else setOffset(0);
        },
        onPointerCancel: () => { drag.current = null; setDragging(false); setOffset(0); }
    };
    /** True once for the click that ends a drag, so that a drag is not also a tap. */
    const endedDrag = () => {
        const ended = dragged.current;
        dragged.current = false;
        return ended;
    };
    const style = { transform: offset ? `translateY(${offset}px)` : undefined, transition: dragging ? undefined : 'transform 200ms ease-out' };
    return { handlers, endedDrag, style };
}
