import { useEffect, useSyncExternalStore } from 'react';

// The visual viewport shrinks by at least this much when an on-screen keyboard opens; smaller changes are browser bars.
const KEYBOARD_MIN_HEIGHT = 150;
const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);

function isEditable(element: Element | null) {
    if (element instanceof HTMLTextAreaElement) return true;
    if (element instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(element.type);
    return element instanceof HTMLElement && element.isContentEditable;
}

function subscribe(onChange: () => void) {
    const viewport = window.visualViewport;
    viewport?.addEventListener('resize', onChange);
    document.addEventListener('focusin', onChange);
    document.addEventListener('focusout', onChange);
    return () => {
        viewport?.removeEventListener('resize', onChange);
        document.removeEventListener('focusin', onChange);
        document.removeEventListener('focusout', onChange);
    };
}

function isKeyboardOpen() {
    const viewport = window.visualViewport;
    if (!viewport) return false;
    return window.innerHeight - viewport.height > KEYBOARD_MIN_HEIGHT && isEditable(document.activeElement);
}

/**
 * UI-025: whether an on-screen keyboard is open (the visual viewport is clearly shorter than the window while an
 * editable element has focus). When it opens, the focused field is scrolled into the visible part.
 */
export function useOnScreenKeyboard(enabled: boolean): boolean {
    const open = useSyncExternalStore(subscribe, isKeyboardOpen, () => false) && enabled;
    useEffect(() => {
        if (open) document.activeElement?.scrollIntoView({ block: 'nearest' });
    }, [open]);
    return open;
}
