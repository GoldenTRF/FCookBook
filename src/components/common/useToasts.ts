import { useState } from 'react';

const toastTones = ['success', 'error', 'info'] as const;
export type ToastTone = typeof toastTones[number];
export const isToastTone = (value: unknown): value is ToastTone => toastTones.some(tone => tone === value);
/** A toast to show: its text and tone (toasts.md UI-001, UI-026). */
export interface ToastMessage { message: string; tone: ToastTone }
export interface ToastItem extends ToastMessage { id: number; closing: boolean }
export interface ToastsProps { items: readonly ToastItem[]; onClose: (id: number) => void; onRemoved: (id: number) => void }

const maxShown = 3;

/**
 * The toast stack of one owner (a page, or the account menu): newest first, at most three shown; a fourth closes the
 * oldest shown one (toasts.md UI-010, UI-011). A closing toast stays in the list until its exit has finished.
 * `show` may be called while rendering, as the recipe list does for a notice carried across a navigation.
 */
export function useToasts() {
    const [items, setItems] = useState<ToastItem[]>([]);
    const show = (message: string, tone: ToastTone) => setItems(current => {
        const shown = current.filter(item => !item.closing);
        const displaced = shown.length >= maxShown ? shown[shown.length - 1].id : undefined;
        const id = current.reduce((max, item) => Math.max(max, item.id), 0) + 1;
        return [{ id, message, tone, closing: false }, ...current.map(item => item.id === displaced ? { ...item, closing: true } : item)];
    });
    const onClose = (id: number) => setItems(current => current.map(item => item.id === id && !item.closing ? { ...item, closing: true } : item));
    const onRemoved = (id: number) => setItems(current => current.filter(item => item.id !== id));
    const toasts: ToastsProps = { items, onClose, onRemoved };
    return { show, toasts };
}
